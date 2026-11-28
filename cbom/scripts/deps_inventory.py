#!/usr/bin/env python3
"""Crypto dependency inventory for the local host -> CycloneDX (library components).

Answers "can this stack do PQC at all?":
  1. installed crypto packages (dpkg / rpm) and their versions
  2. which crypto library each listening service actually loads (/proc/<pid>/maps,
     Go build info, Java jars) -- run as root to see every process
  3. a PQC capability verdict per library version (rules below)

Stdlib only, so it runs on a bare server: python3 deps_inventory.py > deps.cbom.json
"""
import datetime, json, os, re, shutil, socket, subprocess, sys, uuid

CAP = "cryptomigration:pqc-capability"   # ready | hybrid-kex | needs-provider | no | verify
NOTE = "cryptomigration:pqc-note"
USED = "cryptomigration:used-by"


def ver(s):
    s = re.sub(r"^\d+:", "", s or "")          # drop dpkg epoch
    return tuple(int(x) for x in re.findall(r"\d+", s.split("-")[0].replace("p", "."))[:3])


# family -> (package regex, verdict function(version tuple) -> (capability, note))
RULES = {
    "openssl": (r"^(libssl3(t64)?|libssl1\.1|openssl|openssl-libs)$", lambda v:
                ("ready", "ML-KEM/ML-DSA/SLH-DSA native, X25519MLKEM768 default TLS group") if v >= (3, 5) else
                ("needs-provider", "PQC only via oqs-provider; upgrade to OpenSSL >= 3.5") if v >= (3, 0) else
                ("no", "OpenSSL < 3.0: no provider API, upgrade required")),
    "openssh": (r"^(openssh-server|openssh-client|openssh|openssh-clients)$", lambda v:
                ("hybrid-kex", "mlkem768x25519-sha256 available (default from 10.0); host keys still classical") if v >= (9, 9) else
                ("hybrid-kex", "sntrup761x25519 hybrid kex only; >= 9.9 for ML-KEM; host keys still classical") if v >= (9, 0) else
                ("verify", "sntrup761x25519 from 8.5 but not default") if v >= (8, 5) else
                ("no", "no PQC key exchange")),
    "go": (r"^(golang-[\d.]+-go|golang|golang-bin)$", lambda v:
           ("ready", "crypto/mlkem + X25519MLKEM768 default in crypto/tls") if v >= (1, 24) else
           ("verify", "Go 1.23: X25519Kyber768Draft00 only (pre-standard)") if v >= (1, 23) else
           ("no", "no PQC in stdlib")),
    "openjdk": (r"^(openjdk-\d+-jre(-headless)?|java-[\d.]+-openjdk(-headless)?)$", lambda v:
                ("verify", "ML-KEM/ML-DSA JCA APIs (JEP 496/497); hybrid TLS not in this release - verify") if v >= (24,) else
                ("no", "no PQC in the JDK; needs BouncyCastle")),
    "bouncycastle": (r"^(libbcprov-java|bouncycastle|bcprov)$", lambda v:
                     ("ready", "ML-KEM/ML-DSA/SLH-DSA (FIPS 203/204/205)") if v >= (1, 79) else
                     ("verify", "pre-standard Kyber/Dilithium only") if v >= (1, 72) else ("no", "")),
    "liboqs": (r"^liboqs", lambda v: ("ready", "Open Quantum Safe library present")),
    "oqs-provider": (r"oqs-?provider", lambda v: ("ready", "OpenSSL 3 provider for PQC algorithms")),
    "gnutls": (r"^(libgnutls30(t64)?|gnutls)$", lambda v:
               ("verify", "recent 3.8.x has ML-KEM/ML-DSA only when built with leancrypto") if v >= (3, 8, 8) else
               ("no", "no PQC")),
    "nss": (r"^(libnss3|nss)$", lambda v: ("verify", "recent NSS has mlkem768x25519 for TLS; check version/build")),
    "libgcrypt": (r"^(libgcrypt20|libgcrypt)$", lambda v:
                  ("verify", "1.11+ has ML-KEM API; not used for TLS") if v >= (1, 11) else ("no", "")),
    "python-cryptography": (r"^(python3-cryptography|python3-cryptography-.*)$",
                            lambda v: ("verify", "PQC support depends on version and the OpenSSL it binds")),
    "wolfssl": (r"^libwolfssl", lambda v: ("verify", "wolfSSL has ML-KEM/ML-DSA in recent builds")),
    "mbedtls": (r"^libmbed(tls|crypto)", lambda v: ("no", "no PQC in Mbed TLS")),
}
# shared object name -> family, for /proc/<pid>/maps
SONAMES = {r"libssl\.so|libcrypto\.so": "openssl", r"libgnutls\.so": "gnutls", r"libnss3\.so": "nss",
           r"libgcrypt\.so": "libgcrypt", r"liboqs\.so": "liboqs", r"libwolfssl\.so": "wolfssl",
           r"libmbed(tls|crypto)\.so": "mbedtls"}


