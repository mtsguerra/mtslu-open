import type { CSSProperties } from 'react'
import { eur, type Expense, type Sale } from '../db'
import { byCategory, monthlySpend, spendPerPiece } from '../stats'
import { Group } from '../ui'

const color = (c: string) => `var(--cat-${c}, var(--cat-outro))`
const short = (v: number) => eur(Math.round(v)).replace(/,00(?=\s?€)/, '')
const month = (d: Date, long = false) => d.toLocaleDateString('pt-BR', { month: long ? 'long' : 'short' }).replace('.', '')

/** Rosca por categoria com o total no meio; a legenda tem os valores em texto. */
export function Categories({ expenses, label }: { expenses: Expense[]; label: (c: string) => string }) {
  const rows = byCategory(expenses)
  const total = rows.reduce((n, [, v]) => n + v, 0)
  const R = 40, C = 2 * Math.PI * R, gap = rows.length > 1 ? 1.2 : 0
  let at = 0
  return (
    <Group title="Por categoria">
      <div className="ex-donut">
        <svg viewBox="0 0 100 100" role="img" aria-label={`Total gasto: ${eur(total)}`}>
          {rows.map(([c, v]) => {
            const len = (v / total) * C
            const el = <circle key={c} cx={50} cy={50} r={R} fill="none" stroke={color(c)} strokeWidth={15} strokeDasharray={`${Math.max(len - gap, 0.6)} ${C}`} strokeDashoffset={-at} transform="rotate(-90 50 50)"><title>{label(c)}: {eur(v)}</title></circle>
            at += len
            return el
          })}
          <text x={50} y={50} textAnchor="middle" className="ex-sum">{eur(total).replace(/,00(?=\s?€)/, '')}</text>
          <text x={50} y={61} textAnchor="middle" className="ex-cap">no total</text>
        </svg>
        <ul className="ex-cats">
          {rows.map(([c, v]) => <li key={c}><i style={{ background: color(c) }} /><span>{label(c)}</span><b>{eur(v)}</b><small>{Math.round((v / total) * 100)}%</small></li>)}
        </ul>
      </div>
    </Group>
  )
}

/** Barras dos últimos 6 meses e a diferença para o mês anterior. */
export function Months({ expenses }: { expenses: Expense[] }) {
  const months = monthlySpend(expenses)
  const [prev, now] = months.slice(-2)
  const diff = now.total - prev.total
  const top = Math.max(1, ...months.map(m => m.total))
  return (
    <Group title="Gastos por mês">
      <p className="ex-compare">
        <b>{eur(now.total)}</b> em {month(now.start, true)}
        <small>{Math.abs(diff) < 0.005 ? `igual a ${month(prev.start, true)}` : `${eur(Math.abs(diff))} a ${diff > 0 ? 'mais' : 'menos'} que em ${month(prev.start, true)}`}</small>
      </p>
      <div className="fp-chart">
        <svg viewBox="0 0 320 132" role="img" aria-label={months.map(m => `${month(m.start, true)}: ${eur(m.total)}`).join(', ')}>
          {months.map((m, i) => {
            const h = (m.total / top) * 82, x = i * (320 / 6) + 10
            return (
              <g key={i}>
                {m.total > 0 && <>
                  <rect className={i === 5 ? 'now' : ''} x={x} y={104 - Math.max(h, 2)} width={33} height={Math.max(h, 2)} rx={4}><title>{eur(m.total)}</title></rect>
                  <text className="fp-val" x={x + 16.5} y={98 - Math.max(h, 2)} textAnchor="middle">{short(m.total)}</text>
                </>}
                <text className="fp-wk" x={x + 16.5} y={124} textAnchor="middle">{month(m.start)}</text>
              </g>
            )
          })}
          <line className="fp-base" x1="0" x2="320" y1="104.5" y2="104.5" />
        </svg>
      </div>
    </Group>
  )
}

/** Quanto se gasta por cada peça vendida (sem a impressora) e a maior despesa deste mês. */
export function CostPerSale({ expenses, sales, label }: { expenses: Expense[]; sales: Sale[]; label: (c: string) => string }) {
  const per = spendPerPiece(expenses, sales)
  const big = monthlySpend(expenses).at(-1)!.biggest
  return (
    <Group title="Custo por venda">
      <div className="cell">
        <span className="cell-main"><strong>Por peça vendida</strong><small>{per === null ? 'Aparece com a primeira venda.' : 'Gastos sem equipamento ÷ peças vendidas'}</small></span>
        {per !== null && <span className="cell-value ex-per">{eur(per)}</span>}
      </div>
      <div className="cell">
        {big && <i className="ex-dot" style={{ background: color(big.category) } as CSSProperties} aria-hidden />}
        <span className="cell-main"><strong>Maior despesa do mês</strong><small>{big ? big.description ?? label(big.category) : 'Nada gasto este mês.'}</small></span>
        {big && <span className="cell-value">{eur(big.amount)}</span>}
      </div>
    </Group>
  )
}
