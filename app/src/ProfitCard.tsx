import { eur, useRows, type Expense, type Filament, type Product, type Sale, type Settings } from './db'
import { pieceCost, profitSplit, since, totals, within, type Period } from './stats'
import { Group } from './ui'

/** Resumo do lucro, igual em Gastos e em Análise. Recebe todas as vendas e gastos: o período filtra tudo
 *  menos o "Falta para ficar a zero", que é sempre desde o início. */
export default function ProfitCard({ sales, expenses, period = 'all' }: { sales: Sale[]; expenses: Expense[]; period?: Period }) {
  const [products] = useRows<Product>('products')
  const [filaments] = useRows<Filament>('filaments')
  const [settings] = useRows<Settings>('settings')
  const from = since(period)
  const ps = sales.filter(x => within(x.sold_at, from))
  const t = totals(ps, expenses.filter(x => within(x.spent_at, from)))
  const { current, estimated } = profitSplit(ps, id => { const p = products.find(x => x.id === id); return p && settings[0] ? pieceCost(p, filaments, settings[0]) : null })
  const row = (label: string, v: number, cls = '') => (
    <div className={`cell ${cls}`}><span className="cell-label">{label}</span><span className={`cell-value ${v < 0 ? 'bad' : ''}`}>{eur(v)}</span></div>
  )
  return (
    <Group title="Lucro">
      {row('Atual', current, 'pl-main')}
      {row('Estimado', estimated)}
      {row('Por concluir', estimated - current)}
      {row('Recebido', t.received, 'pl-cut')}
      {row('A receber', t.pending)}
      {row('Gastos', t.spent)}
      {row('Falta para ficar a zero', Math.max(0, -totals(sales, expenses).profit))}
    </Group>
  )
}
