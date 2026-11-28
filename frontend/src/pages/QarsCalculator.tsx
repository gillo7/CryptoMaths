import { useState } from 'react'

// QARS as published (Grigaliūnas and Brūzgienė, Electronics 2025):
//   r = (x + y) / z,  T = 1 / (1 + e^(-α (r - 1)))
//   S = sensitivity tier (Low 0.25 ... Critical 1)
//   E = v · q  (v = 1 if RSA/ECC/DH protect the asset, 0 if PQC; q = harvestability)
//   QARS = wT·T + wS·S + wE·E, weights summing to 1 (equal by default, or the paper's sector profiles)

const ALPHA = 4

const X_OPTIONS = [1, 5, 10, 25, 50]
const Y_OPTIONS = [2, 5, 10]
const Z_OPTIONS = [10, 15, 20, 30]

const TIERS = [
  { id: 'Low', score: 0.25 },
  { id: 'Moderate', score: 0.5 },
  { id: 'High', score: 0.75 },
  { id: 'Critical', score: 1 },
]

const PROTECTION = [
  { id: 'classical', label: 'RSA / ECC / DH', v: 1 },
  { id: 'pqc', label: 'Post-quantum or hybrid', v: 0 },
]

const HARVEST = [
  { id: 'internal', label: 'Internal network', q: 0.25 },
  { id: 'cloud', label: 'Cloud storage', q: 0.5 },
  { id: 'internet', label: 'Over the internet', q: 1 },
]

const PROFILES = [
  { id: 'equal', label: 'Equal', w: [1 / 3, 1 / 3, 1 / 3] },
  { id: 'finance', label: 'Finance', w: [0.4, 0.4, 0.2] },
  { id: 'iot', label: 'IoT', w: [0.5, 0.2, 0.3] },
  { id: 'cloud', label: 'Cloud', w: [0.3, 0.2, 0.5] },
]

function Buttons<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: T[]
  value: T
  onChange: (v: T) => void
  label: (v: T) => string
}) {
  return (
    <div className="cost-selector">
      {options.map((o) => (
        <button
          key={String(o)}
          type="button"
          onClick={() => onChange(o)}
          className={o === value ? 'cost-button cost-button-active' : 'cost-button'}
        >
          {label(o)}
        </button>
      ))}
    </div>
  )
}

function QarsCalculator() {
  const [x, setX] = useState(25)
  const [y, setY] = useState(5)
  const [z, setZ] = useState(15)
  const [tier, setTier] = useState('Critical')
  const [prot, setProt] = useState('classical')
  const [harvest, setHarvest] = useState('internet')
  const [profile, setProfile] = useState('equal')

  const r = (x + y) / z
  const t = 1 / (1 + Math.exp(-ALPHA * (r - 1)))
  const s = TIERS.find((o) => o.id === tier)!.score
  const v = PROTECTION.find((o) => o.id === prot)!.v
  const q = HARVEST.find((o) => o.id === harvest)!.q
  const e = v * q
  const [wt, ws, we] = PROFILES.find((o) => o.id === profile)!.w
  const qars = wt * t + ws * s + we * e
  const late = x + y > z

  return (
    <div className="explorer">
      <span className="exercise-badge">Explore</span>

      <p className="demo-note">x: how many years must the data stay secret?</p>
      <Buttons options={X_OPTIONS} value={x} onChange={setX} label={(o) => `${o}y`} />

      <p className="demo-note">y: how many years will the migration take?</p>
      <Buttons options={Y_OPTIONS} value={y} onChange={setY} label={(o) => `${o}y`} />

      <p className="demo-note">z: how many years until a CRQC? (your estimate)</p>
      <Buttons options={Z_OPTIONS} value={z} onChange={setZ} label={(o) => `${o}y`} />

      <p className="demo-note">Sensitivity: how much harm would a leak do?</p>
      <Buttons options={TIERS.map((o) => o.id)} value={tier} onChange={setTier} label={(o) => o} />

      <p className="demo-note">Exposure: what protects it, and how easily can it be harvested?</p>
      <Buttons
        options={PROTECTION.map((o) => o.id)}
        value={prot}
        onChange={setProt}
        label={(o) => PROTECTION.find((p) => p.id === o)!.label}
      />
      <Buttons
        options={HARVEST.map((o) => o.id)}
        value={harvest}
        onChange={setHarvest}
        label={(o) => HARVEST.find((p) => p.id === o)!.label}
      />

      <p className="demo-note">Weights: equal by default, or one of the paper's sector profiles</p>
      <Buttons
        options={PROFILES.map((o) => o.id)}
        value={profile}
        onChange={setProfile}
        label={(o) => PROFILES.find((p) => p.id === o)!.label}
      />

      <div className="multibox">
        <div className="multibox-row">
          <span className="multibox-label">Mosca</span>
          <code className="multibox-value">
            {x} + {y} = {x + y} {late ? '>' : '≤'} {z}: {late ? 'already late' : 'still in time'}
          </code>
        </div>
        <div className="multibox-row">
          <span className="multibox-label">T, timeline</span>
          <code className="multibox-value">
            r = {r.toFixed(2)}, T = {t.toFixed(2)}
          </code>
        </div>
        <div className="multibox-row">
          <span className="multibox-label">S, sensitivity</span>
          <code className="multibox-value">{s.toFixed(2)}</code>
        </div>
        <div className="multibox-row">
          <span className="multibox-label">E, exposure</span>
          <code className="multibox-value">
            {v} × {q.toFixed(2)} = {e.toFixed(2)}
          </code>
        </div>
        <div className="multibox-row">
          <span className="multibox-label">QARS</span>
          <code className="multibox-value">
            {wt.toFixed(2)}·{t.toFixed(2)} + {ws.toFixed(2)}·{s.toFixed(2)} + {we.toFixed(2)}·{e.toFixed(2)} ={' '}
            <strong>{qars.toFixed(2)}</strong>
          </code>
        </div>
      </div>
    </div>
  )
}

export default QarsCalculator
