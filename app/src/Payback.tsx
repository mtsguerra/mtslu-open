import type { CSSProperties } from 'react'
import { eur } from './db'
import { payback, paybackBy } from './stats'
import { Group } from './ui'

type Props = { sales: Parameters<typeof payback>[0]; expenses: Parameters<typeof payback>[1]; people: Parameters<typeof paybackBy>[2] }

const pct = (r: number, i: number) => Math.min(1, Math.max(0, r / i))

function Bar({ title, invested, recovered }: { title: string; invested: number; recovered: number }) {
  return (
    <div className="cell spool">
      <div className="spool-head">
        <span className="cell-main"><strong>{title}</strong><small>{recovered >= invested ? 'Tudo recuperado' : `Faltam ${eur(invested - recovered)}`} · {eur(recovered)} de {eur(invested)}</small></span>
        <span className="cell-value">{Math.round(pct(recovered, invested) * 100)} %</span>
      </div>
      <div className="meter" role="meter" aria-label={`${title}: investimento recuperado`} aria-valuemin={0} aria-valuemax={invested} aria-valuenow={recovered}>
        <span style={{ transform: `scaleX(${pct(recovered, invested)})` }} />
      </div>
    </div>
  )
}

/** Quanto do investimento em equipamento já voltou com o lucro das vendas pagas: geral (anel) e por sócio (barras). */
export default function Payback({ sales, expenses, people }: Props) {
  const pay = payback(sales, expenses)
  const p = pay.invested > 0 ? pct(pay.recovered, pay.invested) : 0
  return (
    <Group title="Investimento a abater">
      {pay.invested > 0 ? (
        <>
          <div className="cell pb-hero">
            <div className="pb-ring" role="meter" aria-label="Investimento recuperado" aria-valuemin={0} aria-valuemax={pay.invested} aria-valuenow={pay.recovered} style={{ '--p': p } as CSSProperties}>
              <b>{Math.round(p * 100)}<small>%</small></b>
            </div>
            <span className="cell-main">
              <small>{pay.recovered >= pay.invested ? 'Tudo recuperado' : 'Faltam'}</small>
              <strong>{eur(Math.max(0, pay.invested - pay.recovered))}</strong>
              <small>{eur(pay.recovered)} de {eur(pay.invested)} com o lucro das vendas pagas</small>
            </span>
          </div>
          {paybackBy(sales, expenses, people).filter(x => x.invested > 0).map(x => <Bar key={x.id} title={x.name} invested={x.invested} recovered={x.recovered} />)}
        </>
      ) : <p className="empty">Lance a impressora em Gastos, categoria Equipamento, para ver quando se paga.</p>}
    </Group>
  )
}
