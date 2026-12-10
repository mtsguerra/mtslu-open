import { useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'

const key = (d: Date) => d.toLocaleDateString('en-CA') // AAAA-MM-DD na hora local
const br = (k: string) => k.split('-').reverse().join('/') // dd/mm/aaaa
const WEEK = [['D', 'domingo'], ['S', 'segunda'], ['T', 'terça'], ['Q', 'quarta'], ['Q', 'quinta'], ['S', 'sexta'], ['S', 'sábado']]

/** Data num toque: Hoje, Ontem ou Outro dia (grelha do mês, como no Calendário). Sem datas depois de `max`.
 *  Envia `name` em AAAA-MM-DD num input escondido, como o antigo input type=date. */
export default function DatePick({ name, value, max, label }: { name: string; value: string; max: string; label: string }) {
  const top = new Date(`${max}T12:00`)
  const yesterday = key(new Date(top.getFullYear(), top.getMonth(), top.getDate() - 1))
  const [v, setV] = useState(value)
  const [other, setOther] = useState(value !== max && value !== yesterday) // data antiga: abre já em "Outro dia"
  const [month, setMonth] = useState(() => { const d = new Date(`${value}T12:00`); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const lastMonth = month.getFullYear() === top.getFullYear() && month.getMonth() === top.getMonth()
  const shift = (n: number) => setMonth(m => new Date(m.getFullYear(), m.getMonth() + n, 1))
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells = [...Array(month.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))]
  const quick = (k: string) => { setV(k); setOther(false); const d = new Date(`${k}T12:00`); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)) }

  return (
    <fieldset className="date-pick">
      <legend>{label}</legend>
      <input type="hidden" name={name} value={v} />
      <div className="chips">
        <button type="button" className="chip" aria-pressed={!other && v === max} onClick={() => quick(max)}>Hoje</button>
        <button type="button" className="chip" aria-pressed={!other && v === yesterday} onClick={() => quick(yesterday)}>Ontem</button>
        <button type="button" className="chip" aria-pressed={other} aria-expanded={other} onClick={() => setOther(o => !o)}>Outro dia <ChevronDown size={16} aria-hidden /></button>
      </div>
      {other && (
        <div className="date-cal">
          <div className="date-head">
            <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label="Mês anterior"><ChevronLeft size={20} /></button>
            <strong aria-live="polite">{month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(' de ', ' ')}</strong>
            <button type="button" className="icon-btn" onClick={() => shift(1)} disabled={lastMonth} aria-label="Mês seguinte"><ChevronRight size={20} /></button>
          </div>
          <div className="cal-grid" role="group" aria-label="Dias do mês">
            {WEEK.map(([l, full], i) => <abbr key={i} className="cal-wd" title={full}>{l}</abbr>)}
            {cells.map((d, i) => {
              if (!d) return <span key={`b${i}`} />
              const k = key(d)
              return (
                <button key={k} type="button" className={`cal-day ${k === v ? 'on' : ''} ${k === max ? 'today' : ''}`} disabled={k > max}
                  aria-pressed={k === v} aria-label={d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} onClick={() => setV(k)}>
                  <span className="cal-n">{d.getDate()}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
      <p className="date-chosen">Escolhido: <strong>{br(v)}</strong></p>
    </fieldset>
  )
}
