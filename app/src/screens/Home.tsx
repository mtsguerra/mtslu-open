import { CircleAlert, Clock, Coins, Euro, Package, PackageCheck, Spool as SpoolIcon, Wallet } from 'lucide-react'
import { Spool, colorOf, tint } from './Filaments'
import { printCost, rowPrice } from '../cost'
import { day, eur, grams, monthName, thisMonth, useRows, type Filament, type Print, type Product, type Sale, type Expense, type Profile, type Settings } from '../db'
import { pieceStock, settle, shipSoon } from '../stats'
import type { CSSProperties } from 'react'
import { Skeleton } from '../ui'
import Calendar from './Calendar'
import ShipWarnings from '../ShipWarnings'

export default function Home({ go }: { go: (tab: string) => void }) {
  const [prints, , loaded] = useRows<Print>('prints')
  const [sales] = useRows<Sale>('sales')
  const [filaments] = useRows<Filament>('filaments')
  const [products] = useRows<Product>('products')
  const [settings] = useRows<Settings>('settings')
  const [expenses] = useRows<Expense>('expenses')
  const [people] = useRows<Profile>('profiles')
  const s = settings[0]
  const cost = (p: Print) => (s ? printCost(p.grams, p.minutes, rowPrice(p.uses, p.filament_id, filaments), s).total : 0)
  const name = new Map(products.map(p => [p.id, p.name]))

  const mp = prints.filter(p => thisMonth(p.printed_at))
  const failed = mp.filter(p => !p.success)
  const pieces = mp.filter(p => p.success).reduce((n, p) => n + p.quantity, 0)
  const ms = sales.filter(x => thisMonth(x.sold_at))
  const unpaid = sales.filter(x => !x.paid)
  const urgent = shipSoon(sales).length
  const lowAt = s?.low_stock_g ?? 200
  const low = filaments.filter(f => f.stock_g < lowAt)
  // peças boas por dia do mês, para as barrinhas do mosaico
  const today = new Date().getDate()
  const perDay = Array.from({ length: today }, (_, d) => mp.filter(p => p.success && new Date(p.printed_at).getDate() === d + 1).reduce((n, p) => n + p.quantity, 0))
  const top = Math.max(1, ...perDay)
  const tile = (i: number) => ({ '--i': i }) as CSSProperties
  const ready = [...pieceStock(prints, sales, products).values()].reduce((n, q) => n + Math.max(q, 0), 0)

  return (
    <>
      <header className="top">
        <h1>{monthName()}</h1>
      </header>

      {(urgent > 0 || low.length > 0 || unpaid.length > 0) && (
        <section className="group-wrap">
          <h2 className="group-title">Atenção <span className="count">{urgent + low.length + unpaid.length}</span></h2>
          <ShipWarnings sales={sales} products={products} people={people} onSell={() => go('vendas')} />
          <div className="alerts">
            {low.map((f, i) => (
              <button key={f.id} className="alert spool-alert" style={{ ...tint(f.name), ...tile(i) }} onClick={() => go('filamentos')}>
                <Spool color={colorOf(f.name)} frac={Math.min(1, Math.max(0, f.stock_g) / lowAt)} />
                <b>{grams(f.stock_g)}</b>
                <span>{f.name}</span>
                <small>Acabando</small>
              </button>
            ))}
            {unpaid.map((x, i) => (
              <button key={x.id} className="alert money-alert" style={tile(low.length + i)} onClick={() => go('vendas')}>
                <Wallet size={18} aria-hidden />
                <b>{eur(x.quantity * x.unit_price)}</b>
                <span>{x.quantity}× {name.get(x.product_id)}</span>
                <small>A receber{x.customer ? ` · ${x.customer}` : ''} · {day(x.sold_at)}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      <Calendar onOpen={() => go('calendario')} />

      {/* dinheiro antes da produção: é o que se decide no dia */}
      <section className="group-wrap">
        <h2 className="group-title">Vendas</h2>
        <div className="mosaic">
          <div className="wide hero" style={tile(0)}>
            <Euro size={18} className="tile-icon" aria-hidden />
            <b>{eur(ms.reduce((n, x) => n + x.quantity * x.unit_price - x.fees, 0))}</b><small>Receita este mês, já sem taxas</small>
          </div>
          <div style={tile(1)}><PackageCheck size={18} className="tile-icon" aria-hidden /><b>{ms.reduce((n, x) => n + x.quantity, 0)}</b><small>Peças vendidas</small></div>
          {s?.mode === 'stock'
            ? <div style={tile(2)}><Package size={18} className="tile-icon" aria-hidden /><b>{ready}</b><small>Prontas em estoque</small></div>
            : <div style={tile(2)}><CircleAlert size={18} className="tile-icon" aria-hidden /><b>{unpaid.length}</b><small>A receber</small></div>}
        </div>
      </section>

      {!loaded ? <Skeleton rows={6} /> : (
        <section className="group-wrap">
          <h2 className="group-title">Produção</h2>
          <div className="mosaic">
            <div className="wide" style={tile(0)}>
              <Package size={18} className="tile-icon" aria-hidden />
              <span className="days" aria-hidden>
                {perDay.map((n, d) => <i key={d} className={n ? '' : 'zero'} style={{ height: `${Math.max(8, (n / top) * 100)}%` }} />)}
              </span>
              <b>{pieces}</b><small>Peças feitas este mês</small>
            </div>
            <div className={failed.length ? 'bad' : ''} style={tile(1)}>
              <span className="ring" style={{ '--p': mp.length ? failed.length / mp.length : 0 } as CSSProperties} aria-hidden />
              <b>{mp.length ? `${Math.round((failed.length / mp.length) * 100)}%` : '0'}</b>
              <small>Falhas{failed.length ? ` · ${failed.length} de ${mp.length} · ${eur(failed.reduce((n, p) => n + cost(p), 0))} perdidos` : ''}</small>
            </div>
            <div style={tile(2)}><SpoolIcon size={18} className="tile-icon" aria-hidden /><b>{grams(mp.reduce((n, p) => n + p.grams, 0))}</b><small>Filamento usado</small></div>
            <div style={tile(3)}><Clock size={18} className="tile-icon" aria-hidden /><b>{Math.round(mp.reduce((n, p) => n + p.minutes, 0) / 60)} h</b><small>Horas de máquina</small></div>
            <div style={tile(4)}><Coins size={18} className="tile-icon" aria-hidden /><b>{eur(mp.reduce((n, p) => n + cost(p), 0))}</b><small>{s?.energy_estimated ? 'Custo de produção*' : 'Custo de produção'}</small></div>
          </div>
        </section>
      )}

      {s?.energy_estimated && <p className="footnote">* Preço da luz estimado. Confirme em Configurações.</p>}

      <section className="group-wrap">
        <h2 className="group-title">Acerto 50/50</h2>
        <Settle rows={settle(sales, expenses, people)} />
      </section>
    </>
  )
}

type Row = ReturnType<typeof settle>[number]
const initials = (n: string) => n.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()

/** Os sócios lado a lado; com dois, uma seta diz quem deve a quem. */
export function Settle({ rows }: { rows: Row[] }) {
  const from = rows.find(r => r.balance > 0.005)
  const to = rows.find(r => r.balance < -0.005)
  const pair = rows.length === 2 && from && to ? [from, to] : rows
  const person = (r: Row) => (
    <div key={r.id} className="settle-person">
      <span className="avatar" aria-hidden>{initials(r.name)}</span>
      <strong>{r.name}</strong>
      <small>Recebeu {eur(r.received)}</small>
      <small>Pagou {eur(r.paid)}</small>
    </div>
  )
  return (
    <div className="settle">
      {pair.length === 2 ? (
        <div className="settle-row">
          {person(pair[0])}
          <span className={`settle-arrow ${from && to ? '' : 'even'}`}>
            <b>{from && to ? eur(from.balance) : '='}</b>
            {from && to && <span className="settle-line" aria-hidden />}
          </span>
          {person(pair[1])}
        </div>
      ) : <div className="settle-row many">{rows.map(person)}</div>}
      <p className="settle-note">{from && to ? `${from.name} passa ${eur(from.balance)} para ${to.name}.` : 'Contas certas: ninguém deve nada.'}</p>
    </div>
  )
}
