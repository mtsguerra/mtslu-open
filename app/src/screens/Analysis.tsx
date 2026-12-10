import { useState, type CSSProperties } from 'react'
import { ChevronLeft, Download } from 'lucide-react'
import { printCost, rowPrice } from '../cost'
import { day, eur, grams, hm, useRows, type Expense, type Filament, type Print, type Product, type Profile, type Sale, type Settings } from '../db'
import { avgDaysToDone, byCategory, byWeekday, PHASES, phaseOf, pieceCost, profitSplit, gramsBySpool, net, paidBy, PERIODS, productMargins, salesBy, series, since, toCsv, totals, unitFor, UNITS, within, type Period, type Unit } from '../stats'
import Chart from '../Chart'
import Payback from '../Payback'
import { Group, Skeleton } from '../ui'
import { colorOf } from './Filaments'

const catLabel = (c: string) => (c === 'portes' ? 'Frete' : c === 'manutencao' ? 'Manutenção' : c[0].toUpperCase() + c.slice(1))

/** Barras horizontais: a lista com os valores em texto é o que lê o leitor de ecrã; as barras são só visuais. */
function Bars({ rows, signed, fmt = eur }: { rows: { label: string; value: number; alt?: number; color?: string }[]; signed?: boolean; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...rows.flatMap(r => [Math.abs(r.value), Math.abs(r.alt ?? 0)]))
  return (
    <ul className="bars">
      {rows.map((r, i) => (
        <li key={`${i}-${r.label}`} className="bar-row" style={{ '--i': Math.min(i, 10) } as CSSProperties}>
          <span className="bar-label">{r.label}</span>
          <span className="bar-track" aria-hidden>
            <span className={`bar-fill ${signed && r.value < 0 ? 'neg' : ''}`} style={{ width: `${(Math.abs(r.value) / max) * 100}%`, background: r.color, boxShadow: r.color && 'inset 0 0 0 1px var(--line)' }} />
            {r.alt !== undefined && <span className="bar-fill alt" style={{ width: `${(Math.abs(r.alt) / max) * 100}%` }} />}
          </span>
          <span className="bar-value">{fmt(r.value)}{r.alt !== undefined && <small> · gastos {eur(r.alt)}</small>}</span>
        </li>
      ))}
    </ul>
  )
}

const SLICES = ['var(--red)', 'var(--oxblood)', 'var(--raisin)', 'color-mix(in srgb, var(--raisin) 45%, var(--gainsboro))', 'var(--gainsboro)']

/** Donut com a parte de cada fatia no total; as 4 maiores e o resto em "Outros". A legenda tem os valores em texto. */
function Donut({ rows }: { rows: { label: string; value: number }[] }) {
  const top = rows.slice(0, 4)
  const rest = rows.slice(4).reduce((n, r) => n + r.value, 0)
  const parts = rest > 0 ? [...top, { label: 'Outros', value: rest }] : top
  const total = parts.reduce((n, r) => n + r.value, 0)
  const sum = total || 1
  const R = 40, C = 2 * Math.PI * R
  let at = 0
  return (
    <div className="donut">
      <svg viewBox="0 0 100 100" aria-hidden>
        {parts.map((r, i) => {
          const len = (r.value / sum) * C
          const el = <circle key={i} cx={50} cy={50} r={R} fill="none" stroke={SLICES[i]} strokeWidth={16} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-at} transform="rotate(-90 50 50)" />
          at += len
          return el
        })}
        <text x={50} y={47} textAnchor="middle" className="donut-sum">{eur(total).replace(/,00(?=\s?€)/, '')}</text>
        <text x={50} y={60} textAnchor="middle" className="donut-cap">no total</text>
      </svg>
      <ul className="legend-list">
        {parts.map((r, i) => (
          <li key={i}><span className="dot" style={{ background: SLICES[i] }} />{r.label}<span>{Math.round((r.value / sum) * 100)}% · {eur(r.value)}</span></li>
        ))}
      </ul>
    </div>
  )
}

const WEEKDAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']