def run(cmd):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=60).stdout
    except (OSError, subprocess.TimeoutExpired):
        return ""


def packages():
    if shutil.which("dpkg-query"):
        out, eco = run(["dpkg-query", "-W", "-f", "${db:Status-Abbrev}\t${Package}\t${Version}\n"]), "deb"
        rows = [l.split("\t")[1:] for l in out.splitlines() if l.startswith("ii")]
    elif shutil.which("rpm"):
        out, eco = run(["rpm", "-qa", "--qf", "%{NAME}\t%{VERSION}\n"]), "rpm"
        rows = [l.split("\t") for l in out.splitlines()]
    else:
        return [], None
    found = []
    for name, version in rows:
        name = name.split(":")[0]
        for fam, (rx, _) in RULES.items():
            if re.search(rx, name):
                found.append((fam, name, version))
    return found, eco


VERSION_IN_FILE = {"openssl": rb"OpenSSL (\d+\.\d+\.\d+)", "gnutls": rb"GnuTLS (\d+\.\d+\.\d+)",
                   "wolfssl": rb"wolfSSL (\d+\.\d+\.\d+)", "liboqs": rb"(\d+\.\d+\.\d+)"}
HEADERS = {"wolfssl": ("wolfssl/version.h", r'LIBWOLFSSL_VERSION_STRING\s+"([^"]+)"'),
           "liboqs": ("oqs/oqsconfig.h", r'OQS_VERSION_TEXT\s+"([^"]+)"')}


def lib_version(path, fam):
    """Best-effort version of a crypto shared object, read from the file itself or a nearby header."""
    if fam in HEADERS:
        root = path.split("/lib")[0]
        h = os.path.join(root, "include", HEADERS[fam][0])
        if os.path.exists(h):
            m = re.search(HEADERS[fam][1], open(h, errors="replace").read())
            if m:
                return m.group(1)
    if fam == "openssl":
        path = re.sub(r"libssl(\.so[.\d]*)$", r"libcrypto\1", path)   # version string lives in libcrypto
    rx = VERSION_IN_FILE.get(fam)
    if rx and fam != "liboqs":
        try:
            m = re.search(rx, open(path, "rb").read())
            return m.group(1).decode() if m else None
        except OSError:
            return None
    return None


def unpackaged():
    """Crypto libraries installed outside the package manager (source builds in /usr/local, /opt)."""
    out = []
    for root in ("/usr/local", "/opt"):
        for d, _, files in os.walk(root):
            if d.count(os.sep) > 6 or "/lib" not in d:
                continue
            for f in files:
                for rx, fam in SONAMES.items():
                    if re.match(rf"({rx})[.\d]*$", f) and not os.path.islink(os.path.join(d, f)):
                        out.append((fam, os.path.join(d, f)))
    return out


def go_version(exe):
    """Read the Go toolchain version from a Go binary's build info (Go >= 1.18 format)."""
    try:
        data = open(exe, "rb").read()
    except OSError:
        return None
    i = data.find(b"\xff Go buildinf:")
    if i < 0 or not data[i + 15] & 2:
        return None
    j, n, shift = i + 32, 0, 0
    while True:                                   # uvarint length prefix
        b = data[j]; n |= (b & 0x7F) << shift; j += 1; shift += 7
        if b < 0x80:
            break
    return data[j:j + n].decode(errors="replace").removeprefix("go")


