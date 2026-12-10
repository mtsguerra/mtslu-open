import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { eur, grams, useRows, type Filament, type Print, type Product, type Note, type Profile, type Sale } from '../db'
import Notes from '../Notes'
import ShipWarnings from '../ShipWarnings'
import { calendarEvents, dayKeyOf, filamentNeeded, pieceStock, type CalKind } from '../stats'
import { saleCoder } from './Sales'
import { tint } from './Filaments'
import { initials } from './Products'
import { Group, More } from '../ui'

const LABEL: Record<CalKind, string> = { atrasado: 'Envio atrasado', prazo: 'Prazo de envio', venda: 'Venda', concluida: 'Concluída', receber: 'Enviada, por receber' }
const ORDER: CalKind[] = ['atrasado', 'prazo', 'receber', 'venda', 'concluida']
const WEEK = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']
const cap = (t: string) => t[0].toUpperCase() + t.slice(1)

/** Calendário das vendas: prazos de envio da Vinted (5 dias úteis), atrasos, vendas, concluídas e por receber.
 *  No Início aparece com `onOpen`, compacto (só a semana atual), e o botão leva à página só dele. */
export default function Calendar({ onOpen, onSell }: { onOpen?: () => void; onSell?: () => void }) {
  const [sales] = useRows<Sale>('sales')
  const [products] = useRows<Product>('products')
  const [prints] = useRows<Print>('prints')
  const [filaments] = useRows<Filament>('filaments')
  const [people] = useRows<Profile>('profiles')
  const [notes] = useRows<Note>('notes')
  const now = new Date()
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))
  const [sel, setSel] = useState(dayKeyOf(now))
  const code = saleCoder(sales, products, people)
  const name = new Map(products.map(p => [p.id, p.name]))
  // miniatura igual à de Vender (foto, ou iniciais na cor do filamento), com a bolinha do tipo no canto
  const thumb = (id: number, kind: CalKind) => {
    const p = products.find(x => x.id === id), f = p?.default_filament_id ? filaments.find(x => x.id === p.default_filament_id) : undefined
    return (
      <span className={`pp-thumb cal-thumb ${p?.photo ? '' : 'cover'}`} style={p?.photo ? undefined : f ? tint(f.name) : undefined}>
        {p?.photo ? <img src={p.photo} alt="" loading="lazy" /> : <b aria-hidden>{initials(p?.name ?? '?')}</b>}
        <i className={`cal-dot k-${kind}`} aria-hidden />
      </span>
    )
  }
  const ev = calendarEvents(sales, now)

  // Avisos do topo
  const late = [...ev.values()].flat().filter(e => e.kind === 'atrasado').map(e => e.sale)
  const { need } = filamentNeeded(products, pieceStock(prints, sales, products))
  const short = [...need].map(([id, g]) => ({ id, f: filaments.find(x => x.id === id), g })).filter(x => x.f && x.g > x.f.stock_g) // sem os rolos carregados não avisa
  const owed = sales.filter(x => x.shipped_at && !x.paid)
  const reminders = notes.filter(n => !n.done && n.due && n.due <= dayKeyOf(now)) // lembretes do dia ou já passados

  // Grelha do mês, a começar à segunda
  const first = (month.getDay() + 6) % 7
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const compact = !!onOpen
  const cells = compact
    ? Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7 + i))
    : [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))]
  const [dir, setDir] = useState(0) // -1 / 1: de que lado entra o mês novo
  const shift = (n: number) => { setDir(n); setMonth(m => new Date(m.getFullYear(), m.getMonth() + n, 1)) }
  const today = dayKeyOf(now), onThisMonth = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth()
  const goToday = () => { setDir(0); setMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setSel(today) }
  // deslizar o dedo na grelha muda de mês
  const swipe = useRef<number | null>(null)
  const picked = (ev.get(sel) ?? []).toSorted((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))

  return (
    <div className="cal">
      {/* só na página do calendário: no Início já estão em "Atenção" */}
      {onSell && <div className="ship-list"><ShipWarnings sales={sales} products={products} people={people} onSell={onSell} /></div>}
      {(late.length > 0 || short.length > 0 || owed.length > 0 || reminders.length > 0) && (
        <Group title="Avisos" tone="warn" id="cal-avisos">
          {late.length > 0 && <div className="cell"><i className="cal-dot k-atrasado" aria-hidden /><span className="cell-main"><strong>{late.length} {late.length === 1 ? 'envio atrasado' : 'envios atrasados'}</strong><small>{late.map(code).join(' · ')}</small></span></div>}
          {short.map(({ id, f, g }) => <div key={id} className="cell"><span className="cell-main"><strong>{f?.name ?? 'Rolo'} não chega</strong><small>precisa {grams(g)} · há {grams(f?.stock_g ?? 0)}</small></span></div>)}
          {reminders.length > 0 && <div className="cell"><i className="cal-dot k-nota" aria-hidden /><span className="cell-main"><strong>{reminders.length} {reminders.length === 1 ? 'lembrete' : 'lembretes'}</strong><small>{reminders.map(n => n.body).join(' · ')}</small></span></div>}
          {owed.length > 0 && <div className="cell"><i className="cal-dot k-receber" aria-hidden /><span className="cell-main"><strong>Por receber {eur(owed.reduce((a, x) => a + x.quantity * x.unit_price, 0))}</strong><small>{owed.length} {owed.length === 1 ? 'venda enviada' : 'vendas enviadas'} sem pagamento</small></span></div>}
        </Group>
      )}

      <section className="group-wrap">
        {compact ? (
        <div className="cal-head">
          <h2 className="group-title">Esta semana</h2>
          <button className="pill quiet cal-today" onClick={onOpen}>Abrir calendário</button>
        </div>
        ) : (
        <div className="cal-head">
          <h2 className="group-title" aria-live="polite">{cap(month.toLocaleDateString('pt-BR', { month: 'long' }))} <span className="cal-year">{month.getFullYear()}</span></h2>
          {(!onThisMonth || sel !== today) && <button className="pill quiet cal-today" onClick={goToday}>Hoje</button>}
          <button className="icon-btn" onClick={() => shift(-1)} aria-label="Mês anterior"><ChevronLeft size={22} /></button>
          <button className="icon-btn" onClick={() => shift(1)} aria-label="Mês seguinte"><ChevronRight size={22} /></button>
        </div>
        )}
        <div className={`group cal-box ${compact ? 'week' : ''}`}
          onPointerDown={e => { swipe.current = e.clientX }}
          onPointerUp={e => { const dx = e.clientX - (swipe.current ?? e.clientX); swipe.current = null; if (!compact && Math.abs(dx) > 50) shift(dx < 0 ? 1 : -1) }}>
        <div key={month.getTime()} className={`cal-grid ${dir ? `from-${dir > 0 ? 'right' : 'left'}` : ''}`} role="grid">
          {WEEK.map(w => <span key={w} className="cal-wd">{w}</span>)}
          {cells.map((d, i) => {
            if (!d) return <span key={`b${i}`} />
            const k = dayKeyOf(d), es = ev.get(k) ?? []
            const kinds = ORDER.filter(o => es.some(e => e.kind === o))
            const noted = notes.some(n => n.due === k && !n.done)
            return (
              <button key={k} className={`cal-day ${k === sel ? 'on' : ''} ${k === today ? 'today' : ''} ${k < today ? 'past' : ''}`} onClick={() => setSel(k)} aria-label={`${d.getDate()}: ${[...kinds.map(o => LABEL[o]), ...(noted ? ['Nota'] : [])].join(', ') || 'nada'}`}>
                <span className="cal-n">{d.getDate()}</span>
                <span className="cal-dots" aria-hidden>{kinds.map(o => <i key={o} className={`k-${o}`} />)}{noted && <i className="k-nota" />}</span>
              </button>
            )
          })}
        </div>
        {!compact && <div className="cal-legend" aria-hidden>{ORDER.map(o => <span key={o}><i className={`cal-dot k-${o}`} />{LABEL[o]}</span>)}<span><i className="cal-dot k-nota" />Nota</span></div>}
        </div>
      </section>

      {(!compact || picked.length > 0) && <Group key={sel} id="cal-dia" title={cap(new Date(`${sel}T12:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }))}>
        {picked.length === 0 ? <p className="cal-none">Nada neste dia.</p> : <More items={picked}>{e => (
          <div key={`${e.kind}-${e.sale.id}`} className="cell cal-row">
            {thumb(e.sale.product_id, e.kind)}
            <span className="cell-main"><strong>{e.sale.quantity}× {name.get(e.sale.product_id)}</strong><small><span className={`cal-kind k-${e.kind}`}>{LABEL[e.kind]}</span> · <span className="st-code">{code(e.sale)}</span>{e.sale.customer ? ` · ${e.sale.customer}` : ''}</small></span>
            <span className="cell-value">{eur(e.sale.quantity * e.sale.unit_price)}</span>
          </div>
        )}</More>}
      </Group>}

      {!compact && <section className="group-wrap"><h2 className="group-title">Notas do dia</h2><Notes key={sel} day={sel} /></section>}
    </div>
  )
}
