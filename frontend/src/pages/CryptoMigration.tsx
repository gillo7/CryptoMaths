import { Link } from 'react-router-dom'
import QarsCalculator from './QarsCalculator'
import './CryptoMigration.css'
import './Hashing.css'
import './PostQuantumCryptography.css'
import './SymmetricEncryption.css'

const REPO = 'https://github.com/gillo7/CryptoMaths'

// Real excerpts from cbom/cboms/*/2026-11-28/cbom.json, trimmed for reading.
const SAMPLE_PROTOCOL = `{
  "type": "cryptographic-asset",
  "bom-ref": "tls://wikiclass:443#protocol",
  "name": "TLS wikiclass:443",
  "cryptoProperties": {
    "assetType": "protocol",
    "protocolProperties": {
      "type": "tls",
      "version": "TLS1.2,TLS1.3",
      "cipherSuites": [
        { "name": "TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384", "identifiers": ["xc030"] },
        { "name": "TLS_AES_256_GCM_SHA384", "identifiers": ["x1302"] },
        ...
      ],
      "cryptoRefArray": [
        "tls://wikiclass:443#key-agree:X25519",
        "tls://wikiclass:443#key-agree:prime256v1",
        ...
      ]
    }
  }
}`

const SAMPLE_ALGORITHMS = `{
  "bom-ref": "tls://wikiclass:443#key-agree:X25519",
  "name": "X25519",
  "cryptoProperties": {
    "assetType": "algorithm",
    "algorithmProperties": { "primitive": "key-agree" }
  },
  "properties": [{ "name": "cryptomigration:pqc", "value": "classical" }]
}

{
  "bom-ref": "tls://cryptomaths:443#kem:X25519MLKEM768",
  "name": "X25519MLKEM768",
  "cryptoProperties": {
    "assetType": "algorithm",
    "algorithmProperties": { "primitive": "kem" }
  },
  "properties": [{ "name": "cryptomigration:pqc", "value": "hybrid" }]
}`

const SAMPLE_CERTIFICATE = `{
  "bom-ref": "tls://wikiclass:443#cert",
  "name": "wikiclass.org",
  "cryptoProperties": {
    "assetType": "certificate",
    "certificateProperties": {
      "subjectName": "wikiclass.org",
      "issuerName": "YR2 (Let's Encrypt from US)",
      "notValidBefore": "2026-11-28 01:53",
      "notValidAfter": "2027-02-26 01:52",
      "signatureAlgorithmRef": "tls://wikiclass:443#cert-sig:SHA256 with RSA",
      "subjectPublicKeyRef": "tls://wikiclass:443#cert-key"
    }
  }
}

{
  "bom-ref": "tls://wikiclass:443#cert-key",
  "name": "RSA 2048 public key",
  "cryptoProperties": {
    "assetType": "related-crypto-material",
    "relatedCryptoMaterialProperties": {
      "type": "public-key",
      "algorithmRef": "tls://wikiclass:443#cert-key-algo:RSA 2048",
      "size": 2048
    }
  }
}`

const SAMPLE_LIBRARY = `{
  "type": "library",
  "bom-ref": "lib:openssl@3.0.2",
  "name": "openssl",
  "version": "3.0.2",
  "properties": [
    { "name": "cryptomigration:pqc-capability", "value": "needs-provider" },
    { "name": "cryptomigration:pqc-note", "value": "PQC only via oqs-provider; upgrade to OpenSSL >= 3.5" },
    { "name": "cryptomigration:used-by", "value": "nginx:443" },
    { "name": "cryptomigration:used-by", "value": "sshd:22" },
    ...
  ]
}`

function Paper({ kicker, title, byline, href }: { kicker: string; title: string; byline: string; href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="article-preview">
      <span className="article-kicker">{kicker}</span>
      <p className="article-title">{title}</p>
      <p className="article-byline">{byline}</p>
    </a>
  )
}

function Json({ text }: { text: string }) {
  return (
    <div className="code-block code-block-scroll">
      <pre>
        <code>{text}</code>
      </pre>
    </div>
  )
}

