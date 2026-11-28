#!/usr/bin/env python3
"""Merge cbomkit-theia + ssh-audit + testssl.sh outputs into one CycloneDX CBOM.

Every algorithm component gets a `cryptomigration:pqc` property:
  classical | hybrid | pqc | symmetric (sym/hash: Grover only, size matters) | unknown
and a summary is printed so you can track the non-PQC -> hybrid -> PQC migration.
"""
import argparse, collections, datetime, glob, json, os, re, uuid

SPEC = "1.6"
PROP = "cryptomigration:pqc"

PQC_KEM = re.compile(r"mlkem|ml-kem|kyber|sntrup|frodo|hqc|mceliece", re.I)
PQC_SIG = re.compile(r"mldsa|ml-dsa|slh-?dsa|sphincs|falcon|fn-?dsa|lms|xmss", re.I)
CLASSIC = re.compile(r"rsa|dsa|ecdh|ecdsa|ed25519|ed448|x25519|x448|curve25519|nistp|secp|prime256|"
                     r"brainpool|ffdhe|diffie|\bdh\b|-dh-|^dh|ecc|\bec\b|^ec", re.I)
SYMM = re.compile(r"aes|chacha|poly1305|camellia|aria|3des|des|rc4|sha|md5|hmac|umac|gcm|ccm|blake", re.I)


def classify(name: str) -> str:
    pq = PQC_KEM.search(name) or PQC_SIG.search(name)
    cl = CLASSIC.search(re.sub(r"sha\d*|hmac", "", name, flags=re.I))
    if pq and cl:
        return "hybrid"
    if pq:
        return "pqc"
    if cl:
        return "classical"
    if SYMM.search(name):
        return "symmetric"
    return "unknown"


def algo(ref, name, primitive, location, extra=None):
    c = {
        "type": "cryptographic-asset", "bom-ref": ref, "name": name,
        "cryptoProperties": {"assetType": "algorithm",
                             "algorithmProperties": {"primitive": primitive, **(extra or {})}},
        "evidence": {"occurrences": [{"location": location}]},
        "properties": [{"name": PROP, "value": classify(name)}],
    }
    return c


def from_ssh(path, target):
    d = json.load(open(path))
    port = re.search(r"ssh-(\d+)", path).group(1)
    loc = f"ssh://{target}:{port}"
    comps, refs = [], []
    for section, prim in (("kex", "key-agree"), ("key", "signature"), ("enc", "ae"), ("mac", "mac")):
        for a in d.get(section, []):
            name = a["algorithm"]
            if name.startswith(("ext-info", "kex-strict")):  # protocol extensions, not crypto
                continue
            if section == "kex" and PQC_KEM.search(name):
                prim = "kem"
            elif section == "kex":
                prim = "key-agree"
            if section == "enc" and not re.search(r"gcm|poly1305|ccm", name):
                prim = "block-cipher"
            extra = {"parameterSetIdentifier": str(a["keysize"])} if a.get("keysize") else None
            ref = f"{loc}#{section}:{name}"
            c = algo(ref, name, prim, loc, extra)
            notes = a.get("notes", {})
            for lvl in ("fail", "warn"):
                for n in notes.get(lvl, []):
                    c["properties"].append({"name": f"ssh-audit:{lvl}", "value": n})
            comps.append(c); refs.append(ref)
    banner = (d.get("banner") or {}).get("raw", "")
    proto = {
        "type": "cryptographic-asset", "bom-ref": f"{loc}#protocol", "name": f"SSH {target}:{port}",
        "description": banner,
        "cryptoProperties": {"assetType": "protocol",
                             "protocolProperties": {"type": "ssh", "version": "2.0",
                                                    "cryptoRefArray": refs}},
        "evidence": {"occurrences": [{"location": loc}]},
    }
    return [proto] + comps


