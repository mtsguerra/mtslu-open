import type { CSSProperties } from 'react'
import { Plus, X } from 'lucide-react'
import { Stepper } from './ui'
import { colorOf } from './screens/Filaments'

// Texto por cima da cor: escuro nas cores claras (amarelo, branco), branco nas restantes.
const inkOn = (c: string) => {
  const m = /^#(..)(..)(..)$/.exec(c)
  return m && (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) / 255 > 0.62 ? '#141414' : '#ffffff'
}

export type ColorRow = { f: string; g: string }
export const emptyRows = (): ColorRow[] => [{ f: '', g: '' }, { f: '', g: '' }]

/** Uma linha por cor do AMS: filamento e gramas. */
export default function ColorRows({ rows, onChange, filaments, label }: { rows: ColorRow[]; onChange: (r: ColorRow[]) => void; filaments: { id: number; name: string }[]; label: string }) {
  const set = (i: number, patch: Partial<ColorRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <fieldset className="colors">
      <legend>{label}</legend>
      {rows.map((r, i) => {
        const name = filaments.find(f => String(f.id) === r.f)?.name
        return (
          <div key={i} className={`cr-row ${name ? 'has' : ''}`} style={(name ? { '--c': colorOf(name), '--ink': inkOn(colorOf(name)) } : { '--c': 'var(--muted)' }) as unknown as CSSProperties}>
            <label className="cr-pick">
              <span className="sr-only">Cor {i + 1}</span>
              <i className="cr-dot" aria-hidden />
              <select value={r.f} onChange={e => set(i, { f: e.target.value })}>
                <option value="" disabled>Escolher cor</option>
                {filaments.map(f => <option key={f.id} value={f.id}>{f.name.replace(/^PLA Basic\s+/i, '')}</option>)}
              </select>
            </label>
            <Stepper value={r.g} onChange={g => set(i, { g })} placeholder="0" label={`gramas da cor ${i + 1}`} />
            {rows.length > 1 && <button type="button" className="icon-btn quiet" aria-label={`Remover cor ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}><X size={18} /></button>}
          </div>
        )
      })}
      <button type="button" className="pill quiet" onClick={() => onChange([...rows, { f: '', g: '' }])}><Plus size={16} aria-hidden /> Outra cor</button>
    </fieldset>
  )
}