def services():
    """port -> (process name, pid) for listening TCP sockets visible to us."""
    out = run(["ss", "-Htlnp"])
    res = []
    for l in out.splitlines():
        cols = l.split()
        port = cols[3].rsplit(":", 1)[-1]
        for name, pid in re.findall(r'\("([^"]+)",pid=(\d+)', l):
            res.append((port, name, int(pid)))
    return res


def inspect(pid):
    """crypto families (with versions when determinable) loaded by a process."""
    hits = {}
    try:
        maps = open(f"/proc/{pid}/maps").read()
    except OSError:
        return None
    for rx, fam in SONAMES.items():
        m = re.search(rf"(/\S*(?:{rx})\S*)", maps)
        if m:
            hits[fam] = lib_version(m.group(1), fam)
    exe = os.path.realpath(f"/proc/{pid}/exe")
    gv = go_version(exe)
    if gv:
        hits["go"] = gv
    if os.path.basename(exe) == "java":
        rel = os.path.join(os.path.dirname(os.path.dirname(exe)), "release")
        m = re.search(r'JAVA_VERSION="([^"]+)"', open(rel).read()) if os.path.exists(rel) else None
        hits["openjdk"] = m.group(1) if m else None
        try:
            for fd in os.listdir(f"/proc/{pid}/fd"):
                t = os.readlink(f"/proc/{pid}/fd/{fd}")
                m = re.search(r"bcprov[-\w]*-(\d[\d.]+)\.jar$", t)
                if m:
                    hits["bouncycastle"] = m.group(1)
        except OSError:
            pass
    if os.path.basename(exe) == "sshd" or re.search(r"/sshd$", exe):
        hits["openssh"] = None
    return hits


def main():
    pkgs, eco = packages()
    libs = {}   # (family, version) -> component

    def comp(fam, version, pkg=None):
        key = (fam, version or "?")
        if key not in libs:
            cap, note = RULES[fam][1](ver(version)) if version else ("verify", "version unknown")
            c = {"type": "library", "bom-ref": f"lib:{fam}@{version or 'unknown'}",
                 "name": fam, "version": version or "unknown",
                 "properties": [{"name": CAP, "value": cap}, {"name": NOTE, "value": note}]}
            if pkg and eco:
                c["purl"] = f"pkg:{eco}/{pkg}@{version}"
            libs[key] = c
        return libs[key]

    by_family = {}
    for fam, name, version in pkgs:
        c = comp(fam, version, name)
        by_family.setdefault(fam, c)

    for fam, path in unpackaged():
        c = comp(fam, lib_version(path, fam))
        c["properties"].append({"name": "cryptomigration:path", "value": path})

    blind = 0
    for port, pname, pid in services():
        hits = inspect(pid)
        if hits is None:
            blind += 1
            continue
        for fam, v in hits.items():
            c = comp(fam, v) if v else by_family.get(fam) or comp(fam, None)
            tag = f"{pname}:{port}"
            if not any(p["name"] == USED and p["value"] == tag for p in c["properties"]):
                c["properties"].append({"name": USED, "value": tag})

    bom = {"bomFormat": "CycloneDX", "specVersion": "1.6", "serialNumber": f"urn:uuid:{uuid.uuid4()}", "version": 1,
           "metadata": {"timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                        "tools": {"components": [{"type": "application", "name": "deps_inventory.py"}]},
                        "component": {"type": "device", "name": socket.gethostname()}},
           "components": list(libs.values())}
    json.dump(bom, sys.stdout, indent=2)
    if os.geteuid() != 0:
        print("[!] not root: only your own processes were mapped to libraries", file=sys.stderr)
    if blind:
        print(f"[!] {blind} listening sockets belong to processes we cannot inspect", file=sys.stderr)


if __name__ == "__main__":
    main()