def from_tls(path, target):
    rows = {r["id"]: r["finding"] for r in json.load(open(path))}
    port = re.search(r"tls-(\d+)", path).group(1)
    loc = f"tls://{target}:{port}"
    comps, refs, seen = [], [], set()

    def add(name, prim, extra=None):
        ref = f"{loc}#{prim}:{name}"
        if ref not in seen:
            seen.add(ref); refs.append(ref); comps.append(algo(ref, name, prim, loc, extra))

    def listed(rid):
        # testssl writes a sentence, not a list, when nothing is offered ("No KEMs offered", "None")
        f = rows.get(rid, "").strip()
        if not f or re.match(r"(no|none)\b", f, re.I) or "not offered" in f.lower():
            return []
        return f.split()

    versions = [v for v in ("SSLv2", "SSLv3", "TLS1", "TLS1_1", "TLS1_2", "TLS1_3")
                if rows.get(v, "").startswith("offered")]
    for g in listed("FS_KEMs"):
        add(g, "kem")
    for k in ("FS_ECDHE_curves", "DH_groups"):
        for g in listed(k):
            add(g, "key-agree")
    for k in ("FS_TLS12_sig_algs", "FS_TLS13_sig_algs"):
        for s in listed(k):
            add(s, "signature")
    suites = []
    for rid, f in rows.items():
        if rid.startswith("cipher-") and not rid.startswith("cipher_order"):
            parts = f.split()
            if len(parts) >= 7:
                suites.append({"name": parts[-1], "identifiers": [parts[1]]})
                add(parts[-1], "ae" if re.search(r"GCM|POLY1305|CCM", parts[-1]) else "block-cipher")
    proto = {
        "type": "cryptographic-asset", "bom-ref": f"{loc}#protocol", "name": f"TLS {target}:{port}",
        "cryptoProperties": {"assetType": "protocol",
                             "protocolProperties": {"type": "tls",
                                                    "version": ",".join(versions).replace("_", "."),
                                                    "cipherSuites": suites, "cryptoRefArray": refs}},
        "evidence": {"occurrences": [{"location": loc}]},
    }
    out = [proto] + comps
    if "cert_signatureAlgorithm" in rows:
        # The certificate links to its signature algorithm and to the server's public key, each its own component.
        sig_name = rows["cert_signatureAlgorithm"]
        sig_ref = f"{loc}#cert-sig:{sig_name}"
        out.append(algo(sig_ref, sig_name, "signature", loc))
        cert_props = {
            "subjectName": rows.get("cert_commonName", ""), "issuerName": rows.get("cert_caIssuers", ""),
            "notValidBefore": rows.get("cert_notBefore", ""), "notValidAfter": rows.get("cert_notAfter", ""),
            "signatureAlgorithmRef": sig_ref, "certificateFormat": "X.509"}
        # cert_keySize: "EC 256 bits (curve P-256)", "RSA 2048 bits"
        m = re.match(r"(\w+)\s+(\d+)\s+bits(?:\s+\(curve\s+([^)]+)\))?", rows.get("cert_keySize", ""))
        if m:
            ktype, size, curve = m.group(1), int(m.group(2)), m.group(3)
            key_name = f"{ktype} {curve or size}"
            key_algo_ref = f"{loc}#cert-key-algo:{key_name}"
            out.append(algo(key_algo_ref, key_name, "signature", loc,
                            {"parameterSetIdentifier": curve or str(size)}))
            key_ref = f"{loc}#cert-key"
            out.append({
                "type": "cryptographic-asset", "bom-ref": key_ref, "name": f"{key_name} public key",
                "cryptoProperties": {"assetType": "related-crypto-material",
                                     "relatedCryptoMaterialProperties": {"type": "public-key",
                                                                         "algorithmRef": key_algo_ref,
                                                                         "size": size}},
                "evidence": {"occurrences": [{"location": loc}]},
                "properties": [{"name": PROP, "value": classify(key_name)}],
            })
            cert_props["subjectPublicKeyRef"] = key_ref
        out.append({
            "type": "cryptographic-asset", "bom-ref": f"{loc}#cert", "name": rows.get("cert_commonName", "server cert"),
            "cryptoProperties": {"assetType": "certificate", "certificateProperties": cert_props},
            "evidence": {"occurrences": [{"location": loc}]},
            "properties": [{"name": PROP, "value": classify(rows["cert_signatureAlgorithm"] + " " + rows.get("cert_keySize", ""))},
                           {"name": "tls:cert_signatureAlgorithm", "value": rows["cert_signatureAlgorithm"]},
                           {"name": "tls:cert_keySize", "value": rows.get("cert_keySize", "")}],
        })
    return out


