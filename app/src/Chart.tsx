import { useState } from 'react'
import { eur } from './db'
import type { Unit } from './stats'
import './chart.css'

type Point = { start: Date; revenue: number; spent: number; profit: number }

const W = 320, H = 150, TOP = 8, BOTTOM = 18

const label = (d: Date, unit: Unit, long = false) =>
  unit === 'month'
    ? d.toLocaleDateString('pt-BR', long ? { month: 'long', year: 'numeric' } : { month: 'short' }).replace('.', '')
    : (unit === 'week' && long ? 'semana de ' : '') + d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')

/** Colunas recebido/gastos e linha do lucro acumulado. Tocar numa coluna mostra os valores por baixo. */
export default function Chart({ points, unit, onlySales }: { points: Point[]; unit: Unit; onlySales?: boolean }) {
  const [pick, setPick] = useState<number | null>(null)
  if (!points.length) return <p className="empty">Sem registros neste período.</p>
  const i = Math.min(pick ?? points.length - 1, points.length - 1)
  const hi = Math.max(1, ...points.flatMap(p => [p.revenue, p.spent, p.profit]))
  const lo = Math.min(0, ...points.map(p => p.profit))
  const y = (v: number) => TOP + ((hi - v) / (hi - lo)) * (H - TOP - BOTTOM)
  const slot = W / points.length
  const bar = Math.max(1, slot * (onlySales ? 0.6 : 0.34))
  const every = Math.ceil(points.length / 6)
  const line = points.map((p, k) => `${k ? 'L' : 'M'}${(k + 0.5) * slot},${y(p.profit)}`).join('')
  const p = points[i], last = points[points.length - 1]
  const lineName = onlySales ? 'receita acumulada' : 'lucro acumulado'

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${lineName} no final: ${eur(last.profit)}. Toque em uma coluna para ver os valores.`}>
        <line className="zero" x1={0} x2={W} y1={y(0)} y2={y(0)} />
        <text className="tick" x={2} y={TOP + 8}>{eur(hi)}</text>
        {points.map((q, k) => {
          const x = k * slot + slot / 2
          return (
            <g key={k} className={k === i ? 'on' : ''} onClick={() => setPick(k)}>
              <rect className="hit" x={k * slot} y={0} width={slot} height={H} />
              <rect className="rev" x={onlySales ? x - bar / 2 : x - bar} y={y(q.revenue)} width={bar} height={y(0) - y(q.revenue)} rx={Math.min(2, bar / 2)} />
              {!onlySales && <rect className="exp" x={x} y={y(q.spent)} width={bar} height={y(0) - y(q.spent)} rx={Math.min(2, bar / 2)} />}
              {k % every === 0 && <text className="tick" x={x} y={H - 4} textAnchor="middle">{label(q.start, unit)}</text>}
            </g>
          )
        })}
        <path className="profit" d={line} pathLength={1} key={line} />
        <circle className="profit-dot" cx={(i + 0.5) * slot} cy={y(p.profit)} r={3} />
      </svg>
      <p className="chart-read" aria-live="polite">
        <strong>{label(p.start, unit, true)}</strong> · recebido {eur(p.revenue)}{!onlySales && <> · gastos {eur(p.spent)}</>} · {lineName} {eur(p.profit)}
      </p>
      <p className="legend"><span className="nw"><span className="key" /> recebido</span> {!onlySales && <span className="nw"><span className="key alt" /> gastos (sem equipamento)</span>} <span className="nw"><span className="key line" /> {lineName}</span></p>
    </div>
  )
}
