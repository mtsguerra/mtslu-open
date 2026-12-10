import { useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Check, Minus, Package, Pencil, Plus, QrCode, Trash2, X } from 'lucide-react'
import { day, eur, grams, monthName, num, thisMonth, removeWithUndo, save, useRows, type Filament, type Packaging, type Print, type Product, type Profile, type Sale, type Settings } from '../db'
import { toast } from '../toast'
import { scale } from '../cost'
import { supabase } from '../supabase'
import { filamentNeeded, giveBack, PHASES, phaseOf, pieceCost, pieceStock, profitSplit, saleCode, saleProfit, splitFees, toPrint } from '../stats'
import { Empty, Fold, More, Sheet, Skeleton, useFresh } from '../ui'
import DatePick from '../DatePick'
import QrView from '../QrView'
import { dropOld, storeQr } from '../photo'
import { tint } from './Filaments'
import { initials } from './Products'

/** Código do pedido de cada venda (ex. VA-SÓ-0012); as vendas do mesmo lote usam o número da primeira. */
export function saleCoder(sales: Sale[], products: Product[], people: Profile[]) {
  const person = new Map(people.map(p => [p.id, p.name]))
  const lotNum = new Map<string, number>()
  for (const x of sales) if (x.lot) lotNum.set(x.lot, Math.min(lotNum.get(x.lot) ?? x.id, x.id))
  // O código do produto é gravado ao criar (019) e não muda com o nome; as iniciais só servem de reserva (ex. modo demo).
  const prodCode = new Map(products.map(p => [p.id, p.code || initials(p.name)]))
  return (x: Sale) => saleCode(x.channel, person.get(x.received_by) ?? '?', prodCode.get(x.product_id) ?? '?', (x.lot && lotNum.get(x.lot)) || x.id)
}

const dayKey = (iso: string) => new Date(iso).toDateString()
const dayLabel = (iso: string) => {
  const k = dayKey(iso), now = Date.now()
  return k === new Date(now).toDateString() ? 'Hoje' : k === new Date(new Date(now).setDate(new Date(now).getDate() - 1)).toDateString() ? 'Ontem' : new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
}
const CHANNELS = ['Vinted', 'Em mão', 'Feira', 'Outro']

