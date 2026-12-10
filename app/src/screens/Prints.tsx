import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { CircleCheck, CircleX, FlaskConical, Minus, Plus, Trash2 } from 'lucide-react'
import { parseUses, printCost, rowPrice, scale } from '../cost'
import ColorRows, { emptyRows, type ColorRow } from '../ColorRows'
import { day, eur, grams, hm, num, removeWithUndo, save, useRows, type Filament, type Print, type Product, type Settings } from '../db'
import { toast } from '../toast'
import { supabase } from '../supabase'
import { Empty, Sheet, Skeleton, Stepper, useFresh } from '../ui'
import { colorOf, tint } from './Filaments'
import { initials } from './Products'

const dayKey = (d: Date) => d.toDateString()
const dayLabel = (iso: string) => {
  const k = dayKey(new Date(iso))
  return k === dayKey(new Date()) ? 'Hoje' : k === dayKey(new Date(new Date().setDate(new Date().getDate() - 1))) ? 'Ontem' : new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
}

export default function Prints() {
  const [prints, reload, loaded] = useRows<Print>('prints')
  const [products] = useRows<Product>('products')
  const [filaments, reloadFil] = useRows<Filament>('filaments')
  const [settings] = useRows<Settings>('settings')
  const [productId, setProductId] = useState('')
  const [qty, setQty] = useState('1')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false) // janela do registo, aberta ao tocar num produto ou no teste
  const [multi, setMulti] = useState(false)
  const [rows, setRows] = useState<ColorRow[]>(emptyRows)
  const [gIn, setGIn] = useState('') // gramas escritas (em branco usa as do produto)
  const [limit, setLimit] = useState(8) // o histórico mostra as últimas 8; "Mostrar mais" abre mais
  const formRef = useRef<HTMLFormElement>(null)
  const [, redraw] = useState(0) // o resumo lê os campos do formulário a cada alteração
  const product = products.find(p => p.id === Number(productId))
  // o seletor de filamento é recriado ao mudar de produto: o resumo só o lê depois disso
  useEffect(() => redraw(x => x + 1), [productId])
  const test = !product // teste: só gasta filamento, não conta peças nem tempo
  // Escolher produto ou quantidade preenche as cores; depois podem ser corrigidas à mão.
  const fill = (id: string, q: string) => {
    const p = products.find(x => x.id === Number(id))
    const times = Math.max(1, Math.round(num(q)) || 1)
    setMulti(!!p?.uses?.length)
    setRows(p?.uses?.length ? scale(p.uses, times).map(u => ({ f: String(u.f), g: String(u.g) })) : emptyRows())
  }
  const pick = (id: string) => { setProductId(id); setQty('1'); setGIn(''); setFailed(false); fill(id, '1'); setOpen(true) }
  const [only, setOnly] = useState('') // dia escolhido nas barras: o histórico mostra só esse
  const step = (d: number) => { const q = String(Math.max(1, (Math.round(num(qty)) || 1) + d)); setQty(q); fill(productId, q) }
  const n = Math.max(1, Math.round(num(qty)) || 1)
  const s = settings[0]
  const fil = new Map(filaments.map(f => [f.id, f]))
  const prodById = new Map(products.map(p => [p.id, p]))
  const recent = prints.slice(0, 50)
  const fresh = useFresh(recent.map(p => p.id), loaded)

  // Produtos ativos, os impressos há menos tempo primeiro (o próximo a imprimir costuma ser um destes).
  const lastPrint = new Map<number, number>()
  for (const p of prints) if (p.product_id && !lastPrint.has(p.product_id)) lastPrint.set(p.product_id, +new Date(p.printed_at))
  const choices = products.filter(p => p.active).sort((a, b) => (lastPrint.get(b.id) ?? 0) - (lastPrint.get(a.id) ?? 0) || a.name.localeCompare(b.name))

  // Resumo ao vivo do que se vai registar (mesmas regras do submit).
  const fd = formRef.current ? new FormData(formRef.current) : null
  const colors = multi ? parseUses(rows) : null
  // com várias cores, o resumo só conta as cores (sem elas mostra —, não as gramas do produto)
  const filId = multi ? colors?.main ?? 0 : Number(fd?.get('filament')) || product?.default_filament_id || 0
  const g = multi ? colors?.grams ?? NaN : (fd?.get('grams') ? num(fd.get('grams')) : (product?.grams || NaN) * n)
  const min = test ? 0 : fd?.get('minutes') ? Math.round(num(fd.get('minutes'))) : (product?.print_minutes || NaN) * n
  const cost = s && g > 0 && filId && (test || min >= 0) ? printCost(g, min || 0, rowPrice(colors?.uses, filId, filaments), s).total : NaN

  // Últimos 7 dias: minutos de impressão por dia e peças boas.
  const week = Array.from({ length: 7 }, (_, i) => { const n = new Date(), d = new Date(n.getFullYear(), n.getMonth(), n.getDate() - (6 - i)); return { k: dayKey(d), l: d.toLocaleDateString('pt-BR', { weekday: 'narrow' }), name: d.toLocaleDateString('pt-BR', { weekday: 'long' }), min: 0, ok: 0, bad: 0 } })
  for (const p of prints) {
    const w = week.find(x => x.k === dayKey(new Date(p.printed_at)))
    if (!w) continue
    w.min += p.minutes
    if (p.product_id) { if (p.success) w.ok += p.quantity; else w.bad++ }
  }
  const topMin = Math.max(1, ...week.map(w => w.min))
  // Últimos 30 dias: taxa de sucesso, peças, horas, filamento (por cor), custo, falhas e os mais impressos.
  const since30 = new Date(new Date().setDate(new Date().getDate() - 30))
  const last30 = prints.filter(p => new Date(p.printed_at) >= since30)
  const costOf = (p: Print) => (s ? printCost(p.grams, p.minutes, rowPrice(p.uses, p.filament_id, filaments), s).total : 0)
  const runs = last30.filter(p => p.product_id) // os testes não contam para a taxa de sucesso
  const gramsBy = new Map<number, number>(), topBy = new Map<number, number>()
  for (const p of last30) {
    for (const u of p.uses?.length ? p.uses : [{ f: p.filament_id, g: p.grams }]) gramsBy.set(u.f, (gramsBy.get(u.f) ?? 0) + u.g)
    if (p.product_id && p.success) topBy.set(p.product_id, (topBy.get(p.product_id) ?? 0) + p.quantity)
  }
  const failedRuns = last30.filter(p => !p.success)
  const month = {
    prints: last30.length,
    rate: runs.length ? runs.filter(p => p.success).length / runs.length : 1,
    ok: [...topBy.values()].reduce((a, q) => a + q, 0),
    min: last30.reduce((a, p) => a + p.minutes, 0),
    g: last30.reduce((a, p) => a + p.grams, 0),
    cost: last30.reduce((a, p) => a + costOf(p), 0),
    fails: failedRuns.length,
    lost: failedRuns.reduce((a, p) => a + costOf(p), 0),
    byColor: [...gramsBy].sort((a, b) => b[1] - a[1]),
    top: [...topBy].sort((a, b) => b[1] - a[1]).slice(0, 3),
  }
  // Peças boas de cada produto, desde sempre (aparece no cartão de escolha).
  const madeBy = new Map<number, number>()
  for (const p of prints) if (p.product_id && p.success) madeBy.set(p.product_id, (madeBy.get(p.product_id) ?? 0) + p.quantity)
  const wk = { ok: week.reduce((a, w) => a + w.ok, 0), bad: week.reduce((a, w) => a + w.bad, 0), min: week.reduce((a, w) => a + w.min, 0) }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const colors = multi ? parseUses(rows) : null
    if (multi && !colors) return toast('Em cada cor, escolha o filamento e os gramas.', 'error')
    const row = {
      product_id: product?.id ?? null,
      filament_id: colors?.main ?? Number(f.get('filament')),
      uses: colors?.uses ?? [],
      quantity: test ? 1 : n,
      grams: colors?.grams ?? (f.get('grams') ? num(f.get('grams')) : (product?.grams || NaN) * n),
      minutes: test ? 0 : f.get('minutes') ? Math.round(num(f.get('minutes'))) : (product?.print_minutes || NaN) * n,
      success: test || !failed,
    }
    if (!row.filament_id) return toast('Escolha o filamento.', 'error')
    if (!(row.grams > 0) && test) return toast('Informe os gramas gastos no teste.', 'error')
    if (!(row.grams >= 0) || !(row.minutes >= 0)) return toast('Informe os gramas e os minutos (o produto ainda não os tem).', 'error')
    setBusy(true)
    const ok = await save(supabase.from('prints').insert(row), test ? 'Teste registrado' : failed ? 'Falha registrada' : `${n} ${n === 1 ? 'peça registrada' : 'peças registradas'}`)
    setBusy(false)
    if (ok) {
      setOpen(false); setLimit(8); reload(); reloadFil()
    }
  }

  const remove = (p: Print) => removeWithUndo('prints', p, 'Impressão excluída, filamento restaurado', () => { reload(); reloadFil() })

  // Histórico agrupado por dia.
  const days: { label: string; items: Print[] }[] = []
  const byDate = (a: Print, b: Print) => +new Date(b.printed_at) - +new Date(a.printed_at) // a lista vem por id
  const listed = (only ? prints.filter(p => dayKey(new Date(p.printed_at)) === only) : recent).toSorted(byDate)
  const more = only ? 0 : listed.length - limit
  for (const p of only ? listed : listed.slice(0, limit)) {
    const label = dayLabel(p.printed_at)
    if (days.at(-1)?.label !== label) days.push({ label, items: [] })
    days.at(-1)!.items.push(p)
  }
  let order = 0

  return (
    <div className="pp">
      <header className="top"><h1>Imprimir</h1></header>

      {loaded && (
        <section className="group-wrap">
          <h2 className="group-title">O que vai imprimir?</h2>
          <div className="pp-grid">
            <button type="button" className="pp-choice test" onClick={() => pick('')}>
              <span className="pp-cover"><FlaskConical size={26} aria-hidden /></span>
              <span className="pp-name">Teste</span>
              <small>só filamento</small>
            </button>
            {choices.map((p, i) => {
              const f = p.default_filament_id ? fil.get(p.default_filament_id) : undefined
              const made = madeBy.get(p.id) ?? 0
              return (
                <button key={p.id} type="button" className="pp-choice" style={{ '--i': i + 1 } as CSSProperties} onClick={() => pick(String(p.id))}>
                  <span className="pp-cover" style={p.photo ? undefined : f ? tint(f.name) : undefined}>{p.photo ? <img src={p.photo} alt="" loading="lazy" /> : <b aria-hidden>{initials(p.name)}</b>}</span>
                  <span className="pp-name">{p.name}</span>
                  <small>{made ? `${made} ${made === 1 ? 'impressa' : 'impressas'}` : 'nunca impresso'}</small>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {open && (
      <Sheet title={product?.name ?? 'Teste'} onClose={() => setOpen(false)}>
      <form ref={formRef} className="form pp-form" onSubmit={submit} onChange={() => redraw(x => x + 1)}>
        <div className="pp-what">
          <small>{test ? 'Calibrações, provas de cor ou peças para vocês: só desconta os gramas do filamento.' : 'Em branco usa os valores do produto. Em caso de falha, coloque os gramas que gastou de fato.'}</small>
        </div>

        {!test && (
          <div className="pp-qty">
            <span>Peças</span>
            <div className="stepper">
              <button type="button" className="icon-btn" onClick={() => step(-1)} disabled={n <= 1} aria-label="Menos uma"><Minus size={18} /></button>
              <input value={qty} onChange={e => { setQty(e.target.value); fill(productId, e.target.value) }} inputMode="numeric" aria-label="Quantidade" />
              <button type="button" className="icon-btn" onClick={() => step(1)} aria-label="Mais uma"><Plus size={18} /></button>
            </div>
          </div>
        )}

        {!multi && <label className="field">Filamento
          <select name="filament" key={productId} defaultValue={product?.default_filament_id ?? ''} required>
            <option value="" disabled>Escolher</option>
            {filaments.map(f => <option key={f.id} value={f.id}>{f.name} · {grams(f.stock_g)}</option>)}
          </select>
        </label>}
        <label className="toggle"><input type="checkbox" checked={multi} onChange={e => setMulti(e.target.checked)} /> <span>Várias cores (AMS)</span></label>
        {multi && <ColorRows rows={rows} onChange={setRows} filaments={filaments} label="Gramas gastos no total, por cor" />}
        <div className="fields">
          {!multi && <div className="field"><span aria-hidden>Gramas</span><Stepper name="grams" value={gIn} onChange={v => { setGIn(v); redraw(x => x + 1) }} placeholder={product?.grams ? String(product.grams * n) : '0'} label="gramas" /></div>}
          {!test && <label className="field">Minutos<input name="minutes" inputMode="numeric" placeholder={product?.print_minutes ? String(product.print_minutes * n) : 'Obrigatório'} /></label>}
        </div>
        {!test && <div className="segmented" role="radiogroup" aria-label="Resultado">
          <button type="button" role="radio" aria-checked={!failed} className={!failed ? 'on' : ''} onClick={() => setFailed(false)}><CircleCheck size={18} aria-hidden /> Deu certo</button>
          <button type="button" role="radio" aria-checked={failed} className={failed ? 'on bad' : ''} onClick={() => setFailed(true)}><CircleX size={18} aria-hidden /> Falhou</button>
        </div>}

        <dl className="pp-sum">
          <div><dt>Filamento</dt><dd key={g}>{g > 0 ? grams(g) : '—'}</dd></div>
          {!test && <div><dt>Tempo</dt><dd key={min}>{min > 0 ? hm(min) : '—'}</dd></div>}
          <div><dt>Custo</dt><dd key={cost}>{cost >= 0 ? eur(cost) : '—'}</dd></div>
        </dl>
        <button className="primary" disabled={busy}>
          {busy ? 'Registrando…' : test ? 'Registrar teste' : failed ? 'Registrar falha' : n > 1 ? `Registrar ${n} peças` : 'Registrar impressão'}
        </button>
      </form>
      </Sheet>
      )}

      <section className="pp-side">
        {loaded && month.prints > 0 && (
          <div className="group pp-stats" aria-label="Últimos 30 dias">
            <small className="pp-stats-cap">Últimos 30 dias</small>
            <div className="pp-stats-top">
              <div className="pb-ring" role="meter" aria-label="Impressões que deram certo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(month.rate * 100)} style={{ '--p': month.rate } as CSSProperties}>
                <b>{Math.round(month.rate * 100)}<small>%</small></b>
              </div>
              <dl>
                <div><dt>Peças boas</dt><dd>{month.ok}</dd></div>
                <div><dt>Imprimindo</dt><dd>{hm(month.min)}</dd></div>
                <div><dt>Filamento</dt><dd>{grams(month.g)}</dd></div>
                <div><dt>Custo</dt><dd>{eur(month.cost)}</dd></div>
              </dl>
            </div>
            <p className={`pp-stats-line ${month.lost ? 'bad' : ''}`}>{month.fails ? `${month.fails} ${month.fails === 1 ? 'falha' : 'falhas'} · ${eur(month.lost)} perdidos` : 'Nenhuma falha neste período'}</p>
            {month.byColor.length > 0 && <>
              <div className="st-split" aria-hidden>{month.byColor.map(([id, g], i) => <i key={id} style={{ flexGrow: g, background: colorOf(fil.get(id)?.name ?? ''), '--i': i } as CSSProperties} />)}</div>
              <ul className="st-legend">{month.byColor.slice(0, 5).map(([id, g]) => <li key={id}><i style={{ background: colorOf(fil.get(id)?.name ?? '') }} />{fil.get(id)?.name.replace(/^PLA (Basic )?/, '') ?? 'Excluído'} <b>{grams(g)}</b></li>)}</ul>
            </>}
            {month.top.length > 0 && (
              <ol className="pp-top">
                {month.top.map(([id, q], i) => (
                  <li key={id}><span>{prodById.get(id)?.name ?? 'Excluído'}</span><i style={{ '--w': q / month.top[0][1], '--i': i } as CSSProperties} /><b>{q}</b></li>
                ))}
              </ol>
            )}
          </div>
        )}
        {loaded && prints.length > 0 && (
          <div className="group pp-week" aria-label="Últimos 7 dias">
            <div className="pp-week-head">
              <span><b>{wk.ok}</b><small>{wk.ok === 1 ? 'peça' : 'peças'} em 7 dias</small></span>
              <span><b>{hm(wk.min)}</b><small>imprimindo</small></span>
              <span className={wk.bad ? 'bad' : ''}><b>{wk.bad}</b><small>{wk.bad === 1 ? 'falha' : 'falhas'}</small></span>
            </div>
            <div className={`pp-bars ${only ? 'picking' : ''}`}>
              {week.map((w, i) => (
                <button key={w.k} type="button" className={only === w.k ? 'on' : ''} aria-pressed={only === w.k} disabled={!w.min && only !== w.k}
                  aria-label={`${w.name}: ${w.ok} peças, ${hm(w.min)}`} onClick={() => setOnly(only === w.k ? '' : w.k)}>
                  <i className={w.min ? (w.bad ? 'has-bad' : '') : 'zero'} style={{ '--h': Math.max(0.06, w.min / topMin), '--i': i } as CSSProperties} />
                  <small className={i === 6 ? 'today' : ''}>{w.l}</small>
                </button>
              ))}
            </div>
            {only && <button type="button" className="pill quiet pp-all" onClick={() => setOnly('')}>Ver todos os dias</button>}
          </div>
        )}

        {!loaded ? <Skeleton /> : !recent.length ? <Empty>As impressões que você registrar aparecem aqui.</Empty> : days.map(d => (
          <section key={d.label} className="group-wrap">
            <h2 className="pp-day">{d.label}</h2>
            <div className="group">
              {d.items.map(p => {
                const prod = p.product_id ? prodById.get(p.product_id) : undefined
                const ids = p.uses?.length ? p.uses.map(u => u.f) : [p.filament_id]
                const f = fil.get(p.filament_id)
                const i = order++
                return (
                  <div key={p.id} className={`cell pp-row ${fresh.has(p.id) ? 'fresh' : ''}`} style={{ '--i': Math.min(i, 12) } as CSSProperties}>
                    <span className={`pp-thumb ${prod?.photo ? '' : 'cover'}`} style={prod?.photo ? undefined : f ? tint(f.name) : undefined}>
                      {prod?.photo ? <img src={prod.photo} alt="" loading="lazy" /> : prod ? <b aria-hidden>{initials(prod.name)}</b> : <FlaskConical size={18} aria-hidden />}
                      {!p.success && <i className="pp-fail" role="img" aria-label="Falhou"><CircleX size={16} aria-hidden /></i>}
                    </span>
                    <span className="cell-main">
                      <strong>{p.product_id ? `${p.quantity}× ${prod?.name ?? 'Produto excluído'}` : `${p.success ? 'Teste' : 'Falha'}${p.note ? ` · ${p.note}` : ''}`}</strong>
                      <small className="pp-meta">
                        <span className="pp-dots" aria-hidden>{ids.map((id, j) => <i key={j} style={{ background: colorOf(fil.get(id)?.name ?? '') }} />)}</span>
                        {grams(p.grams)} {p.uses?.length ? `${p.uses.length} cores` : f?.name}{p.minutes ? ` · ${hm(p.minutes)}` : ''}
                      </small>
                    </span>
                    {s && <span className="cell-value">{eur(printCost(p.grams, p.minutes, rowPrice(p.uses, p.filament_id, filaments), s).total)}</span>}
                    <button className="icon-btn quiet" onClick={() => remove(p)} aria-label={`Excluir impressão de ${day(p.printed_at)}`}><Trash2 size={18} /></button>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
        {loaded && (more > 0 || limit > 8) && !only && (
          <div className="pp-more">
            {more > 0 && <button type="button" className="pill" onClick={() => setLimit(l => l + 10)}>Mostrar mais ({more})</button>}
            {limit > 8 && <button type="button" className="pill quiet" onClick={() => setLimit(8)}>Mostrar menos</button>}
          </div>
        )}
      </section>
    </div>
  )
}
