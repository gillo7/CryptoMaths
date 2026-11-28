# CBOM toolkit

The scripts behind CryptoMaths' Crypto Migration chapter: inventory a server's cryptography as a CBOM, from three views. Run everything from this `cbom/` folder.

## CBOM methodology

Goal: inventory a server's cryptography as a CycloneDX CBOM (Cryptographic Bill of Materials), rate how ready each item is for post-quantum crypto (PQC), and re-measure after each migration step (classical → hybrid → PQC).

It uses three views, because each one sees things the others can't:

| Step | View | Script | Runs | Tools | Answers |
|---|---|---|---|---|---|
| 1 | External | `scripts/1-external.sh` | outside the host, over the network | testssl.sh, ssh-audit | What does a client actually negotiate? Is hybrid PQC offered? |
| 2 | Internal | `scripts/2-internal.sh` | on the host, as root | cbomkit-theia, `pq_certs.py` | Which certs, keys and crypto configs exist, with which algorithms? |
| 3 | Application | `scripts/3-application.sh` | on the host (deps) and on the code | `deps_inventory.py`, cbomkit-action (sonar-cryptography) | Which crypto libraries does each service load, and can they do PQC? What crypto does the code call? |

### Install (no sudo)
```bash
scripts/install-tools.sh   # into ./tools; needs git, python3, docker (Go optional)
```

### Step 1 — external
```bash
scripts/1-external.sh -t host.example.com -T 443,8443 -s 22 -n myserver   # -T port:proto for STARTTLS, e.g. 25:smtp
```
- Only scan hosts you own or are allowed to test: testssl opens several hundred connections.
- If a CDN or load balancer terminates TLS, you are measuring that device, not the server. Write down which one it is.
- For internal-only services, run this step from inside the network as well.

### Step 2 — internal
```bash
sudo scripts/2-internal.sh -n myserver                       # /etc /usr/lib/ssl /usr/local /opt /srv
sudo scripts/2-internal.sh -f "/etc /srv/app" -n myserver
```
- Needs root because cbomkit-theia stops at the first directory it can't read. Without root it runs inside a container with read-only mounts.
- Don't scan all of `/var/lib`: container image layers make it crawl. Add specific app folders with `-f` instead.
- cbomkit-theia skips certificates with PQC algorithms (ML-DSA, SLH-DSA). `pq_certs.py` re-parses them with OpenSSL ≥ 3.5. For example, it finds fwupd's ML-DSA-87 CA that cbomkit-theia misses.
- The CBOM records key types and locations, never key material.

### Step 3 — application
```bash
sudo scripts/3-application.sh -n myserver                                            # dependency inventory of this host
scripts/3-application.sh -D -r ../my-app -r https://github.com/org/svc -n myserver   # source code only
```
- **Dependency inventory:** lists crypto packages, plus libraries built outside the package manager (`/usr/local`, `/opt`), with versions read from the library files themselves. It then maps each listening service to the library it actually loads (`/proc/<pid>/maps`, Go build info, Java jars). It needs root to see other users' processes. Each library gets a PQC capability rating:
  `ready` (e.g. OpenSSL ≥ 3.5, Go ≥ 1.24, BouncyCastle ≥ 1.79) · `hybrid-kex` (OpenSSH ≥ 9.0) · `needs-provider` (OpenSSL 3.0–3.4) · `no` · `verify` (depends on build, check by hand).
- **Source code:** covers Java (JCA, BouncyCastle), Python (pyca/cryptography) and Go (stdlib). Build Java projects first for better accuracy. Other languages aren't covered yet.

### Consolidate
- All three steps write to `out/<name>/<date>/raw/`. After each step, everything collected so far is merged into `out/<name>/<date>/cbom.json` (valid CycloneDX 1.7). Use the same `-n` for every step on a host.
- Each algorithm and certificate is tagged `cryptomigration:pqc` = `classical | hybrid | pqc | symmetric | unknown`. Each library is tagged `cryptomigration:pqc-capability`. Each step prints a summary of these.
- Where views disagree, that is a finding. For example:
  - the library is `ready` but the endpoint offers no hybrid group, which means a configuration gap
  - the endpoint is hybrid but the certificate is classical, which is normal today and is the next step

### Assess and prioritise
1. **Key exchange first.** Recorded traffic can be decrypted later ("harvest now, decrypt later"), while a handshake signature only has to hold up during the handshake. So TLS and SSH key exchange move to hybrid (X25519MLKEM768, mlkem768x25519-sha256) before certificates and signatures.
   - **Except long-lived signatures** ("trust now, forge later"): firmware and secure boot keys, root CAs, code signing. Anything that must stay trusted past the arrival of a quantum computer needs its own early plan.
2. **Exposure.** Internet-facing services come before internal ones.
3. **Data lifetime.** Data that must stay secret for 10+ years comes first.
4. **Blockers.** Libraries rated `no` or `needs-provider`, HSMs, and old clients that can't negotiate the new groups.

### Migrate and re-measure
After each change, re-run the three steps into a new dated folder and compare against the previous CBOM. The difference between the two is your evidence of progress.

`tools/` and `out/` are git-ignored. Published CBOMs, by site and date, are in `cboms/`.
