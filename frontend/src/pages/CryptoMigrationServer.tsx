import { Link, useParams } from 'react-router-dom'
import { migrationServers } from './cryptoMigrationServers'
import './CryptoMigration.css'

// Scaffold: one page per case study. Saved CBOMs come from ~/Desktop/CryptoMigration/out/<name>/<date>/cbom.json

function CryptoMigrationServer() {
  const { server } = useParams()
  const s = migrationServers.find((m) => m.slug === server)

  if (!s) {
    return (
      <main className="crypto-migration-page">
        <Link to="/crypto-migration" className="back-link">
          ← Back
        </Link>
        <h1>Not found</h1>
      </main>
    )
  }

  return (
    <main className="crypto-migration-page">
      <Link to="/crypto-migration" className="back-link">
        ← Back
      </Link>

      <h1>{s.name}</h1>
      <p className="migration-level">
        {s.domain} · {s.level}
      </p>

      <section>
        <h2>The Server</h2>
        {/* TODO: what it runs, where, OS and OpenSSL version (inside view). */}
      </section>

      <section>
        <h2>External View</h2>
        {/* TODO: step 1 results: protocols, groups, cipher suites, certificate, SSH. */}
      </section>

      <section>
        <h2>Internal View</h2>
        {/* TODO: step 2 results: certs, keys, configs on disk. */}
      </section>

      <section>
        <h2>Application View</h2>
        {/* TODO: step 3 results: libraries loaded per service and their PQC capability; the app's own crypto (password hashing, sessions). */}
      </section>

      <section>
        <h2>Findings</h2>
        {/* TODO: where the views disagree; harvest now / forge later classification; priorities. */}
      </section>

      {s.slug === 'wikiclass' && (
        <section>
          <h2>Migration</h2>
          {/* TODO: before CBOM (saved before any change). */}
          <h3>Stage 1 - PQC proxy in front</h3>
          {/* TODO: hybrid TLS at the edge, the old crypto still on the hop behind it; the "migrated from outside" CBOM. */}
          <h3>Stage 2 - Rebuild</h3>
          {/* TODO: move to the Oracle VM (OpenSSL 3.5); the after CBOM; hybrid kex with a classical certificate, and the fallback decision. */}
          <h3>Before and after</h3>
          {/* TODO: diff of the three CBOMs. */}
        </section>
      )}

      <section>
        <h2>Live Check</h2>
        {/* TODO: read-only scan of the domain today, matching the latest saved CBOM. */}
      </section>
    </main>
  )
}

export default CryptoMigrationServer