def tag_fs(comps):
    for c in comps:
        cp = c.get("cryptoProperties", {})
        if cp.get("assetType") in ("algorithm", "related-crypto-material", "certificate"):
            props = c.setdefault("properties", [])
            if not any(p["name"] == PROP for p in props):
                props.append({"name": PROP, "value": classify(c.get("name", ""))})
    return comps


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("raw"); ap.add_argument("--target", required=True); ap.add_argument("--out", required=True)
    a = ap.parse_args()
    comps, sources, spec = [], {}, SPEC
    deps = []
    # native CycloneDX inputs: fs.cbom.json (cbomkit-theia), deps.cbom.json, src-*.cbom.json (cbomkit-action)
    for p in sorted(glob.glob(os.path.join(a.raw, "*.cbom.json"))):
        if not os.path.getsize(p):
            continue
        b = json.load(open(p))
        if p.endswith("fs.cbom.json"):
            spec = b.get("specVersion", SPEC)  # keep cbomkit-theia's schema version (the newest)
        c = tag_fs(b.get("components", [])); comps += c
        sources[os.path.basename(p).replace(".cbom.json", "")] = c
        deps += b.get("dependencies", [])
    for p in sorted(glob.glob(os.path.join(a.raw, "ssh-*.json"))):
        try:
            c = from_ssh(p, a.target); comps += c; sources[os.path.basename(p)] = c
        except (ValueError, KeyError) as e:
            print(f"[!] skip {p}: {e}")
    for p in sorted(glob.glob(os.path.join(a.raw, "tls-*.json"))):
        try:
            c = from_tls(p, a.target); comps += c; sources[os.path.basename(p)] = c
        except (ValueError, KeyError) as e:
            print(f"[!] skip {p}: {e}")

    bom = {
        "bomFormat": "CycloneDX", "specVersion": spec, "serialNumber": f"urn:uuid:{uuid.uuid4()}", "version": 1,
        "metadata": {"timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                     "tools": {"components": [{"type": "application", "name": n} for n in
                                              ("cbomkit-theia", "cbomkit-action", "ssh-audit",
                                                     "testssl.sh", "deps_inventory.py", "merge_cbom.py")]},
                     "component": {"type": "device", "name": a.target, "bom-ref": f"host:{a.target}"}},
        "components": comps,
    }
    refs = {c.get("bom-ref") for c in comps}
    deps = [d for d in deps if d.get("ref") in refs]
    if deps:
        bom["dependencies"] = deps
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    json.dump(bom, open(a.out, "w"), indent=2)

    print(f"\n[+] CBOM: {a.out}  ({len(comps)} components)")
    print(f"    {'source':<22}{'classical':>10}{'hybrid':>8}{'pqc':>6}{'symm':>6}{'unk':>6}")
    for s, cs in sources.items():
        # count distinct algorithm names per source, not every occurrence
        names = {}
        for c in cs:
            v = next((p["value"] for p in c.get("properties", []) if p["name"] == PROP), None)
            if v and c.get("cryptoProperties", {}).get("assetType") == "algorithm":
                names[c["name"]] = v
        if not names:
            continue
        k = collections.Counter(names.values())
        print(f"    {s:<22}{k['classical']:>10}{k['hybrid']:>8}{k['pqc']:>6}{k['symmetric']:>6}{k['unknown']:>6}")
    pq = sorted({c["name"] for c in comps
                 for p in c.get("properties", []) if p["name"] == PROP and p["value"] in ("hybrid", "pqc")})
    print(f"    PQC/hybrid seen: {', '.join(pq) or 'none'}")
    libs = [c for c in comps if c.get("type") == "library"]
    if libs:
        print("    crypto libraries (PQC capability):")
        for c in libs:
            pr = {p["name"]: p["value"] for p in c.get("properties", [])}
            used = sorted({p["value"].split(":")[0] for p in c["properties"] if p["name"] == "cryptomigration:used-by"})
            print(f"      {c['name'] + ' ' + c.get('version', ''):<42}{pr.get('cryptomigration:pqc-capability', ''):<16}"
                  f"{('used by ' + ', '.join(used)) if used else ''}")


if __name__ == "__main__":
    main()