/** Sete colunas (segunda a domingo); o melhor dia a vermelho. A lista em texto fica para o leitor de ecrã. */
function Week({ days }: { days: { qty: number; revenue: number }[] }) {
  const max = Math.max(0, ...days.map(d => d.revenue))
  const top = max || 1
  const best = max > 0 ? days.findIndex(d => d.revenue === max) : -1
  return (
    <div className="week">
      <ul className="sr-only">{days.map((d, i) => <li key={i}>{WEEKDAYS[i]}: {d.qty} vendas, {eur(d.revenue)}</li>)}</ul>
      <div className="week-cols" aria-hidden>
        {days.map((d, i) => (
          <span key={i} className={i === best && d.revenue > 0 ? 'best' : ''}>
            <small>{d.revenue ? eur(d.revenue).replace(/,00(?=\s?€)/, '') : ''}</small>
            <i style={{ '--h': d.revenue / top, '--i': i } as CSSProperties} />
            <b>{WEEKDAYS[i][0]}</b>
          </span>
        ))}
      </div>
      {best >= 0 && days[best].revenue > 0 && <p className="an-caption">Melhor dia: {WEEKDAYS[best].toLowerCase()} ({days[best].qty} {days[best].qty === 1 ? 'venda' : 'vendas'})</p>}
    </div>
  )
}

type Col<T> = { key: string; label: string; get: (r: T) => string | number; show?: (v: string | number) => string; sum?: boolean }

