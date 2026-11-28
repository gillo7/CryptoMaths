import { useState } from 'react'

// QARS as adapted in PQC_Risk_Framework: Z is the earliest published compliance deadline,
// T = min(1, (X + Y) / Z) without the logistic curve, S from a NIS2 x Purdue matrix,
// E from the crypto posture (harvestability constant c = 1), even weights.

const X_PRESETS = [
  { id: 'sec', label: 'Financial, SEC 17a-4', years: 6 },
  { id: 'sox', label: 'Financial, Sarbanes-Oxley', years: 7 },
  { id: 'logs', label: 'Cloud logs (estimate)', years: 10 },
  { id: 'patent', label: 'Patented IP', years: 20 },
  { id: 'secret', label: 'Trade secret (estimate)', years: 30 },
  { id: 'health', label: 'Health data (estimate)', years: 100 },
]

const Y_PRESETS = [
  { id: 'internal', label: 'Internal', years: 5 },
  { id: 'third', label: 'Third-party', years: 10 },
]

const ANNEX = [
  { id: 'i', label: 'NIS2 Annex I' },
  { id: 'ii', label: 'NIS2 Annex II' },
  { id: 'none', label: 'Not regulated' },
]

const PURDUE = [
  { id: 'l01', label: 'Safety, control (L0-1)' },
  { id: 'l2', label: 'Supervisory (L2)' },
  { id: 'l3', label: 'Operations, DMZ (L3)' },
  { id: 'l45', label: 'Business IT (L4-5)' },
]

type Tier = 'Low' | 'Moderate' | 'High' | 'Critical'

const MATRIX: Record<string, Tier> = {
  'i/l01': 'Critical',
  'i/l2': 'Critical',
  'i/l3': 'High',
  'i/l45': 'Moderate',
  'ii/l01': 'High',
  'ii/l2': 'High',
  'ii/l3': 'Moderate',
  'ii/l45': 'Low',
  'none/l01': 'Moderate',
  'none/l2': 'Moderate',
  'none/l3': 'Low',
  'none/l45': 'Low',
}

const TIER_SCORE: Record<Tier, number> = {
  Low: 0.25,
  Moderate: 0.5,
  High: 0.75,
  Critical: 1,
}

const POSTURES = [
  { id: 'classical', label: 'RSA / ECC / DH', score: 1 },
  { id: 'pqc', label: 'PQC only', score: 0.4 },
  { id: 'hybrid', label: 'Hybrid', score: 0.15 },
  { id: 'aes128', label: 'Symmetric only, AES-128', score: 0.6 },
  { id: 'aes256', label: 'Symmetric only, AES-256', score: 0.15 },
]

const JURISDICTIONS = ['UK', 'EU', 'US high-value', 'US federal'] as const
type Jurisdiction = (typeof JURISDICTIONS)[number]

function deadline(j: Jurisdiction, tier: Tier): number {
  if (j === 'UK') return 2035
  if (j === 'US high-value') return 2030
  if (j === 'US federal') return 2035
  return tier === 'High' || tier === 'Critical' ? 2030 : 2035
}

function Options<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
}) {
  return (
    <div className="cost-selector">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={o.id === value ? 'cost-button cost-button-active' : 'cost-button'}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function QarsCalculator() {
  const year = new Date().getFullYear()
  const [xId, setXId] = useState('health')
  const [yId, setYId] = useState('internal')
  const [annex, setAnnex] = useState('none')
  const [purdue, setPurdue] = useState('l45')
  const [juris, setJuris] = useState<Jurisdiction[]>(['UK'])
  const [posture, setPosture] = useState('classical')

  const x = X_PRESETS.find((p) => p.id === xId)!.years
  const y = Y_PRESETS.find((p) => p.id === yId)!.years
  const tier = MATRIX[`${annex}/${purdue}`]
  const s = TIER_SCORE[tier]
  const zYear = Math.min(...(juris.length ? juris : (['UK'] as Jurisdiction[])).map((j) => deadline(j, tier)))
  const z = zYear - year
  const t = z <= 0 ? 1 : Math.min(1, (x + y) / z)
  const e = POSTURES.find((p) => p.id === posture)!.score
  const qars = (t + s + e) / 3
  const late = z <= 0 || x + y > z

  const toggle = (j: Jurisdiction) =>
    setJuris((cur) => (cur.includes(j) ? cur.filter((c) => c !== j) : [...cur, j]))

  return (
    <div className="explorer">
      <span className="exercise-badge">Explore</span>

      <p className="demo-note">x: how long must the data stay secret?</p>
      <Options
        options={X_PRESETS.map((p) => ({ id: p.id, label: `${p.label}: ${p.years}y` }))}
        value={xId}
        onChange={setXId}
      />

      <p className="demo-note">y: how long will the migration take?</p>
      <Options
        options={Y_PRESETS.map((p) => ({ id: p.id, label: `${p.label}: ${p.years}y` }))}
        value={yId}
        onChange={setYId}
      />

      <p className="demo-note">Sensitivity: which sector, and which layer of the business?</p>
      <Options options={ANNEX} value={annex} onChange={setAnnex} />
      <Options options={PURDUE} value={purdue} onChange={setPurdue} />

      <p className="demo-note">z: which deadlines apply to you? (the earliest one wins)</p>
      <div className="cost-selector">
        {JURISDICTIONS.map((j) => (
          <button
            key={j}
            type="button"
            onClick={() => toggle(j)}
            className={juris.includes(j) ? 'cost-button cost-button-active' : 'cost-button'}
          >
            {j}: {deadline(j, tier)}
          </button>
        ))}
      </div>

      <p className="demo-note">Exposure: what protects it today?</p>
      <Options options={POSTURES} value={posture} onChange={setPosture} />

      <div className="multibox">
        <div className="multibox-row">
          <span className="multibox-label">Mosca</span>
          <code className="multibox-value">
            {x} + {y} = {x + y} {late ? '>' : '≤'} {Math.max(z, 0)} years to {zYear}:{' '}
            {late ? 'already late' : 'still in time'}
          </code>
        </div>
        <div className="multibox-row">
          <span className="multibox-label">T, timeline</span>
          <code className="multibox-value">{t.toFixed(2)}</code>
        </div>
        <div className="multibox-row">
          <span className="multibox-label">S, sensitivity</span>
          <code className="multibox-value">
            {s.toFixed(2)} ({tier})
          </code>
        </div>
        <div className="multibox-row">
          <span className="multibox-label">E, exposure</span>
          <code className="multibox-value">{e.toFixed(2)}</code>
        </div>
        <div className="multibox-row">
          <span className="multibox-label">QARS</span>
          <code className="multibox-value">
            ({t.toFixed(2)} + {s.toFixed(2)} + {e.toFixed(2)}) / 3 = <strong>{qars.toFixed(2)}</strong>
          </code>
        </div>
      </div>
    </div>
  )
}

export default QarsCalculator
