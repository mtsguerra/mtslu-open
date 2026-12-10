import { grams, useRows, type Filament, type Print, type Product, type Sale } from '../db'
import { filamentNeeded, filamentUse, phaseOf, pieceStock } from '../stats'
import { colorOf, Spool } from './Filaments'
import type { CSSProperties } from 'react'
import Prices from './Prices'

const weeksText = (w: number) => w < 1 ? 'dura menos de 1 semana' : w > 52 ? 'dura mais de um ano' : `dura ~${Math.round(w)} ${Math.round(w) === 1 ? 'semana' : 'semanas'}`

/** Análise do filamento: o que as encomendas por imprimir precisam vs. o que há, quanto dura cada rolo e o consumo semanal. */
export default function FilamentPlan({ filaments, prints }: { filaments: Filament[]; prints: Print[] }) {
  const [products] = useRows<Product>('products')
  const [sales] = useRows<Sale>('sales')
  const { need, unknown } = filamentNeeded(products, pieceStock(prints, sales, products))
  const { rate, weeks } = filamentUse(prints)
  const orders = sales.filter(x => phaseOf(x) === 'imprimir').length
  const name = new Map(products.map(p => [p.id, p.name]))
  const rows = [...need].map(([f, g]) => {
    const sp = filaments.find(x => x.id === f), have = Math.max(0, sp?.stock_g ?? 0)
    return { f, sp, g, have, short: Math.max(0, g - have) }
  }).sort((a, b) => b.short - a.short || b.g - a.g) // com falta primeiro
  const total = rows.reduce((a, r) => a + r.g, 0), missing = rows.filter(r => r.short > 0)
  const top = Math.max(...weeks.map(w => w.grams), 0)

  return (
    <>
      <section className="group-wrap">
        <h2 className="group-title">Precisamos vs. temos</h2>
        <p className={`group fp-sum ${missing.length ? 'bad' : ''}`}>
          {rows.length === 0 ? 'Nada por imprimir.' : <>
            <b>{grams(total)}</b> para {orders} {orders === 1 ? 'encomenda' : 'encomendas'} · {missing.length
              ? <strong>faltam {grams(missing.reduce((a, r) => a + r.short, 0))} em {missing.length} {missing.length === 1 ? 'cor' : 'cores'}</strong>
              : 'nada em falta'}
          </>}
        </p>
        {rows.length > 0 && <div className="fp-grid">
          {rows.map(({ f, sp, g, have, short }) => {
            const r = rate.get(f), scale = Math.max(have, g) || 1, color = sp ? colorOf(sp.name) : 'var(--line)'
            // folgado = cor do rolo; a partir de 70% do estoque = vermelho; falta = bordô às riscas
            const level = short ? 'short' : g >= 0.7 * have ? 'tight' : 'ok'
            return (
              <article key={f} className={`fp-card ${level}`} style={{ '--c': color } as CSSProperties}>
                <div className="fp-head">
                  <Spool color={color} frac={have / scale} />{/* bobina cheia = o que temos, face ao maior de temos/precisa */}
                  <span className="cell-main"><strong>{sp?.name ?? 'Rolo excluído'}</strong><small>temos {grams(have)} · precisa {grams(g)}</small></span>
                  <b className="fp-pct">{have ? `${Math.round((g / have) * 100)}%` : '—'}</b>
                </div>
                <div className="fp-bar" role="img" aria-label={`Precisa ${grams(g)} de ${grams(have)}${short ? `, faltam ${grams(short)}` : ''}`}>
                  <span className="fp-need" style={{ width: `${(Math.min(g, have) / scale) * 100}%` }} />
                  {short > 0 && <span className="fp-short" style={{ width: `${(short / scale) * 100}%` }} />}
                </div>
                <div className="fp-foot">
                  <span className="fp-left">{short ? `faltam ${grams(short)}` : `sobram ${grams(have - g)}`}</span>
                  <span>{short ? 'comprar antes de imprimir' : r ? weeksText((have - g) / r) : 'a previsão aparece com 2 semanas de impressões'}</span>
                </div>
              </article>
            )
          })}
        </div>}
        {unknown.length > 0 && <p className="fp-unknown">Sem gramas ou filamento: {unknown.map(id => name.get(id)).join(', ')}. Complete em Produtos para entrar na conta.</p>}
      </section>

      <Prices filaments={filaments} />

      <section className="group-wrap">
        <h2 className="group-title">Consumo por semana</h2>
        <div className="group fp-chart">
          {top === 0 ? <p className="fp-empty">Sem impressões nas últimas 8 semanas.</p> : (
            <svg viewBox="0 0 320 132" role="img" aria-label={`Consumo nas últimas 8 semanas: ${weeks.map(w => grams(w.grams)).join(', ')}`}>
              {weeks.map((w, i) => {
                const h = (w.grams / top) * 82, x = i * 40 + 6, now = i === weeks.length - 1
                return (
                  <g key={i}>
                    {w.grams > 0 && <rect className={now ? 'now' : ''} x={x} y={104 - h} width={28} height={Math.max(h, 2)} rx={6} />}
                    {w.grams === top && <text className="fp-val" x={x + 14} y={98 - h} textAnchor="middle">{grams(w.grams)}</text>}
                    <text className="fp-wk" x={x + 14} y={124} textAnchor="middle">{w.start.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</text>
                  </g>
                )
              })}
              <line className="fp-base" x1="0" x2="320" y1="104.5" y2="104.5" />
            </svg>
          )}
        </div>
      </section>
    </>
  )
}
