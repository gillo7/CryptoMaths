import { Link } from 'react-router-dom'
import { migrationServers } from './cryptoMigrationServers'
import './CryptoMigration.css'
import './SymmetricEncryption.css'

// Scaffold: headings and TODOs only. Methodology source: ~/Desktop/CryptoMigration/README.md

function CryptoMigration() {
  return (
    <main className="crypto-migration-page">
      <Link to="/" className="back-link">
        ← Back
      </Link>

      <h1>Crypto Migration</h1>

      <section>
        {/* TODO intro: why migrate, and "you can't migrate what you can't see". Link back to /post-quantum-cryptography (harvest now / forge later). */}
      </section>

      <section>
        <h2>What is a CBOM?</h2>
        {/* TODO: Cryptography Bill of Materials vs SBOM; CycloneDX (1.6 added crypto assets, the scripts write 1.7). */}
        <h3>Crypto assets</h3>
        {/* TODO: the four asset types: algorithm, certificate, protocol, related-crypto-material, and how they reference each other. */}
      </section>

      <section>
        <h2>Three Views</h2>
        {/* TODO: each view sees what the others can't. */}
        <h3>External</h3>
        {/* TODO: testssl.sh, ssh-audit: what a client actually negotiates. Blind spot: library versions, anything behind a proxy or CDN. */}
        <h3>Internal</h3>
        {/* TODO: cbomkit-theia, pq_certs.py: certs, keys, configs on disk. Blind spot: what is actually enabled on the wire. */}
        <h3>Application</h3>
        {/* TODO: deps_inventory.py, sonar-cryptography: which library each service loads, what crypto the code calls. */}
        <h3>When the views disagree</h3>
        {/* TODO: disagreement = finding, e.g. library ready but no hybrid group offered (cryptomaths.org). */}
      </section>

      <section>
        <h2>Classify and Prioritise</h2>
        {/* TODO: classical / hybrid / pqc / symmetric / unknown tags; harvest now, decrypt later vs trust now, forge later vs neither. */}
        <h3>Mosca's inequality</h3>
        {/* TODO: x + y > z, with x as secrecy lifetime or trust lifetime for signatures. */}
      </section>

      <section>
        <h2>Three Servers, Three Levels</h2>
        {/* TODO: one line on the idea: old crypto, good crypto not enabled, migrated. */}
        <div className="section-grid">
          {migrationServers.map((s) => (
            <Link
              key={s.slug}
              to={`/crypto-migration/${s.slug}`}
              className="section-button"
            >
              {s.name}
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2>Re-measure</h2>
        {/* TODO: dated CBOMs, diff before / after as the evidence of progress; crypto-agility. */}
      </section>

      <section>
        <h2>Quiz!</h2>
        {/* TODO: Wikiclass quiz link (quiz-link class, as other chapters). */}
      </section>
    </main>
  )
}

export default CryptoMigration
