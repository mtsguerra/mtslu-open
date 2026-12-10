import { useState, type CSSProperties, type FormEvent } from 'react'
import { ChevronLeft, Disc3, Ellipsis, Package, Percent, Printer, Trash2, Truck, Wrench, Zap, type LucideIcon } from 'lucide-react'
import { eur, num, removeWithUndo, save, useRows, type Expense, type Profile, type Sale } from '../db'
import { toast } from '../toast'
import { supabase } from '../supabase'
import Payback from '../Payback'
import { Empty, Skeleton, useFresh } from '../ui'

const CATEGORIES = ['equipamento', 'filamento', 'embalagem', 'portes', 'taxas', 'manutencao', 'energia', 'outro']
const ICON: Record<string, LucideIcon> = { equipamento: Printer, filamento: Disc3, embalagem: Package, portes: Truck, taxas: Percent, manutencao: Wrench, energia: Zap, outro: Ellipsis }
const EXAMPLE: Record<string, string> = { equipamento: 'A1 Combo, AMS, bico 0,2', filamento: '2 rolos PLA Basic', embalagem: 'Caixas e fita', portes: 'CTT, Vinted Go', taxas: 'Comissão da feira', manutencao: 'Graxa lubrificante, PEI', energia: 'Luz de dezembro', outro: 'Descrição curta' }
const label = (c: string) => (c === 'portes' ? 'Frete' : c === 'manutencao' ? 'Manutenção' : c[0].toUpperCase() + c.slice(1))
const Icon = ({ c, size = 18 }: { c: string; size?: number }) => { const I = ICON[c] ?? Ellipsis; return <I size={size} aria-hidden /> }

export default function Expenses({ back }: { back: () => void }) {
  const [expenses, reload, loaded] = useRows<Expense>('expenses')
  const [sales] = useRows<Sale>('sales')
  const [people] = useRows<Profile>('profiles')
  const who = new Map(people.map(p => [p.id, p.name]))
  const [cat, setCat] = useState('equipamento')
  const [busy, setBusy] = useState(false) // um toque duplo não regista dois gastos
  // Descrições já usadas nesta categoria, para completar (o iPhone mostra-as por cima do teclado).
  const past = [...new Set(expenses.filter(x => x.category === cat && x.description).map(x => x.description!))].slice(0, 8)
  const fresh = useFresh(expenses.map(x => x.id), loaded)
  const byCat = new Map<string, number>()
  for (const x of expenses) byCat.set(x.category, (byCat.get(x.category) ?? 0) + x.amount)
  const cats = [...byCat].sort((a, b) => b[1] - a[1])
  const total = expenses.reduce((n, x) => n + x.amount, 0)
  // Registos agrupados por mês.
  const months: { label: string; sum: number; items: Expense[] }[] = []
  for (const x of expenses.toSorted((a, b) => +new Date(b.spent_at) - +new Date(a.spent_at))) { // a lista vem por id
    const l = new Date(x.spent_at).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    if (months.at(-1)?.label !== l) months.push({ label: l, sum: 0, items: [] })
    months.at(-1)!.items.push(x); months.at(-1)!.sum += x.amount
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const row = { category: String(f.get('category')), amount: num(f.get('amount')), description: String(f.get('description')).trim() || null }
    if (!(row.amount > 0)) return toast('Informe um valor maior que zero.', 'error')
    if (busy) return
    setBusy(true)
    const ok = await save(supabase.from('expenses').insert(row), 'Gasto registrado')
    setBusy(false)
    if (ok) { form.reset(); setCat('equipamento'); reload() }
  }
  const remove = (x: Expense) => removeWithUndo('expenses', x, 'Gasto excluído', reload)

  return (
    <div className="ex">
      <button className="back" onClick={back}><ChevronLeft size={22} aria-hidden /> Início</button>
      <header className="top"><h1>Gastos</h1></header>

      {loaded && expenses.length > 0 && (
        <div className="group st-month ex-total">
          <small>Gasto no total</small>
          <b className="ex-big">{eur(total)}</b>
          <div className="st-split" aria-hidden>{cats.map(([c, v], i) => <i key={c} className={`cat-${i % 4}`} style={{ flexGrow: v, '--i': i } as CSSProperties} />)}</div>
          <ul className="ex-cats">
            {cats.map(([c, v], i) => <li key={c}><i className={`cat-${i % 4}`} /><span>{label(c)}</span><b>{eur(v)}</b></li>)}
          </ul>
        </div>
      )}

      <form className="group form ex-form" onSubmit={submit}>
        <h2 className="form-title">Novo gasto</h2>
        <label className="ex-amount">
          <span className="sr-only">Valor em euros</span>
          <input name="amount" inputMode="decimal" placeholder="0,00" required autoComplete="off" />
          <span aria-hidden>€</span>
        </label>
        <fieldset className="st-channels">
          <legend>Categoria</legend>
          <div className="chips">{CATEGORIES.map(c => <label key={c} className="chip"><input type="radio" name="category" value={c} checked={c === cat} onChange={() => setCat(c)} /><Icon c={c} size={15} />{label(c)}</label>)}</div>
        </fieldset>
        <label className="field">Descrição<input name="description" placeholder={`Ex.: ${EXAMPLE[cat]}`} list="ex-past" autoComplete="off" /></label>
        <datalist id="ex-past">{past.map(d => <option key={d} value={d} />)}</datalist>
        <small className="hint">Fica no nome de quem registra e conta para o acerto 50/50. Para filamento, use “Comprei mais”.</small>
        <button className="primary" disabled={busy}>{busy ? 'Registrando…' : 'Registrar gasto'}</button>
      </form>

      {loaded && <Payback sales={sales} expenses={expenses} people={people} />}

      {!loaded ? <Skeleton /> : !expenses.length ? <Empty>Ainda sem gastos registrados.</Empty> : (
        <section className="group-wrap ex-log">
          <h2 className="group-title">Registros</h2>
          {months.map(m => (
            <div key={m.label} className="st-day">
              <h3 className="pp-day ex-month"><span>{m.label}</span><span>{eur(m.sum)}</span></h3>
              <div className="group">
                {m.items.map((x, i) => (
                  <div key={x.id} className={`cell pp-row ${fresh.has(x.id) ? 'fresh' : ''}`} style={{ '--i': Math.min(i, 12) } as CSSProperties}>
                    <span className="ex-icon"><Icon c={x.category} /></span>
                    <span className="cell-main"><strong>{x.description ?? label(x.category)}</strong><small>{label(x.category)} · {new Date(x.spent_at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}{who.get(x.paid_by) ? ` · ${who.get(x.paid_by)}` : ''}</small></span>
                    <span className="cell-value">{eur(x.amount)}</span>
                    <button className="icon-btn quiet" onClick={() => remove(x)} aria-label="Excluir gasto"><Trash2 size={18} /></button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
