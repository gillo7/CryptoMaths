#!/usr/bin/env python3
"""Find X.509 certs with PQC signature/key algorithms (ML-DSA, SLH-DSA, ...) -> CycloneDX.

cbomkit-theia uses Go's x509 parser, which rejects these ("unknown algorithm") and leaves them
out of the CBOM. This pass parses them with an OpenSSL >= 3.5 binary instead.
Usage: pq_certs.py --openssl /usr/local/bin/openssl PATH... > pqcerts.cbom.json
"""
import argparse, json, os, re, subprocess, sys, uuid

PQ = re.compile(r"ML-?DSA|SLH-?DSA|SPHINCS|FALCON|FN-?DSA|ML-?KEM|MLDSA|LMS|XMSS", re.I)
PEM = re.compile(rb"-----BEGIN CERTIFICATE-----.+?-----END CERTIFICATE-----", re.S)


def certs(paths):
    for root in paths:
        for d, dirs, files in os.walk(root):
            dirs[:] = [x for x in dirs if x not in ("overlay2", "containerd", "node_modules", "site-packages")]
            for f in files:
                p = os.path.join(d, f)
                if os.path.islink(p):
                    continue
                try:
                    if os.path.getsize(p) > 5_000_000:
                        continue
                    data = open(p, "rb").read()
                except OSError:
                    continue
                for m in PEM.finditer(data):
                    yield p, m.group(0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--openssl", required=True); ap.add_argument("paths", nargs="+")
    a = ap.parse_args()
    comps, seen = [], set()
    for path, pem in certs(a.paths):
        out = subprocess.run([a.openssl, "x509", "-noout", "-subject", "-issuer", "-enddate", "-startdate",
                              "-text", "-nameopt", "oneline"], input=pem, capture_output=True).stdout.decode(errors="replace")
        sig = re.search(r"Signature Algorithm: (\S+)", out)
        key = re.search(r"Public Key Algorithm: (\S+)", out)
        if not sig or not (PQ.search(sig.group(1)) or (key and PQ.search(key.group(1)))):
            continue
        field = lambda k: (re.search(rf"^{k}=\s*(.*)$", out, re.M) or [None, ""])[1].strip()
        subject, ref = field("subject"), f"pqcert:{path}:{uuid.uuid5(uuid.NAMESPACE_OID, pem.decode())}"
        if ref in seen:
            continue
        seen.add(ref)
        comps.append({
            "type": "cryptographic-asset", "bom-ref": ref, "name": subject.split("CN = ")[-1] or subject,
            "cryptoProperties": {"assetType": "certificate", "certificateProperties": {
                "subjectName": subject, "issuerName": field("issuer"), "certificateFormat": "X.509",
                "notValidBefore": field("notBefore"), "notValidAfter": field("notAfter")}},
            "evidence": {"occurrences": [{"location": path}]},
            "properties": [{"name": "cryptomigration:pqc", "value": "pqc"},
                           {"name": "x509:signatureAlgorithm", "value": sig.group(1)},
                           {"name": "x509:publicKeyAlgorithm", "value": key.group(1) if key else ""}]})
        comps.append({
            "type": "cryptographic-asset", "bom-ref": ref + "#sig", "name": sig.group(1),
            "cryptoProperties": {"assetType": "algorithm", "algorithmProperties": {"primitive": "signature"}},
            "evidence": {"occurrences": [{"location": path}]},
            "properties": [{"name": "cryptomigration:pqc", "value": "pqc"}]})
    json.dump({"bomFormat": "CycloneDX", "specVersion": "1.6", "serialNumber": f"urn:uuid:{uuid.uuid4()}",
               "version": 1, "components": comps}, sys.stdout, indent=2)
    print(f"[*] {len(comps) // 2} PQC certificate(s) found", file=sys.stderr)


if __name__ == "__main__":
    main()