function CryptoMigration() {
  return (
    <main className="crypto-migration-page">
      <Link to="/" className="back-link">
        ← Back
      </Link>

      <h1>CBOM, Risk and Migration</h1>
      <p className="chapter-tagline">This is where crypto becomes real!</p>

      <section>
        <p>
          In the previous chapter, we discovered the new field of{' '}
          <Link to="/post-quantum-cryptography">Post-Quantum Cryptography</Link>. We
          learned that Shor's algorithm and the potential arrival of a
          Cryptographically Relevant Quantum Computer (CRQC), alongside the
          threat of Harvest Now, Decrypt Later (HNDL), made a transition from
          classical cryptography (RSA and Elliptic Curves) towards a
          post-quantum safe world necessary!
        </p>
        <p>
          And whilst the possibility of a practical quantum machine being
          able to break elliptic curves remains to be seen (with guesses
          going from not-in-my-lifetime to "within a decade or so"), and
          recent news stories have illustrated the incredible advances of AI
          models in mathematics, it is likely that companies and governments
          will want to know more about their current situation, assess the
          risks and plan a migration. Which is what this chapter is all
          about!
        </p>
        <p>
          As usual, let us first look at some of the research and historical
          background around these issues.
        </p>
      </section>

      <section>
        <h2>PQC Risk Assessment: Mosca's Inequality and QARS</h2>
        <p>
          Back in 2015, Michele Mosca boiled the whole quantum problem down to
          one deceptively simple inequality:
        </p>
        <div className="code-block mosca-formula">
          <code>x + y &gt; z</code>
        </div>
        <p>
          If x, the number of years your data must stay secret, plus y, the
          years it will take you to migrate, is greater than z, the years
          until a cryptographically-relevant quantum computer shows up, then
          you have a problem. And, quite possibly, you already have it today.
          In 2017, he and John Mulholland turned it into a proper
          risk-assessment methodology, and in 2021, together with Marco
          Piani, he surveyed 47 experts to put a date on z.
        </p>
        <p>
          Let's try it. Say a hospital holds patient records that must stay
          confidential for 25 years (x = 25), and its migration will take 5
          years (y = 5). Even if a CRQC is a generous 15 years away (z = 15),
          25 + 5 = 30 is well past 15: anything recorded today could be read
          long before it stops mattering. And that is the sneaky bit about
          Mosca's inequality: the problem doesn't start on Q-day, it starts
          the moment x + y crosses z, which for long-lived data may well
          be... now.
        </p>
        <Paper
          kicker="Research paper"
          title="Cybersecurity in an era with quantum computers: will we be ready?"
          byline="Michele Mosca - IACR ePrint 2015/1075 (IEEE Security & Privacy, 2018)"
          href="https://eprint.iacr.org/2015/1075"
        />
        <Paper
          kicker="Report - PDF"
          title="A Methodology for Quantum Risk Assessment"
          byline="Michele Mosca, John Mulholland - Global Risk Institute, 2017"
          href="https://globalriskinstitute.org/mp-files/a-methodology-for-quantum-risk-assessment-pdf.pdf/"
        />
        <Paper
          kicker="Report - PDF"
          title="2021 Quantum Threat Timeline Report"
          byline="Michele Mosca, Marco Piani - Global Risk Institute, 2022"
          href="https://globalriskinstitute.org/mp-files/quantum-threat-timeline-report-2021-full-report.pdf"
        />
        <p>
          The trouble is that quantum computing has moved a lot faster since
          then, and a guess made in 2021 has aged rather badly. Grigaliūnas
          et al. took the idea further in 2025 with QARS, the Quantum-Adjusted
          Risk Score, which turns Mosca's three numbers into a continuous
          score built on several factors, and a 2026 follow-up by
          Krušniauskas et al. extended it to enterprise infrastructure,
          covering data in transit, in use and at rest.
        </p>
        <Paper
          kicker="Research paper"
          title="Towards a Unified Quantum Risk Assessment"
          byline="Šarūnas Grigaliūnas, Rasa Brūzgienė - Electronics, 2025"
          href="https://doi.org/10.3390/electronics14173338"
        />
        <Paper
          kicker="Research paper"
          title="A Quantum-Adjusted Risk Model for Enterprise Infrastructure Across Data In Transit, In Use, and At Rest"
          byline="Simas Krušniauskas et al. - Electronics, 2026"
          href="https://doi.org/10.3390/electronics15122546"
        />
        <p>
          Instead of a yes or no, QARS gives each asset a score between 0 and
          1, built from three ingredients:
        </p>
        <ul>
          <li>
            <strong>T, the timeline risk:</strong> Mosca's inequality turned
            into a ratio, (x + y) / z. Below 1, you are ahead of the threat.
            Above 1, you're late.
          </li>
          <li>
            <strong>S, the sensitivity:</strong> how much harm a leak would
            do, from Low to Critical.
          </li>
          <li>
            <strong>E, the exposure:</strong> how vulnerable the cryptography
            protecting it is, and how easily its traffic can be harvested.
          </li>
        </ul>
        <p>
          Each one gets a weight, and the weighted sum is the score. The
          beauty of it is that you can finally rank a whole estate: which
          server do we migrate first, and why?
        </p>
        <p>
          I couldn't resist pushing it one step further myself. The weak spot
          of both Mosca and QARS is z: nobody knows when a CRQC will arrive,
          so z is, at the end of the day, an educated guess. But there is a
          date that everyone does know: the compliance deadline. Governments
          have now published theirs (the UK's NCSC wants priority migrations
          done by 2031 and everything by 2035), and missing them comes with
          very real consequences. So in my own version, z becomes the
          earliest published deadline that applies to you: no more guessing,
          just a date written down in black and white. The sensitivity comes
          from where the asset sits (its NIS2 sector, and its layer in the
          business), the exposure from what protects it today, and the three
          get the same weight, because no standard says one should count
          more than another.
        </p>
        <p>Select your own values, and look at the score:</p>
        <QarsCalculator />
      </section>

      <section>
        <h2>CBOM</h2>
        <p>
          So we know how to score the risk of an asset. But which assets?
          Before you can score anything, you need to know what cryptography
          you are actually running, and that is a much harder question than it
          sounds. Which TLS versions does your web server accept? Which key
          exchange does your SSH server offer? Which version of OpenSSL is your
          nginx really using? And what does your own code call when it hashes
          a password?
        </p>
        <p>
          Enter the CBOM, the Cryptography Bill of Materials. You might have
          heard of the SBOM (Software Bill of Materials), the list of every
          piece of software inside an application. A CBOM does the same, but
          for cryptography: every algorithm, certificate, key and protocol,
          where it lives, and what depends on it. The standard format is
          CycloneDX (version 1.6 added cryptographic assets), and it sorts
          everything into four types:
        </p>
        <ul>
          <li>
            <strong>Algorithms:</strong> AES-256-GCM, X25519, ML-KEM-768,
            ECDSA...
          </li>
          <li>
            <strong>Certificates:</strong> who issued them, until when, and
            which algorithms they use.
          </li>
          <li>
            <strong>Protocols:</strong> TLS, SSH, with their versions and
            cipher suites.
          </li>
          <li>
            <strong>Related crypto material:</strong> keys, their type and
            their size (never the key itself!).
          </li>
        </ul>
        <p>
          And they are all linked together: a TLS protocol points to its
          cipher suites, a certificate points to its public key and its
          signature algorithm. That is what makes a CBOM more than a list: you
          can follow the chain and see what breaks if one algorithm falls.
        </p>

        <h3>What does one look like?</h3>
        <p>
          A CBOM is a JSON file, and a long one: the one for Wikiclass below
          has over 2,500 entries. Here are a few, straight from the real
          files. First, a protocol: HTTPS on Wikiclass, with its versions, its
          cipher suites, and a list of references to every algorithm it uses.
        </p>
        <Json text={SAMPLE_PROTOCOL} />
        <p>
          Each of those references points to an algorithm. Every algorithm
          gets a tag telling us where it stands: here, plain X25519 on
          Wikiclass, and the hybrid X25519MLKEM768 on CryptoMaths.
        </p>
        <Json text={SAMPLE_ALGORITHMS} />
        <p>
          A certificate doesn't hold its algorithms directly: it points to its
          signature algorithm and to its public key, which in turn points to
          its own algorithm. Notice that the key appears with its type and
          size, never the key itself.
        </p>
        <Json text={SAMPLE_CERTIFICATE} />
        <p>
          And finally, a library, from the application view: which crypto
          library is installed, which services load it, and whether it can do
          post-quantum at all.
        </p>
        <Json text={SAMPLE_LIBRARY} />

        <h3>Three views</h3>
        <p>
          There is no single tool that sees everything, so we look at a server
          from three angles:
        </p>
        <div className="table-scroll-x">
          <table className="ref-table">
            <thead>
              <tr>
                <th>View</th>
                <th>Where from</th>
                <th>What it sees</th>
                <th>What it misses</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>External</td>
                <td>Outside, over the network</td>
                <td>What a client actually negotiates: protocols, key exchange, certificate</td>
                <td>Library versions, anything not exposed</td>
              </tr>
              <tr>
                <td>Internal</td>
                <td>On the server itself</td>
                <td>Certificates, keys and crypto configuration on disk</td>
                <td>What is actually switched on</td>
              </tr>
              <tr>
                <td>Application</td>
                <td>On the server and in the code</td>
                <td>Which crypto library each service loads, and what the code calls</td>
                <td>Anything outside the code it reads</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          And here is the interesting part: when the three views disagree, you
          have found something. A library able to do post-quantum key
          exchange, behind a server that doesn't offer it? That's a
          configuration gap. A server announcing OpenSSL 3.0 everywhere, while
          negotiating ML-KEM on the wire? Someone, somewhere, built their own.
        </p>
        <p>
          The scripts I used, and the full CBOMs, are all in the{' '}
          <a href={`${REPO}/tree/main/cbom`} target="_blank" rel="noopener noreferrer">
            CryptoMaths repository
          </a>
          .
        </p>

        <h3>Example 1 - wikiclass.org</h3>
        <p>
          Wikiclass is the site our quizzes live on, and a perfectly healthy,
          maintained server... on the face of it. From the outside:
        </p>
        <ul>
          <li>
            <strong>HTTPS:</strong> TLS 1.2 and 1.3 only, forward secrecy
            everywhere, modern ciphers, and a Let's Encrypt certificate with an
            RSA 2048 key. A solid classical setup, but "KEMs offered: None": no
            post-quantum key exchange at all.
          </li>
          <li>
            <strong>SSH:</strong> this one surprised me. OpenSSH already
            offers <code>sntrup761x25519-sha512</code>, a hybrid of the
            post-quantum NTRU Prime and X25519. So SSH is already protected
            against harvest now, decrypt later!
          </li>
        </ul>
        <p>
          The same server, quantum-safe on one door and classical on the
          other. Each protocol has its own library (OpenSSH for SSH, OpenSSL
          for HTTPS), its own configuration, and its own migration status. And
          you would only ever find this out by looking at each of them, which
          is exactly what a CBOM is for.
        </p>
        <p>
          The SSH banner also gives the game away:{' '}
          <code>OpenSSH_8.9p1 Ubuntu-3ubuntu0.18</code> means Ubuntu 22.04,
          which ships OpenSSL 3.0. And OpenSSL 3.0 simply can't do ML-KEM.
        </p>
        <p>
          But a banner is a clue, not a proof. So I logged into the server
          itself and ran the internal and application views. Ubuntu 22.04.5,
          OpenSSL 3.0.2: confirmed. And nginx and sshd both load it. Two more
          things turned up from the inside, which no scan from the outside
          could ever have shown:
        </p>
        <ul>
          <li>
            <strong>The post-quantum-ready piece is in the wrong place.</strong>{' '}
            PocketBase, the database behind the quizzes, is built with Go 1.24,
            whose TLS has offered X25519MLKEM768 by default since that version.
            Ready! Except that PocketBase sits behind nginx, so no client ever
            talks TLS to it. The door that faces the internet is nginx's, with
            OpenSSL 3.0. A list of what your libraries <em>can</em> do will
            happily tell you "we have PQC". Only the external view tells you
            what your users actually get.
          </li>
          <li>
            <strong>The trust store drowns everything else.</strong> The
            internal view found 413 certificates and 455 keys... almost all of
            them from Ubuntu's own list of trusted certificate authorities, in{' '}
            <code>/etc/ssl/certs</code>. The assets that are actually mine, the
            Let's Encrypt certificate and the SSH host keys, are a handful lost
            in the crowd. Telling apart what you <em>trust</em> from what you{' '}
            <em>own</em> is a big part of making a CBOM useful.
          </li>
        </ul>

        <h3>Example 2 - cryptomaths.org</h3>
        <p>
          CryptoMaths runs on a much newer server: Ubuntu 26.04, with OpenSSL
          3.5. From the outside:
        </p>
        <ul>
          <li>
            <strong>HTTPS:</strong> TLS 1.2 and 1.3, and the hybrid
            X25519MLKEM768 is offered: a modern browser connecting today gets a
            post-quantum key exchange.
          </li>
          <li>
            <strong>SSH:</strong> OpenSSH 10.2, offering{' '}
            <code>mlkem768x25519-sha256</code>, the ML-KEM hybrid, first in
            line.
          </li>
          <li>
            <strong>The certificate:</strong> still classical, ECDSA P-256. And
            that's fine! A certificate's signature only has to hold up during
            the handshake. Forge it in 2035, and you still can't go back and
            impersonate the server in a 2026 session. That is the trust now,
            forge later story from the{' '}
            <Link to="/post-quantum-cryptography">previous chapter</Link>.
          </li>
        </ul>
        <p>And from the inside, three things I did not expect:</p>
        <ul>
          <li>
            <strong>My own configuration was lying to me.</strong> For the{' '}
            <Link to="/tls">TLS chapter</Link>, I had deliberately switched
            ML-KEM off in nginx, so the live scan would show a server rejecting
            it. The setting is still there, in black and white... and the
            server offers ML-KEM anyway! nginx only applies that setting in its{' '}
            <em>default</em> server, and with several sites on the same
            machine, another one had quietly taken that role. Read the
            configuration, and you'd swear ML-KEM is off. Look at the wire, and
            it's on. The views disagree, and that is exactly how you find these
            things.
          </li>
          <li>
            <strong>Post-quantum is already there, in a corner I never looked.</strong>{' '}
            The internal view found the certificates Linux's firmware updater
            (fwupd) uses to check firmware before installing it. Two of them,
            side by side: the classical LVFS CA, valid from 2017 to 2047, and
            the "LVFS CA 2025PQ", signed with ML-DSA-87 and valid until 2060.
            Firmware signatures have to stay trusted for decades, which makes
            them the textbook trust now, forge later case. So the people
            signing Linux firmware have already moved!
          </li>
          <li>
            <strong>One library can't do PQC at all:</strong> OpenJDK 21, which
            runs the Java node behind my Canton course. Java only gained ML-KEM
            in version 24. But, like PocketBase on Wikiclass, it sits behind
            nginx, so it never meets a client directly.
          </li>
        </ul>
      </section>

      <section>
        <h2>Comparing the Two</h2>
        <div className="table-scroll-x">
          <table className="ref-table">
            <thead>
              <tr>
                <th></th>
                <th>wikiclass.org</th>
                <th>cryptomaths.org</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>OS</td>
                <td>Ubuntu 22.04</td>
                <td>Ubuntu 26.04</td>
              </tr>
              <tr>
                <td>OpenSSL used by nginx</td>
                <td>3.0.2, can't do ML-KEM</td>
                <td>3.5.5, ready</td>
              </tr>
              <tr>
                <td>HTTPS key exchange</td>
                <td>Classical only</td>
                <td>Hybrid X25519MLKEM768</td>
              </tr>
              <tr>
                <td>SSH key exchange</td>
                <td>Hybrid sntrup761x25519</td>
                <td>Hybrid mlkem768x25519</td>
              </tr>
              <tr>
                <td>Certificate</td>
                <td>RSA 2048</td>
                <td>ECDSA P-256</td>
              </tr>
              <tr>
                <td>PQC certificates on disk</td>
                <td>None</td>
                <td>ML-DSA-87 (firmware CA)</td>
              </tr>
              <tr>
                <td>Protected against HNDL</td>
                <td>SSH only</td>
                <td>HTTPS and SSH</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Two servers, both maintained, both perfectly respectable by today's
          standards... and yet one of them is wide open to harvest now, decrypt
          later on the door that matters most, its website. The difference
          isn't how well they were configured. It's simply <em>when</em> they
          were built: Wikiclass sits on an OS whose OpenSSL was released
          before ML-KEM even existed.
        </p>
        <p>
          So how would we bring Wikiclass up to speed? Upgrade the whole OS?
          Build a newer OpenSSL just for nginx, and leave the rest of the
          system alone? Each route has its own costs and traps, and the CBOM has
          a lot to say about every one of them. That is exactly what we do,
          step by step and on our own virtual machines, in the course's
          practicals.
        </p>
        <p>Download the CBOMs, and explore them yourself:</p>
        <div className="spec-link-row">
          <a
            href={`${REPO}/blob/main/cbom/cboms/wikiclass/2026-11-28/cbom.json`}
            target="_blank"
            rel="noopener noreferrer"
            className="spec-link"
          >
            wikiclass.org
          </a>
          <a
            href={`${REPO}/blob/main/cbom/cboms/cryptomaths/2026-11-28/cbom.json`}
            target="_blank"
            rel="noopener noreferrer"
            className="spec-link"
          >
            cryptomaths.org
          </a>
        </div>
      </section>
    </main>
  )
}

export default CryptoMigration