/** Folha de cálculo: toque no cabeçalho ordena, última linha soma, o botão exporta CSV. */
function Sheetlike<T>({ name, cols, rows }: { name: string; cols: Col<T>[]; rows: T[] }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const col = cols.find(c => c.key === sort?.key)
  const sorted = col && sort ? [...rows].sort((a, b) => {
    const x = col.get(a), y = col.get(b)
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt')) * sort.dir
  }) : rows
  const toggle = (key: string) => setSort(s => (s?.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }))
  const fmt = (c: Col<T>, v: string | number) => (c.show ? c.show(v) : String(v))
  function download() {
    const csv = toCsv([cols.map(c => c.label), ...sorted.map(r => cols.map(c => c.get(r)))])
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `mtslu-${name.toLowerCase()}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <>
      <div className="table-wrap" role="region" aria-label={`Tabela de ${name}`} tabIndex={0}>
        <table className="data">
          <caption className="sr-only">{name}: {rows.length} linhas. Toque em um cabeçalho para ordenar.</caption>
          <thead>
            <tr>
              {cols.map(c => (
                <th key={c.key} scope="col" aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                  <button onClick={() => toggle(c.key)}>{c.label}{sort?.key === c.key ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, i) => <tr key={i}>{cols.map(c => { const v = c.get(r); return <td key={c.key} className={typeof v === 'number' ? 'num' : ''}>{fmt(c, v)}</td> })}</tr>)}
          </tbody>
          {rows.length > 0 && cols.some(c => c.sum) && (
            <tfoot>
              <tr>{cols.map((c, i) => <td key={c.key} className="num">{c.sum ? fmt(c, rows.reduce((n, r) => n + Number(c.get(r)), 0)) : i === 0 ? 'Total' : ''}</td>)}</tr>
            </tfoot>
          )}
        </table>
      </div>
      <button className="pill quiet export" onClick={download} disabled={!rows.length}><Download size={16} aria-hidden /> Exportar CSV (Excel)</button>
    </>
  )
}

export default function Analysis({ back }: { back: () => void }) {
  const [sales, , loaded] = useRows<Sale>('sales')
  const [expenses] = useRows<Expense>('expenses')
  const [prints] = useRows<Print>('prints')
  const [products] = useRows<Product>('products')
  const [filaments] = useRows<Filament>('filaments')
  const [people] = useRows<Profile>('profiles')
  const [settings] = useRows<Settings>('settings')
  const [period, setPeriod] = useState<Period>('3m')
  const [view, setView] = useState<'vendas' | 'impressoes' | 'gastos'>('vendas')
  const [unitPick, setUnit] = useState<Unit | null>(null) // null = segue o período
  const [prod, setProd] = useState(0) // 0 = todos
  const s = settings[0]
  const from = since(period)
  const ps = sales.filter(x => within(x.sold_at, from))
  const pe = expenses.filter(x => within(x.spent_at, from))
  const pp = prints.filter(x => within(x.printed_at, from))
  const t = totals(ps, pe)
  const name = new Map(products.map(p => [p.id, p.name]))
  const who = new Map(people.map(p => [p.id, p.name]))
  const printEur = (p: Print) => (s ? printCost(p.grams, p.minutes, rowPrice(p.uses, p.filament_id, filaments), s).total : 0)
  const failed = pp.filter(p => !p.success)
  const dateNum = (iso: string) => new Date(iso).getTime()
  const margins = s ? productMargins(ps, products, filaments, s) : []
  const unit = unitPick ?? unitFor(period)
  const prodById = new Map(products.map(p => [p.id, p]))
  const split = profitSplit(ps, id => { const p = prodById.get(id); return p && s ? pieceCost(p, filaments, s) : null })
  const avgDays = avgDaysToDone(ps)
  const periodLabel = PERIODS.find(([id]) => id === period)?.[1] ?? ''
  const spool = new Map(filaments.map(f => [f.id, f.name]))
  const sel = prod ? products.find(p => p.id === prod) : undefined
  const selSales = ps.filter(x => x.product_id === prod)
  const selPrints = pp.filter(x => x.product_id === prod)
  const selQty = selSales.reduce((n, x) => n + x.quantity, 0)
  const selRevenue = selSales.reduce((n, x) => n + net(x), 0)
  const selMargin = margins.find(m => m.id === prod)
  const minutesBy = [...pp.reduce((m, x) => m.set(x.product_id ?? 0, (m.get(x.product_id ?? 0) ?? 0) + x.minutes), new Map<number, number>())].sort((a, b) => b[1] - a[1])
  const points = series(prod ? ps.filter(x => x.product_id === prod) : ps, prod ? [] : pe, from, unit)

  return (
    <>
      <button className="back" onClick={back}><ChevronLeft size={22} aria-hidden /> Início</button>
      <header className="top"><h1>Análise</h1></header>
      <div className="segmented" role="radiogroup" aria-label="Período">
        {PERIODS.map(([id, label]) => (
          <button key={id} type="button" role="radio" aria-checked={period === id} className={period === id ? 'on' : ''} onClick={() => { setPeriod(id); setUnit(null) }}>{label}</button>
        ))}
      </div>

      {loaded && (
        <nav className="an-jump" aria-label="Ir para"><div>
          {([['resumo', 'Resumo'], ['producao', 'Produção'], ['vendas', 'Vendas'], ['gastos', 'Gastos'], ['folha', 'Planilha']] as const).filter(([id]) => (id !== 'producao' || pp.length > 0) && (id !== 'gastos' || pe.length > 0)).map(([id, l]) => (
            <a key={id} href={`#an-${id}`} className="chip" onClick={e => { e.preventDefault(); document.getElementById(`an-${id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }) }}>{l}</a>
          ))}
        </div></nav>
      )}

      {!loaded ? <Skeleton rows={5} /> : (
        <>
          <div className="an-grid">
            <div className="an-col">
              <section className="an-result" id="an-resumo" aria-label="Resultado do período">
                <p className={`an-big ${t.profit < 0 ? 'bad' : ''}`}>{eur(t.profit)}</p>
                <p className="an-caption">Lucro em caixa · {periodLabel.toLowerCase()}</p>
                {pp.length > 0 && (
                  <p className={`an-caption ${failed.length ? 'bad' : ''}`}>
                    {failed.length
                      ? `${failed.length} de ${pp.length} impressões falharam · ${eur(failed.reduce((n, p) => n + printEur(p), 0))} perdidos`
                      : `${pp.length} impressões, nenhuma falhou`}
                  </p>
                )}
              </section>

              <dl className="stat-grid">
                <div><dt>Recebido</dt><dd>{eur(t.received)}</dd></div>
                <div><dt>Gastos</dt><dd>{eur(t.spent)}</dd></div>
                <div><dt>A receber</dt><dd>{eur(t.pending)}</dd></div>
                <div><dt>Cada sócio</dt><dd className={t.profit < 0 ? 'bad' : ''}>{eur(t.profit / 2)}</dd></div>
              </dl>

              {ps.length > 0 && (
                <Group title="Fases das vendas">
                  <dl className="stat-grid">
                    <div><dt>Lucro atual</dt><dd className={split.current < 0 ? 'bad' : ''}>{eur(split.current)}</dd></div>
                    <div><dt>Lucro estimado</dt><dd className={split.estimated < 0 ? 'bad' : ''}>{eur(split.estimated)}</dd></div>
                    <div><dt>Lucro por concluir</dt><dd>{eur(split.estimated - split.current)}</dd></div>
                    <div><dt>Tempo até concluir</dt><dd>{avgDays === null ? '—' : `${avgDays.toFixed(1).replace('.', ',')} dias`}</dd></div>
                  </dl>
                  {PHASES.map(([ph, label]) => {
                    const rows = ps.filter(x => phaseOf(x) === ph)
                    return (
                      <div key={ph} className="cell">
                        <span className="cell-main"><strong>{label}</strong><small>{rows.length} {rows.length === 1 ? 'venda' : 'vendas'}</small></span>
                        <span className="cell-value">{eur(rows.reduce((a, x) => a + net(x), 0))}</span>
                      </div>
                    )
                  })}
                </Group>
              )}

                <Payback sales={sales} expenses={expenses} people={people} />

              {pe.length > 0 && (
                <Group title="Quem pagou">
                  {paidBy(pe, people).map(p => (
                    <div key={p.id} className="cell">
                      <span className="cell-main">
                        <strong>{p.name}</strong>
                        <small>{p.cats.length ? p.cats.map(([c, v]) => `${catLabel(c)} ${eur(v)}`).join(' · ') : 'Nada neste período'}</small>
                      </span>
                      <span className="cell-value">{eur(p.total)}</span>
                    </div>
                  ))}
                </Group>
              )}

          {pp.length > 0 && (
            <Group title="Filamento gasto" id="an-producao">
              <Bars fmt={grams} rows={gramsBySpool(prod ? selPrints : pp).map(([f, g]) => ({ label: spool.get(f) ?? 'Rolo excluído', value: g, color: colorOf(spool.get(f) ?? '') }))} />
            </Group>
          )}

          {pp.length > 0 && !prod && (
            <Group title="Horas de impressora">
              <Bars fmt={hm} rows={minutesBy.map(([id, m]) => ({ label: id ? name.get(id) ?? 'Excluído' : 'Testes e falhas', value: m }))} />
            </Group>
          )}

            </div>

            <div className="an-col">

          <Group title="No tempo" id="an-vendas">
            <div className="chart-tools">
              <div className="segmented" role="radiogroup" aria-label="Agrupar por">
                {UNITS.map(([id, label]) => (
                  <button key={id} type="button" role="radio" aria-checked={unit === id} className={unit === id ? 'on' : ''} onClick={() => setUnit(id)}>{label}</button>
                ))}
              </div>
              <select className="chart-product" aria-label="Produto" value={prod} onChange={e => setProd(Number(e.target.value))}>
                <option value={0}>Todos os produtos</option>
                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <Chart points={points} unit={unit} onlySales={prod > 0} />
            {sel && (
              <dl className="stat-grid">
                <div><dt>Vendidas</dt><dd>{selQty}</dd></div>
                <div><dt>Receita</dt><dd>{eur(selRevenue)}</dd></div>
                <div><dt>Margem</dt><dd className={(selMargin?.margin ?? 0) < 0 ? 'bad' : ''}>{selMargin ? eur(selMargin.margin) : '—'}</dd></div>
                <div><dt>{selPrints.some(x => !x.success) ? `Impressas · ${selPrints.filter(x => !x.success).length} falhas` : 'Impressas'}</dt><dd>{selPrints.filter(x => x.success).reduce((n, x) => n + x.quantity, 0)}</dd></div>
              </dl>
            )}
          </Group>

          {ps.length > 0 && !prod && (
            <Group title="Peso na receita">
              <Donut rows={salesBy(ps, x => x.product_id).map(([id, v]) => ({ label: name.get(id) ?? 'Excluído', value: v.revenue }))} />
            </Group>
          )}

          {(prod ? selSales : ps).length > 0 && (
            <Group title="Dia da semana">
              <Week days={byWeekday(prod ? selSales : ps)} />
            </Group>
          )}

          {ps.length > 0 && (
            <Group title="Vendas por produto">
              <Bars rows={salesBy(ps, x => x.product_id).map(([id, v]) => ({ label: `${name.get(id) ?? 'Excluído'} (${v.qty})`, value: v.revenue }))} />
            </Group>
          )}

          {ps.length > 0 && (
            <Group title="Vendas por canal">
              <Bars rows={salesBy(ps, x => x.channel || 'Sem canal').map(([c, v]) => ({ label: `${c} (${v.qty})`, value: v.revenue }))} />
            </Group>
          )}

          {margins.length > 0 && (
            <Group title="Margem por produto">
              <Bars signed rows={margins.map(m => ({ label: `${m.name} (${m.sold})`, value: m.margin }))} />
            </Group>
          )}

          {pe.length > 0 && (
            <Group title="Gastos por categoria" id="an-gastos">
              <Bars rows={byCategory(pe).map(([c, v]) => ({ label: catLabel(c), value: v }))} />
            </Group>
          )}

            </div>
          </div>

          <h2 className="group-title" id="an-folha">Planilha</h2>
          <div className="segmented" role="radiogroup" aria-label="Tabela">
            {([['vendas', 'Vendas'], ['impressoes', 'Impressões'], ['gastos', 'Gastos']] as const).map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={view === id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>{label}</button>
            ))}
          </div>
          {view === 'vendas' && (
            <Sheetlike name="Vendas" rows={ps} cols={[
              { key: 'd', label: 'Data', get: x => dateNum(x.sold_at), show: v => day(new Date(Number(v)).toISOString()) },
              { key: 'p', label: 'Produto', get: x => name.get(x.product_id) ?? '' },
              { key: 'q', label: 'Qtd', get: x => x.quantity, sum: true },
              { key: 'u', label: 'Preço', get: x => x.unit_price, show: v => eur(Number(v)) },
              { key: 'f', label: 'Taxas', get: x => x.fees, show: v => eur(Number(v)), sum: true },
              { key: 't', label: 'Líquido', get: x => net(x), show: v => eur(Number(v)), sum: true },
              { key: 'o', label: 'Canal', get: x => x.channel ?? '' },
              { key: 'c', label: 'Cliente', get: x => x.customer ?? '' },
              { key: 'k', label: 'Pago', get: x => (x.paid ? 'sim' : 'não') },
            ]} />
          )}
          {view === 'impressoes' && (
            <Sheetlike name="Impressões" rows={pp} cols={[
              { key: 'd', label: 'Data', get: x => dateNum(x.printed_at), show: v => day(new Date(Number(v)).toISOString()) },
              { key: 'p', label: 'Produto', get: x => (x.product_id ? name.get(x.product_id) ?? '' : `${x.success ? 'Teste' : 'Falha'}${x.note ? ` · ${x.note}` : ''}`) },
              { key: 'q', label: 'Qtd', get: x => x.quantity, sum: true },
              { key: 'g', label: 'Gramas', get: x => x.grams, show: v => grams(Number(v)), sum: true },
              { key: 'm', label: 'Tempo', get: x => x.minutes, show: v => hm(Number(v)), sum: true },
              { key: 'e', label: s?.energy_estimated ? 'Custo*' : 'Custo', get: x => printEur(x), show: v => eur(Number(v)), sum: true },
              { key: 'r', label: 'Resultado', get: x => (x.success ? 'ok' : 'falhou') },
            ]} />
          )}
          {view === 'gastos' && (
            <Sheetlike name="Gastos" rows={pe} cols={[
              { key: 'd', label: 'Data', get: x => dateNum(x.spent_at), show: v => day(new Date(Number(v)).toISOString()) },
              { key: 'c', label: 'Categoria', get: x => catLabel(x.category) },
              { key: 'n', label: 'Descrição', get: x => x.description ?? '' },
              { key: 'v', label: 'Valor', get: x => x.amount, show: v => eur(Number(v)), sum: true },
              { key: 'w', label: 'Pagou', get: x => who.get(x.paid_by) ?? '' },
            ]} />
          )}
        </>
      )}
    </>
  )
}