export default function Sales() {
  const [sales, reload, loaded] = useRows<Sale>('sales')
  const [products, , productsLoaded] = useRows<Product>('products')
  const [prints, reloadPrints] = useRows<Print>('prints')
  const [settings] = useRows<Settings>('settings')
  const [people] = useRows<Profile>('profiles')
  const [filaments] = useRows<Filament>('filaments')
  const [packagings] = useRows<Packaging>('packagings')
  const today = new Date().toLocaleDateString('en-CA') // AAAA-MM-DD na hora local
  const order = settings[0]?.mode === 'order'
  const stock = pieceStock(prints, sales, products)
  const [picked, setPicked] = useState<Product | null>(null)
  const [shipping, setShipping] = useState<Sale | null>(null) // a enviar sem embalagem: perguntar qual
  const [deleting, setDeleting] = useState<Sale | null>(null) // venda já preparada: perguntar o que fazer ao filamento
  const [editing, setEditing] = useState<Sale | null>(null) // venda a preparar a corrigir (null = venda nova)
  const [viewing, setViewing] = useState<number | null>(null) // venda cujo QR está no ecrã
  const [qrFile, setQrFile] = useState<File | null>(null) // QR escolhido na folha, ainda por subir
  const [qty, setQty] = useState('1')
  // Lote: outros produtos vendidos juntos ao mesmo comprador (só numa venda nova). As taxas e portes repartem-se por todos.
  const [extras, setExtras] = useState<{ id: string; qty: string; price: string }[]>([])
  const formRef = useRef<HTMLFormElement>(null)
  // Um toque duplo no iPhone não pode registar duas vendas nem imprimir duas vezes: uma escrita de cada vez.
  const lock = useRef(false)
  const [busy, setBusy] = useState('')
  const once = async (key: string, fn: () => Promise<unknown>) => {
    if (lock.current) return
    lock.current = true; setBusy(key)
    try { await fn() } finally { lock.current = false; setBusy('') }
  }
  const [, redraw] = useState(0) // o lucro lê o formulário a cada alteração
  const cost = new Map(products.map(p => [p.id, settings[0] ? pieceCost(p, filaments, settings[0]) : null]))
  const pick = (p: Product) => { setEditing(null); setPicked(p); setQty('1'); setExtras([]); setQrFile(null) }
  const edit = (x: Sale) => { const p = products.find(q => q.id === x.product_id); if (!p) return; setEditing(x); setPicked(p); setQty(String(x.quantity)); setQrFile(null) }
  // Lucro do formulário, recalculado a cada alteração (antes de o formulário existir, usa os valores iniciais).
  const fd = formRef.current ? new FormData(formRef.current) : null
  const sheetSale = picked && { quantity: Math.round(num(qty)) || 0, unit_price: fd ? num(fd.get('price')) || 0 : editing?.unit_price ?? picked.sale_price ?? 0, fees: fd ? num(fd.get('fees')) || 0 : editing?.fees ?? 0 }
  // todas as linhas da folha (a principal e as do lote), com as taxas já repartidas
  const lines = picked && sheetSale ? [{ id: picked.id, quantity: sheetSale.quantity, unit_price: sheetSale.unit_price }, ...extras.map(x => ({ id: Number(x.id), quantity: Math.round(num(x.qty)) || 0, unit_price: num(x.price) || 0 }))] : []
  const fees = lines.length ? splitFees(sheetSale!.fees, lines.map(l => l.quantity * l.unit_price)) : []
  const profits = lines.map((l, i) => saleProfit({ ...l, fees: fees[i] }, cost.get(l.id) ?? null))
  const est = lines.length && profits.every(v => v !== null) ? profits.reduce((a, v) => a! + v!, 0) : null
  const made = lines.reduce((a, l) => a + l.quantity * (cost.get(l.id) ?? 0), 0)
  const step = (d: number) => setQty(String(Math.max(1, (Math.round(num(qty)) || 1) + d)))
  const close = () => { setPicked(null); setEditing(null); setExtras([]) }
  const localDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA')
  const name = new Map(products.map(p => [p.id, p.name]))
  const open = sales.filter(x => phaseOf(x) !== 'concluido').reverse() // mais antiga primeiro
  const code = saleCoder(sales, products, people)
  const recent = sales.slice(0, 50)
  const fresh = useFresh(sales.map(x => x.id), loaded)
  const added = useRef(new Set<number>()) // a venda (ou lote) acabada de registar não fica atrás do "Ver mais"
  if (fresh.size) added.current = fresh

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    once('form', () => send(f))
  }
  async function send(f: FormData) {
    if (!picked) return
    const date = String(f.get('date')) || today
    const was = editing ? localDay(editing.sold_at) : today // só mexe na data se for alterada
    const common = {
      // em branco: a base de dados põe quem está a registar e a hora atual
      ...(f.get('who') && { received_by: String(f.get('who')) }),
      ...(date !== was && { sold_at: new Date(`${date}T12:00:00`).toISOString() }),
      channel: String(f.get('channel')),
      customer: String(f.get('customer')).trim() || null,
      paid: f.get('paid') === 'on',
    }
    // a embalagem só vai na primeira linha: um lote gasta uma embalagem
    const row = { ...common, packaging_id: f.get('pack') ? Number(f.get('pack')) : null, product_id: picked.id, quantity: Math.round(num(f.get('qty'))), unit_price: num(f.get('price')), fees: num(f.get('fees')) || 0 }
    if (!(row.quantity > 0) || !(row.unit_price >= 0)) return toast('Quantidade ou preço inválidos.', 'error')
    // o QR sobe antes de gravar a venda; se a gravação falhar, apaga-se. Num lote fica só na primeira linha.
    const store = async (q: (qr: { qr?: string }) => PromiseLike<{ error: { message: string } | null }>, done: string) => {
      const path = qrFile && await storeQr(qrFile)
      if (qrFile && !path) return false
      const ok = await save(q(path ? { qr: path } : {}), done)
      if (path) dropOld(ok ? editing?.qr ?? null : path, ok ? path : null)
      return ok
    }
    if (!editing && extras.length) {
      const rows = [row, ...extras.map(x => ({ ...common, product_id: Number(x.id), quantity: Math.round(num(x.qty)), unit_price: num(x.price) }))]
      if (rows.some(r => !r.product_id || !(r.quantity > 0) || !(r.unit_price >= 0))) return toast('No lote, escolha o produto, a quantidade e o preço de cada linha.', 'error')
      const split = splitFees(row.fees, rows.map(r => r.quantity * r.unit_price))
      const lot = crypto.randomUUID()
      const total = rows.reduce((a, r) => a + r.quantity * r.unit_price, 0)
      // um só pedido: ou entram todas as vendas do lote ou nenhuma
      if (!(await store(qr => supabase.from('sales').insert(rows.map((r, i) => ({ ...r, fees: split[i], lot, ...(i === 0 && qr) }))), `Lote de ${rows.length} produtos registrado · ${eur(total)}${est === null ? '' : ` · lucro ${eur(est)}`}`))) return
      close(); reload(); return
    }
    const profit = saleProfit(row, cost.get(picked.id) ?? null)
    const q = (qr: { qr?: string }) => (editing ? supabase.from('sales').update({ ...row, ...qr }).eq('id', editing.id) : supabase.from('sales').insert({ ...row, ...qr }))
    if (!(await store(q, `Venda de ${eur(row.quantity * row.unit_price)} ${editing ? 'corrigida' : 'registrada'}${profit === null ? '' : ` · lucro ${eur(profit)}`}`))) return
    close(); reload()
  }

  const lucro = (x: Sale) => { const v = saleProfit(x, cost.get(x.product_id) ?? null); return v === null ? '' : ` · lucro ${eur(v)}` }
  // Preparado: imprime as peças que faltam (gasta o filamento). A embalagem escolhe-se na venda ou ao enviar.
  async function prepare(x: Sale) {
    const p = products.find(q => q.id === x.product_id)
    if (!p) return
    const n = toPrint(x.quantity, stock.get(p.id) ?? 0)
    if (n > 0) {
      if (!p.default_filament_id || !p.grams || !p.print_minutes) return toast('Produto sem filamento, gramas ou tempo: complete em Produtos ou registre a impressão manualmente.', 'error')
      if (!(await save(supabase.from('prints').insert({ product_id: p.id, filament_id: p.default_filament_id, quantity: n, uses: scale(p.uses ?? [], n), grams: p.grams * n, minutes: p.print_minutes * n, success: true })))) return
      reloadPrints()
    }
    const done = `Preparado${n ? ` · ${n} ${n === 1 ? 'peça impressa' : 'peças impressas'}` : ''}`
    if (await save(supabase.from('sales').update({ prepared_at: new Date().toISOString() }).eq('id', x.id), done)) reload()
  }
  // Cada toque passa a venda à fase seguinte. Imprimir gasta o filamento; ao enviar sem embalagem, pergunta qual.
  async function advance(x: Sale) {
    const ph = phaseOf(x)
    if (ph === 'imprimir') return prepare(x)
    const packed = sales.some(y => y.packaging_id && (y.id === x.id || (x.lot && y.lot === x.lot)))
    if (ph === 'enviar' && !packed && packagings.length) return setShipping(x)
    const [col, msg] = ph === 'enviar' ? ['shipped_at', 'Enviado'] : ['done_at', 'Concluído']
    if (await save(supabase.from('sales').update({ [col]: new Date().toISOString() }).eq('id', x.id), `${code(x)} · ${msg}`)) reload()
  }
  // Enviar com a embalagem escolhida agora (null = sem embalagem); o trigger desconta uma.
  async function ship(x: Sale, packaging_id: number | null) {
    setShipping(null)
    if (await save(supabase.from('sales').update({ shipped_at: new Date().toISOString(), ...(packaging_id && { packaging_id }) }).eq('id', x.id), `${code(x)} · Enviado`)) reload()
  }
  // num lote o QR fica numa das vendas e serve todas
  const qrSale = (x: Sale) => (x.qr ? x : sales.find(y => x.lot && y.lot === x.lot && y.qr))
  async function attach(x: Sale, file: File) {
    const path = await storeQr(file)
    if (!path) return
    if (!(await save(supabase.from('sales').update({ qr: path }).eq('id', x.id), `${code(x)} · QR guardado`))) return dropOld(path, null)
    dropOld(x.qr ?? null, path)
    reload()
  }
  const markPaid = async (x: Sale) => { if (await save(supabase.from('sales').update({ paid: true }).eq('id', x.id), 'Marcada como paga')) reload() }
  // Por preparar: não gastou nada, apaga-se logo. Preparada: pergunta se o filamento volta ao stock.
  const remove = (x: Sale) => (x.prepared_at ? setDeleting(x) : removeWithUndo('sales', x, 'Venda excluída', reload))
  const removeKeep = (x: Sale) => { setDeleting(null); removeWithUndo('sales', x, `Venda excluída · o filamento não foi restaurado: ${x.quantity === 1 ? 'a peça volta' : 'as peças voltam'} para as prontas`, reload) }
  async function removeRestore(x: Sale) {
    setDeleting(null)
    if (!(await save(supabase.from('sales').delete().eq('id', x.id)))) return
    const { ops, missing } = giveBack(prints, x.product_id, x.quantity)
    for (const { print: p, keep } of ops) {
      const f = keep / p.quantity
      const q = keep ? supabase.from('prints').update({ quantity: keep, grams: p.grams * f, minutes: Math.round(p.minutes * f), uses: scale(p.uses ?? [], f) }).eq('id', p.id) : supabase.from('prints').delete().eq('id', p.id)
      if (!(await save(q))) break // o trigger repõe o filamento de cada cor
    }
    const back = x.quantity - missing
    toast(`Venda excluída · filamento de ${back} ${back === 1 ? 'peça' : 'peças'} restaurado${missing ? ` (${missing} sem impressão registrada)` : ''}`)
    reload(); reloadPrints()
  }
  // ainda não gastou filamento: cancelar é só apagar (com Anular); a embalagem, se tinha, volta ao estoque pelo trigger
  const cancel = (x: Sale) => removeWithUndo('sales', x, 'Venda cancelada', reload)

  // Capa do produto: foto, ou cor do filamento habitual com as iniciais (como em Produtos).
  const prodById = new Map(products.map(p => [p.id, p]))
  const thumb = (id: number, big?: boolean) => {
    const p = prodById.get(id)
    const f = p?.default_filament_id ? filaments.find(x => x.id === p.default_filament_id) : undefined
    return (
      <span className={`${big ? 'pp-cover' : 'pp-thumb'} ${p?.photo ? '' : 'cover'}`} style={p?.photo ? undefined : f ? tint(f.name) : undefined}>
        {p?.photo ? <img src={p.photo} alt="" loading="lazy" /> : <b aria-hidden>{initials(p?.name ?? '?')}</b>}
      </span>
    )
  }
  // Este mês: receita, lucro e de onde vieram as vendas.
  const month = sales.filter(x => thisMonth(x.sold_at))
  const revenue = month.reduce((a, x) => a + x.quantity * x.unit_price, 0)
  const { estimated, current } = profitSplit(month, id => cost.get(id) ?? null)
  const byChannel = CHANNELS.map(c => ({ c, v: month.filter(x => (CHANNELS.includes(x.channel) ? x.channel : 'Outro') === c).reduce((a, x) => a + x.quantity * x.unit_price, 0) })).filter(x => x.v > 0)
  const days: { label: string; items: Sale[] }[] = []
  for (const x of recent.toSorted((a, b) => +new Date(b.sold_at) - +new Date(a.sold_at))) { // a lista vem por id; a data pode ser antiga
    const label = dayLabel(x.sold_at)
    if (days.at(-1)?.label !== label) days.push({ label, items: [] })
    days.at(-1)!.items.push(x)
  }

  return (
    <div className="st">
      <header className="top"><h1>Vender</h1></header>

      {loaded && sales.length > 0 && (
        <div className="group st-month">
          <small>{monthName()}</small>
          <div className="st-month-row">
            <span><b>{eur(revenue)}</b><small>{month.length} {month.length === 1 ? 'venda' : 'vendas'}</small></span>
            <span><b>{eur(current)}</b><small>lucro atual · estimado {eur(estimated)}</small></span>
          </div>
          {revenue > 0 && <>
            <div className="st-split" aria-hidden>{byChannel.map((x, i) => <i key={x.c} style={{ flexGrow: x.v, '--i': i } as CSSProperties} className={`ch-${CHANNELS.indexOf(x.c)}`} />)}</div>
            <ul className="st-legend">{byChannel.map(x => <li key={x.c}><i className={`ch-${CHANNELS.indexOf(x.c)}`} />{x.c} <b>{Math.round((x.v / revenue) * 100)}%</b></li>)}</ul>
          </>}
        </div>
      )}

      {!productsLoaded ? <Skeleton rows={2} /> : !products.some(p => p.active) ? (
        <Empty>Crie produtos primeiro, na aba Produtos.</Empty>
      ) : (
        <section className="group-wrap">
          <h2 className="group-title">Nova venda</h2>
          <div className="st-tiles">
            {products.filter(p => p.active).map((p, i) => {
              const n = stock.get(p.id) ?? 0
              return (
                <button key={p.id} className="st-tile" style={{ '--i': i } as CSSProperties} onClick={() => pick(p)}>
                  {thumb(p.id, true)}
                  <span className="st-name">{p.name}</span>
                  <span className="st-foot">
                    {p.sale_price == null ? <small className="muted">Sem preço</small> : <strong>{eur(p.sale_price)}</strong>}
                    {!order && <small className={`st-stock ${n <= 0 ? 'out' : ''}`}>{n > 0 ? `${n} ${n === 1 ? 'pronta' : 'prontas'}` : 'imprimir'}</small>}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* As 4 fases, sempre visíveis. Uma venda por pagar mostra o botão Recebido na própria fase. */}
      {loaded && PHASES.map(([ph, label], i) => {
        const rows = ph === 'concluido' ? sales.filter(x => phaseOf(x) === ph) : open.filter(x => phaseOf(x) === ph)
        const next = PHASES[i + 1]?.[1]
        return (
          <Fold key={ph} id={`venda-${ph}`} title={<>{label} <span className="count">{rows.length}</span></>} open={ph !== 'concluido'}>
            {rows.length === 0 ? <p className="group st-none">Nenhuma venda.</p> : <div className="group">
            <More items={rows} pinned={x => added.current.has(x.id)}>{x => {
              const short = Math.min(x.quantity, Math.max(0, -(stock.get(x.product_id) ?? 0)))
              return (
                <div key={x.id} className={`cell st-todo ${fresh.has(x.id) ? 'fresh' : ''}`}>
                  {thumb(x.product_id)}
                  <span className="cell-main"><strong>{x.quantity}× {name.get(x.product_id)}</strong><small><span className="st-code">{code(x)}</span> · {day(x.sold_at)}{x.customer ? ` · ${x.customer}` : ''}{x.lot ? ' · lote' : ''}</small></span>
                  {ph === 'imprimir' && <span className={`st-stock ${short ? 'out' : ''}`}>{short ? `imprime ${short}` : 'já há peças'}</span>}
                  <span className="st-actions">
                    {!x.paid && <button className="pill st-recv" onClick={() => markPaid(x)}>Recebido {eur(x.quantity * x.unit_price)}</button>}
                    {next && <button className="pill st-go" onClick={() => once(`p${x.id}`, () => advance(x))} disabled={!!busy}><Check size={16} aria-hidden /> {busy === `p${x.id}` ? 'Salvando…' : next}</button>}
                    {!x.shipped_at && (qrSale(x)
                      ? <button className="pill" onClick={() => setViewing(x.id)}><QrCode size={16} aria-hidden /> QR</button>
                      : <label className="pill quiet st-qr"><QrCode size={16} aria-hidden /> {busy === `qr${x.id}` ? 'Salvando…' : 'Adicionar QR'}
                          <input className="sr-only" type="file" accept="image/*" disabled={!!busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) once(`qr${x.id}`, () => attach(x, file)) }} />
                        </label>)}
                    {ph === 'imprimir' && <>
                      <button className="icon-btn quiet" onClick={() => edit(x)} aria-label="Corrigir venda"><Pencil size={18} /></button>
                      <button className="icon-btn quiet" onClick={() => cancel(x)} aria-label="Cancelar venda"><X size={18} /></button>
                    </>}
                  </span>
                </div>
              )
            }}</More>
            </div>}
            {ph === 'imprimir' && (() => {
              // filamento para as peças que faltam, por rolo, comparado com o que há
              const { need, unknown } = filamentNeeded(products, stock)
              return (need.size > 0 || unknown.length > 0) && (
                <div className="group st-need">
                  {[...need].map(([f, g]) => {
                    const sp = filaments.find(x => x.id === f), have = sp?.stock_g ?? 0
                    return (
                      <div key={f} className="cell">
                        <span className="cell-main"><strong>{sp?.name ?? 'Rolo excluído'}</strong><small>{g > have ? `faltam ${grams(g - have)} · há ${grams(have)}` : `há ${grams(have)}`}</small></span>
                        <span className={`cell-value ${g > have ? 'bad' : ''}`}>{grams(g)}</span>
                      </div>
                    )
                  })}
                  {unknown.length > 0 && <p className="hint">Sem gramas ou filamento: {unknown.map(id => name.get(id)).join(', ')}. Complete em Produtos para entrar na estimativa.</p>}
                </div>
              )
            })()}
          </Fold>
        )
      })}

      {!loaded ? <Skeleton /> : days.length > 0 && (
        <Fold id="venda-ultimas" title="Últimas vendas" open={false}>
          <div className="group-wrap">
          {days.map(d => (
            <div key={d.label} className="st-day">
              <h3 className="pp-day">{d.label}</h3>
              <div className="group">
                <More items={d.items}>{x => (
                  <div key={x.id} className={`cell ${fresh.has(x.id) ? 'fresh' : ''}`}>
                    {thumb(x.product_id)}
                    <span className="cell-main">
                      <strong>{x.quantity}× {name.get(x.product_id)}</strong>
                      <small>{code(x)}{phaseOf(x) === 'concluido' ? '' : ` · ${PHASES.find(([p]) => p === phaseOf(x))![1].toLowerCase()}`}{x.customer ? ` · ${x.customer}` : ''}{x.lot ? ' · lote' : ''}{x.fees ? ` · taxas ${eur(x.fees)}` : ''}{lucro(x)}</small>
                    </span>
                    <span className="cell-aside">
                      <span className="cell-value">{eur(x.quantity * x.unit_price)}</span>
                      <small className={`st-paid ${x.paid ? '' : 'no'}`}>{x.paid ? 'pago' : 'a receber'}</small>
                    </span>
                    <button className="icon-btn quiet" onClick={() => remove(x)} aria-label="Excluir venda"><Trash2 size={18} /></button>
                  </div>
                )}</More>
              </div>
            </div>
          ))}
          </div>
        </Fold>
      )}

      {(() => {
        const x = sales.find(y => y.id === viewing), holder = x && qrSale(x)
        return holder && <QrView path={holder.qr!} title={`${code(x)} · ${name.get(x.product_id)}`} onReplace={file => once(`qr${holder.id}`, () => attach(holder, file))} onClose={() => setViewing(null)} />
      })()}

      {shipping && (
        <Sheet title="Qual embalagem?" onClose={() => setShipping(null)}>
          <div className="form">
            <p><strong>{code(shipping)} · {shipping.quantity}× {name.get(shipping.product_id)}</strong></p>
            <div className="group pk-list">
              {packagings.map(k => (
                <button key={k.id} className="cell pk-opt" onClick={() => once('ship', () => ship(shipping, k.id))} disabled={!!busy || k.stock <= 0}>
                  <Package size={20} aria-hidden />
                  <span className="cell-main"><strong>{k.name}</strong><small className={k.stock <= 0 ? 'pk-out' : ''}>{k.stock > 0 ? `${k.stock} em estoque` : 'sem estoque'}</small></span>
                  <span className="cell-value">{eur(k.eur_each)}</span>
                </button>
              ))}
            </div>
            <button className="pill quiet" onClick={() => once('ship', () => ship(shipping, null))} disabled={!!busy}>Enviar sem embalagem</button>
          </div>
        </Sheet>
      )}

      {deleting && (
        <Sheet title="Excluir venda" onClose={() => setDeleting(null)}>
          <div className="form">
            <p><strong>{deleting.quantity}× {name.get(deleting.product_id)} · {eur(deleting.quantity * deleting.unit_price)}</strong></p>
            <p className="hint">Esta venda já foi preparada: o filamento foi gasto e, se tinha embalagem, ela volta ao estoque. E o filamento?</p>
            <button className="primary" onClick={() => removeRestore(deleting)}>Excluir e devolver o filamento</button>
            <small className="hint">A peça não chegou a existir ou foi jogada fora: a impressão diminui e o filamento volta para os rolos.</small>
            <button className="pill" onClick={() => removeKeep(deleting)}>Excluir, {deleting.quantity === 1 ? 'a peça fica pronta' : 'as peças ficam prontas'}</button>
            <small className="hint">A peça existe: volta a contar como pronta e o filamento fica como está.</small>
          </div>
        </Sheet>
      )}

      {picked && (
        <Sheet title={editing ? `Corrigir · ${picked.name}` : picked.name} onClose={close}>
          <form ref={formRef} key={editing?.id ?? 'nova'} className="form" onSubmit={submit} onChange={() => redraw(x => x + 1)}>
            <div className="st-head">
              {thumb(picked.id)}
              <span className="cell-main"><strong>{picked.sale_price == null ? 'Sem preço' : `${eur(picked.sale_price)} por peça`}</strong><small>{order ? 'Sob encomenda' : `${stock.get(picked.id) ?? 0} prontas`}</small></span>
              <div className="stepper">
                <button type="button" className="icon-btn" onClick={() => step(-1)} disabled={(Math.round(num(qty)) || 1) <= 1} aria-label="Menos uma"><Minus size={18} /></button>
                <input name="qty" value={qty} onChange={e => setQty(e.target.value)} inputMode="numeric" aria-label="Quantidade" />
                <button type="button" className="icon-btn" onClick={() => step(1)} aria-label="Mais uma"><Plus size={18} /></button>
              </div>
            </div>
            <div className="fields">
              <label className="field">Preço por peça €<input name="price" inputMode="decimal" defaultValue={editing?.unit_price ?? picked.sale_price ?? ''} /></label>
              <label className="field">{extras.length ? 'Taxas e frete do lote €' : 'Taxas e frete €'}<input name="fees" inputMode="decimal" defaultValue={editing?.fees ?? 0} /></label>
            </div>
            {!editing && extras.map((x, i) => {
              const set = (v: Partial<typeof x>) => setExtras(e => e.map((y, j) => (j === i ? { ...y, ...v } : y)))
              return (
                <div key={i} className="fields st-lot">
                  <label className="field">Produto
                    <select value={x.id} onChange={e => set({ id: e.target.value, price: String(products.find(p => String(p.id) === e.target.value)?.sale_price ?? '') })}>
                      <option value="" disabled>Escolher</option>
                      {products.filter(p => p.active).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </label>
                  <label className="field narrow">Qtd.<input value={x.qty} onChange={e => set({ qty: e.target.value })} inputMode="numeric" /></label>
                  <label className="field narrow">€/peça<input value={x.price} onChange={e => set({ price: e.target.value })} inputMode="decimal" /></label>
                  <button type="button" className="icon-btn quiet" onClick={() => setExtras(e => e.filter((_, j) => j !== i))} aria-label="Tirar do lote"><X size={18} /></button>
                </div>
              )
            })}
            {!editing && <button type="button" className="pill quiet" onClick={() => setExtras(e => [...e, { id: '', qty: '1', price: '' }])}><Plus size={16} aria-hidden /> {extras.length ? 'Juntar outro produto' : 'Juntar outro produto (lote)'}</button>}
            <div className="form-sec">
            <fieldset className="st-channels">
              <legend>Vendido por</legend>
              <div className="chips">{CHANNELS.map(c => <label key={c} className="chip"><input type="radio" name="channel" value={c} defaultChecked={c === (CHANNELS.includes(editing?.channel ?? '') ? editing!.channel : 'Vinted')} />{c}</label>)}</div>
            </fieldset>
            <div className="fields">
            <label className="field">Cliente<input name="customer" placeholder="Opcional" autoComplete="off" defaultValue={editing?.customer ?? ''} /></label>
            {packagings.length > 0 && <label className="field">Embalagem{extras.length ? ' (uma para o lote)' : ''}
              <select name="pack" defaultValue={editing ? editing.packaging_id ?? '' : picked.packaging_id ?? ''}>
                <option value="">Escolher ao enviar</option>
                {packagings.map(k => <option key={k.id} value={k.id}>{k.name} · {k.stock} em estoque</option>)}
              </select>
            </label>}
            </div>
            </div>
            <div className="form-sec">
            <DatePick name="date" label="Data da venda" value={editing ? localDay(editing.sold_at) : today} max={today} />
            <label className="field">Quem ficou com o dinheiro
              <select name="who" defaultValue={editing?.received_by ?? ''}><option value="">Eu</option>{people.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            </label>
            <label className="toggle"><input type="checkbox" name="paid" defaultChecked={editing?.paid} /> <span>Já pagou</span></label>
            <label className="field">QR code do envio{editing?.qr ? ' (já tem um; escolha para trocar)' : ' (opcional)'}
              <input type="file" accept="image/*" onChange={e => setQrFile(e.target.files?.[0] ?? null)} />
            </label>
            </div>
            {est === null || !sheetSale ? <p className="hint">Sem gramas ou tempo {extras.length ? 'num dos produtos' : 'no produto'}: o lucro não dá para calcular.</p> : (() => {
              const total = lines.reduce((a, l) => a + l.quantity * l.unit_price, 0)
              return (
                <div className="st-profit">
                  <span><small>{extras.length ? `Lucro do lote (${lines.length} produtos)` : 'Lucro estimado'}</small><b key={est} className={est < 0 ? 'bad' : ''}>{eur(est)}</b></span>
                  <span className="st-of">de {eur(total)}</span>
                  {total > 0 && <div className="st-split" aria-hidden>
                    <i className="ch-1" style={{ flexGrow: Math.min(made, total), '--i': 0 } as CSSProperties} />
                    {sheetSale.fees > 0 && <i className="ch-3" style={{ flexGrow: sheetSale.fees, '--i': 1 } as CSSProperties} />}
                    {est > 0 && <i className="ch-0" style={{ flexGrow: est, '--i': 2 } as CSSProperties} />}
                  </div>}
                  <ul className="st-legend"><li><i className="ch-1" />Custo {eur(made)}</li>{sheetSale.fees > 0 && <li><i className="ch-3" />Taxas {eur(sheetSale.fees)}</li>}<li><i className="ch-0" />Lucro</li></ul>
                </div>
              )
            })()}
            <small className="hint st-note">
              {!editing && <>A venda fica em “Precisa imprimir”. Ao passar para “Para enviar”, imprime as peças que faltarem e desconta o filamento. A embalagem desconta-se logo que é escolhida.</>}
            </small>
            <button className="primary" disabled={!!busy}>{busy === 'form' ? 'Registrando…' : editing ? 'Salvar correção' : extras.length ? `Registrar lote (${lines.length})` : 'Registrar venda'}</button>
          </form>
        </Sheet>
      )}
    </div>
  )
}
