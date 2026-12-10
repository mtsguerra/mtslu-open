import { rowPrice, unitCost, type CostSettings, type Use } from './cost.ts'

export type Period = 'month' | '3m' | 'year' | 'all'
export const PERIODS: [Period, string][] = [['month', 'Mês'], ['3m', '3 meses'], ['year', 'Ano'], ['all', 'Tudo']]

/** Início do período (null = sem limite). "3 meses" = mês atual + 2 anteriores; "Ano" = ano civil. */
export function since(p: Period, now = new Date()) {
  if (p === 'all') return null
  const d = new Date(now.getFullYear(), now.getMonth(), 1)
  if (p === '3m') d.setMonth(d.getMonth() - 2)
  if (p === 'year') d.setMonth(0)
  return d
}
export const within = (iso: string, from: Date | null) => !from || new Date(iso) >= from

type SaleLike = { product_id: number; quantity: number; unit_price: number; fees: number; paid: boolean; sold_at: string }
type ExpLike = { category: string; amount: number; spent_at: string; paid_by: string }
type PrintLike = { product_id: number | null; quantity: number; success: boolean }
type ProdLike = { id: number; name: string; grams: number | null; print_minutes: number | null; packaging_eur: number; default_filament_id: number | null; uses?: Use[] }

export const net = (s: { quantity: number; unit_price: number; fees: number }) => s.quantity * s.unit_price - s.fees
const sum = (xs: number[]) => xs.reduce((n, x) => n + x, 0)

/** Lucro de caixa (igual ao acerto 50/50): vendas pagas − taxas − gastos. */
export function totals(sales: SaleLike[], expenses: ExpLike[]) {
  const received = sum(sales.filter(s => s.paid).map(net))
  const pending = sum(sales.filter(s => !s.paid).map(net))
  const spent = sum(expenses.map(e => e.amount))
  return { received, pending, spent, profit: received - spent }
}

/** Acerto 50/50 (base caixa): cada um fica com a sua parte igual do lucro.
 *  balance > 0: tem dinheiro a mais e deve esse valor ao sócio; < 0: o sócio deve-lhe. */
export function settle(sales: (SaleLike & { received_by: string })[], expenses: ExpLike[], people: { id: string; name: string }[]) {
  const per = people.map(p => ({
    id: p.id, name: p.name,
    received: sum(sales.filter(s => s.paid && s.received_by === p.id).map(net)),
    paid: sum(expenses.filter(e => e.paid_by === p.id).map(e => e.amount)),
  }))
  const share = people.length ? sum(per.map(p => p.received - p.paid)) / people.length : 0
  return per.map(p => ({ ...p, balance: p.received - p.paid - share }))
}

/** Quanto do investimento em equipamento já voltou (lucro sem contar o próprio equipamento). */
export function payback(sales: SaleLike[], expenses: ExpLike[]) {
  const invested = sum(expenses.filter(e => e.category === 'equipamento').map(e => e.amount))
  const operating = sum(sales.filter(s => s.paid).map(net)) - sum(expenses.filter(e => e.category !== 'equipamento').map(e => e.amount))
  return { invested, operating, recovered: Math.max(0, Math.min(operating, invested)) }
}

/** Por sócio: o equipamento que cada um pagou, abatido com a sua parte igual do lucro. */
export function paybackBy(sales: SaleLike[], expenses: ExpLike[], people: { id: string; name: string }[]) {
  const { operating } = payback(sales, expenses)
  const share = people.length ? operating / people.length : 0
  return people.map(p => {
    const invested = sum(expenses.filter(e => e.category === 'equipamento' && e.paid_by === p.id).map(e => e.amount))
    return { id: p.id, name: p.name, invested, recovered: Math.max(0, Math.min(share, invested)) }
  })
}

export function byCategory(expenses: ExpLike[]) {
  const m = new Map<string, number>()
  for (const e of expenses) m.set(e.category, (m.get(e.category) ?? 0) + e.amount)
  return [...m].sort((a, b) => b[1] - a[1])
}

/** Quem pagou o quê: por pessoa, total e total por categoria. */
export function paidBy(expenses: ExpLike[], people: { id: string; name: string }[]) {
  return people.map(p => {
    const mine = expenses.filter(e => e.paid_by === p.id)
    return { id: p.id, name: p.name, total: sum(mine.map(e => e.amount)), cats: byCategory(mine) }
  })
}

/** Custo de uma peça (filamento + luz + embalagem); null sem gramas ou tempo, porque daria 0 e enganava. */
export function pieceCost(p: ProdLike, spools: { id: number; eur_per_kg: number }[], s: CostSettings) {
  if (!p.grams || !p.print_minutes) return null
  return unitCost({ grams: p.grams, print_minutes: p.print_minutes, packaging_eur: p.packaging_eur }, rowPrice(p.uses, p.default_filament_id, spools), s).total
}

/** Lucro estimado de uma venda: receita − taxas − custo das peças (null se o produto não tiver custo). */
export const saleProfit = (x: { quantity: number; unit_price: number; fees: number }, cost: number | null) => (cost === null ? null : net(x) - x.quantity * cost)

/** Peças a imprimir ao preparar uma venda: as que faltam. `stock` já desconta todas as vendas (negativo = em falta). */
export const toPrint = (qty: number, stock: number) => Math.min(qty, Math.max(0, -stock))

/** Margem estimada por produto vendido: receita líquida − custo de produção das peças vendidas. */
export function productMargins(sales: SaleLike[], products: ProdLike[], spools: { id: number; eur_per_kg: number }[], s: CostSettings) {
  return products
    .map(p => ({ p, cost: pieceCost(p, spools, s) }))
    .filter((r): r is { p: ProdLike; cost: number } => r.cost !== null)
    .map(({ p, cost }) => {
      const mine = sales.filter(x => x.product_id === p.id)
      return { id: p.id, name: p.name, sold: sum(mine.map(x => x.quantity)), margin: sum(mine.map(x => net(x) - x.quantity * cost)) }
    })
    .filter(r => r.sold > 0)
    .sort((a, b) => b.margin - a.margin)
}

/** Peças prontas por produto: acerto + impressões que correram bem − vendas (pode ficar negativo se faltar registar impressões). */
export function pieceStock(prints: PrintLike[], sales: { product_id: number; quantity: number }[], products: { id: number; stock_adjust?: number }[] = []) {
  const m = new Map<number, number>(products.map(p => [p.id, p.stock_adjust ?? 0]))
  for (const p of prints) if (p.success && p.product_id) m.set(p.product_id, (m.get(p.product_id) ?? 0) + p.quantity)
  for (const x of sales) m.set(x.product_id, (m.get(x.product_id) ?? 0) - x.quantity)
  return m
}

/** CSV para Excel em português: separador ";", vírgula decimal, BOM para os acentos. */
export function toCsv(rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    // Texto que o Excel leria como fórmula (=, +, -, @) ganha um apóstrofo à frente; números não.
    const t = typeof v === 'number' ? String(v).replace('.', ',') : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
    return /[;"\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t
  }
  return '﻿' + rows.map(r => r.map(cell).join(';')).join('\r\n')
}

export type Unit = 'day' | 'week' | 'month'
export const UNITS: [Unit, string][] = [['day', 'Dia'], ['week', 'Semana'], ['month', 'Mês']]
/** Agrupamento que se lê bem em cada período: Mês → dias, 3 meses → semanas, resto → meses. */
export const unitFor = (p: Period): Unit => (p === 'month' ? 'day' : p === '3m' ? 'week' : 'month')

const startOf = (d: Date, u: Unit) => {
  const x = new Date(d.getFullYear(), d.getMonth(), u === 'month' ? 1 : d.getDate())
  if (u === 'week') x.setDate(x.getDate() - ((x.getDay() + 6) % 7)) // segunda-feira
  return x
}
const step = (d: Date, u: Unit) => {
  const x = new Date(d)
  if (u === 'month') x.setMonth(x.getMonth() + 1)
  else x.setDate(x.getDate() + (u === 'week' ? 7 : 1))
  return x
}

/** Recebido (vendas pagas) e gastos sem equipamento por dia/semana/mês, com o lucro acumulado.
 *  Recebe as listas já filtradas pelo período; `from` só marca onde começa o eixo (null = primeiro registo). */
export function series(sales: SaleLike[], expenses: ExpLike[], from: Date | null, unit: Unit, now = new Date()) {
  const paid = sales.filter(s => s.paid)
  const spent = expenses.filter(e => e.category !== 'equipamento')
  const first = from ?? new Date(Math.min(now.getTime(), ...paid.map(s => +new Date(s.sold_at)), ...spent.map(e => +new Date(e.spent_at))))
  const out: { start: Date; revenue: number; spent: number; profit: number }[] = []
  for (let d = startOf(first, unit); d <= now; d = step(d, unit)) out.push({ start: d, revenue: 0, spent: 0, profit: 0 })
  const at = (iso: string) => { const t = +new Date(iso); return out.findLast(o => t >= +o.start) }
  for (const s of paid) { const o = at(s.sold_at); if (o) o.revenue += net(s) }
  for (const e of spent) { const o = at(e.spent_at); if (o) o.spent += e.amount }
  let run = 0
  for (const o of out) o.profit = run += o.revenue - o.spent
  return out
}

/** Vendas (pagas ou não) agrupadas por uma chave: unidades e valor líquido, maior valor primeiro. */
export function salesBy<T extends SaleLike, K>(sales: T[], key: (s: T) => K) {
  const m = new Map<K, { qty: number; revenue: number }>()
  for (const s of sales) {
    const o = m.get(key(s)) ?? { qty: 0, revenue: 0 }
    o.qty += s.quantity; o.revenue += net(s)
    m.set(key(s), o)
  }
  return [...m].sort((a, b) => b[1].revenue - a[1].revenue)
}

type PrintRow = { id: number; product_id: number | null; quantity: number; success: boolean; printed_at: string }
/** Repor o filamento de n peças: tira-as das impressões boas desse produto, da mais recente para trás.
 *  keep 0 = apagar a impressão; senão encolhê-la para keep peças. missing = peças sem impressão de onde tirar. */
export function giveBack<P extends PrintRow>(prints: P[], productId: number, n: number) {
  const ops: { print: P; keep: number }[] = []
  for (const p of prints.filter(p => p.success && p.product_id === productId).sort((a, b) => +new Date(b.printed_at) - +new Date(a.printed_at))) {
    if (n <= 0) break
    const k = Math.min(n, p.quantity)
    n -= k
    ops.push({ print: p, keep: p.quantity - k })
  }
  return { ops, missing: n }
}

/** Vendas por dia da semana, de segunda (0) a domingo (6). */
export function byWeekday(sales: SaleLike[]) {
  const out = Array.from({ length: 7 }, () => ({ qty: 0, revenue: 0 }))
  for (const s of sales) {
    const o = out[(new Date(s.sold_at).getDay() + 6) % 7]
    o.qty += s.quantity; o.revenue += net(s)
  }
  return out
}

/** Gramas gastas por rolo (impressões multicor contam cada cor; as antigas, sem uses, vão para filament_id). */
export function gramsBySpool(prints: { grams: number; filament_id: number | null; uses?: Use[] }[]) {
  const m = new Map<number, number>()
  for (const p of prints) {
    const uses = p.uses?.length ? p.uses : p.filament_id ? [{ f: p.filament_id, g: p.grams }] : []
    for (const u of uses) m.set(u.f, (m.get(u.f) ?? 0) + u.g)
  }
  return [...m].sort((a, b) => b[1] - a[1])
}

/** Taxas e portes de um lote repartidas pelas vendas, à proporção do valor de cada uma; o resto dos cêntimos vai para a última. */
export function splitFees(fees: number, values: number[]) {
  const total = values.reduce((a, v) => a + v, 0)
  const out = values.map(v => Math.floor((total ? (fees * v) / total : fees / values.length) * 100) / 100)
  out[out.length - 1] = Math.round((fees - out.slice(0, -1).reduce((a, v) => a + v, 0)) * 100) / 100
  return out
}

/** Fases de uma venda, pela ordem. A fase sai das datas: sem prepared_at → imprimir; sem shipped_at → enviar; sem done_at → enviado. */
export const PHASES = [['imprimir', 'Precisa imprimir'], ['enviar', 'Para enviar'], ['enviado', 'Enviado'], ['concluido', 'Concluído']] as const
export type Phase = (typeof PHASES)[number][0]
type Dated = { prepared_at: string | null; shipped_at?: string | null; done_at?: string | null }
export const phaseOf = (x: Dated): Phase => (!x.prepared_at ? 'imprimir' : !x.shipped_at ? 'enviar' : !x.done_at ? 'enviado' : 'concluido')

/** Lucro estimado (todas as vendas, se todas se concluírem) e atual (só as concluídas). Vendas sem custo não contam. */
export function profitSplit<T extends Dated & { product_id: number; quantity: number; unit_price: number; fees: number }>(sales: T[], cost: (productId: number) => number | null) {
  let estimated = 0, current = 0
  for (const x of sales) {
    const v = saleProfit(x, cost(x.product_id)) ?? 0
    estimated += v
    if (phaseOf(x) === 'concluido') current += v
  }
  return { estimated, current }
}

/** Dias em média da venda até Concluído (null sem vendas concluídas). */
export function avgDaysToDone(sales: { sold_at: string; done_at?: string | null }[]) {
  const done = sales.filter(x => x.done_at)
  return done.length ? sum(done.map(x => (+new Date(x.done_at!) - +new Date(x.sold_at)) / 864e5)) / done.length : null
}

/** Código do pedido: canal + conta (quem recebeu) + produto + número, ex. VA-SO-0012. As vendas de um lote partilham o número. */
export const saleCode = (channel: string, person: string, product: string, n: number) =>
  `${(channel[0] ?? 'O').toUpperCase()}${(person[0] ?? '?').toUpperCase()}-${product}-${String(n).padStart(4, '0')}`

/** Filamento para imprimir as peças em falta (stock negativo), em gramas por rolo. Multicor conta cada cor.
 *  Produtos sem gramas ou sem filamento não dão para estimar e vão para `unknown`. */
export function filamentNeeded(products: { id: number; grams: number | null; default_filament_id: number | null; uses?: Use[] }[], stock: Map<number, number>) {
  const need = new Map<number, number>(), unknown: number[] = []
  for (const p of products) {
    const n = Math.max(0, -(stock.get(p.id) ?? 0))
    if (!n) continue
    const uses = p.uses?.length ? p.uses : p.grams && p.default_filament_id ? [{ f: p.default_filament_id, g: p.grams }] : null
    if (!uses) { unknown.push(p.id); continue }
    for (const u of uses) need.set(u.f, (need.get(u.f) ?? 0) + u.g * n)
  }
  return { need, unknown }
}

/** Data local AAAA-MM-DD (chave dos dias do calendário). */
export const dayKeyOf = (d: Date | string) => new Date(d).toLocaleDateString('en-CA')

/** Feriados nacionais obrigatórios de Portugal (sem Carnaval nem municipais). */
export function isHoliday(d: Date) {
  const y = d.getFullYear()
  // domingo de Páscoa (algoritmo gregoriano anónimo)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114
  const easter = (days: number) => new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1 + days)
  const same = (x: Date) => x.getMonth() === d.getMonth() && x.getDate() === d.getDate()
  return ['1-1', '4-25', '5-1', '6-10', '8-15', '10-5', '11-1', '12-1', '12-8', '12-25'].includes(`${d.getMonth() + 1}-${d.getDate()}`)
    || [-2, 0, 60].some(k => same(easter(k))) // Sexta-feira Santa, Páscoa, Corpo de Deus
}

/** Soma n dias úteis (segunda a sexta, sem feriados). */
export function addBusinessDays(from: Date | string, n: number) {
  const d = new Date(from)
  d.setHours(12, 0, 0, 0)
  while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() % 6 !== 0 && !isHoliday(d)) n-- }
  return d
}

/** Prazo de envio: na Vinted, 5 dias úteis depois da venda; os outros canais não têm prazo. */
export const shipBy = (x: { channel: string; sold_at: string }) => (x.channel === 'Vinted' ? addBusinessDays(x.sold_at, 5) : null)

export type CalKind = 'prazo' | 'atrasado' | 'venda' | 'concluida' | 'receber'
type CalSale = Dated & { id: number; channel: string; sold_at: string; paid: boolean }
/** Acontecimentos por dia (chave AAAA-MM-DD): prazos de envio (ou atrasados, se já passaram), vendas, concluídas e
 *  enviadas por receber (no dia em que se enviaram). */
export function calendarEvents<T extends CalSale>(sales: T[], now = new Date()) {
  const m = new Map<string, { kind: CalKind; sale: T }[]>()
  const add = (d: Date | string, kind: CalKind, sale: T) => { const k = dayKeyOf(d); m.set(k, [...(m.get(k) ?? []), { kind, sale }]) }
  const today = dayKeyOf(now)
  for (const x of sales) {
    add(x.sold_at, 'venda', x)
    const by = !x.shipped_at && shipBy(x)
    if (by) add(by, dayKeyOf(by) < today ? 'atrasado' : 'prazo', x)
    if (x.done_at) add(x.done_at, 'concluida', x)
    if (x.shipped_at && !x.paid) add(x.shipped_at, 'receber', x)
  }
  return m
}

/** Consumo de filamento nas últimas 8 semanas (impressões falhadas também gastam).
 *  `rate` = gramas por semana de cada rolo; fica vazio com menos de 2 semanas de histórico, porque a previsão seria um palpite.
 *  `weeks` = total por semana, da mais antiga para a atual (para o gráfico). Duração de um rolo: (há − encomendas) / rate. */
export function filamentUse(prints: { grams: number; filament_id: number | null; uses?: Use[]; printed_at: string }[], now = new Date()) {
  const DAY = 864e5
  const from = +now - 56 * DAY
  const recent = prints.filter(p => +new Date(p.printed_at) > from)
  const days = Math.min(56, (+now - Math.min(+now, ...prints.map(p => +new Date(p.printed_at)))) / DAY)
  const rate = new Map(days < 14 ? [] : gramsBySpool(recent).map(([f, g]) => [f, g / (days / 7)] as const))
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = startOf(now, 'week')
    start.setDate(start.getDate() - 7 * (7 - i))
    const end = step(start, 'week')
    const grams = prints.filter(p => { const t = new Date(p.printed_at); return t >= start && t < end }).reduce((a, p) => a + p.grams, 0)
    return { start, grams }
  })
  return { rate, weeks }
}

export type Offer = { store: string; product: string; material: string; colors: string[] | null; kg: number; price: number; confirmed: boolean; url: string }
/** Ofertas de um material numa cor ('' = todas), da mais barata por kg. Oferta sem lista de cores entra em qualquer cor. */
export const offersFor = (offers: Offer[], material: string, color: string) =>
  offers.filter(o => o.material === material && (!color || !o.colors || o.colors.includes(color))).toSorted((a, b) => a.price / a.kg - b.price / b.kg)

/** Gasto de cada um dos últimos n meses (do mais antigo ao atual) e a maior despesa de cada um. */
export function monthlySpend<E extends { amount: number; spent_at: string }>(expenses: E[], now = new Date(), n = 6) {
  return Array.from({ length: n }, (_, i) => {
    const start = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1), end = new Date(start.getFullYear(), start.getMonth() + 1, 1)
    const items = expenses.filter(e => { const d = new Date(e.spent_at); return d >= start && d < end })
    return { start, total: sum(items.map(e => e.amount)), biggest: items.toSorted((a, b) => b.amount - a.amount).at(0) }
  })
}

/** Gasto médio por peça vendida, sem contar o equipamento; null sem vendas. */
export function spendPerPiece(expenses: { category: string; amount: number }[], sales: { quantity: number }[]) {
  const pieces = sum(sales.map(s => s.quantity))
  return pieces ? sum(expenses.filter(e => e.category !== 'equipamento').map(e => e.amount)) / pieces : null
}

/** Cores de um produto, pelos nomes dos filamentos que usa ("PLA Basic Azul" → "Azul"). Multicor dá várias; sem filamento, nenhuma. */
export function productColors(p: { uses?: Use[]; default_filament_id: number | null }, filaments: { id: number; name: string }[]) {
  const ids = p.uses?.length ? p.uses.map(u => u.f) : [p.default_filament_id]
  const names = ids.flatMap(id => filaments.filter(f => f.id === id).map(f => f.name.replace(/^\w+ Basic /, '')))
  return [...new Set(names)]
}

export type TimeGroup = 'rapido' | 'medio' | 'demorado' | 'sem'
const timeGroup = (min: number | null): TimeGroup => (!min ? 'sem' : min <= 120 ? 'rapido' : min <= 240 ? 'medio' : 'demorado')

/** Produtos por tempo de impressão (até 2h, 2h a 4h, mais de 4h, sem tempo), do mais rápido ao mais lento. Grupos vazios não vêm. */
export function byPrintTime<P extends { name: string; print_minutes: number | null }>(products: P[]) {
  const sorted = products.toSorted((a, b) => (a.print_minutes ?? 0) - (b.print_minutes ?? 0) || a.name.localeCompare(b.name, 'pt'))
  return (['rapido', 'medio', 'demorado', 'sem'] as const)
    .map(g => [g, sorted.filter(p => timeGroup(p.print_minutes) === g)] as const)
    .filter(([, list]) => list.length > 0)
}

/** Ofertas para levar `kg` quilos, só em pacotes inteiros, da mais barata no total (empate: a que traz mais filamento). */
export function rankOffers(offers: Offer[], kg: number) {
  return offers.map(offer => {
    const packs = Math.ceil(kg / offer.kg - 1e-9)
    return { offer, packs, kg: packs * offer.kg, total: Math.round(packs * offer.price * 100) / 100 }
  }).toSorted((a, b) => a.total - b.total || b.kg - a.kg)
}

/** Nome da cor de um rolo, como se mostra nos filtros: "PLA Basic Azul" → "Azul". */
export const spoolColor = (name: string, material: string) => name.replace(`${material} Basic`, '').trim()

/** €/kg médio dos rolos da estante desse material e cor ('' = todas as cores); null sem rolos com preço. */
export function shelfPrice(filaments: { name: string; material: string; eur_per_kg: number }[], material: string, color: string) {
  const mine = filaments.filter(f => f.material === material && f.eur_per_kg > 0 && (!color || spoolColor(f.name, material) === color))
  return mine.length ? sum(mine.map(f => f.eur_per_kg)) / mine.length : null
}

/** Vendas por enviar cujo prazo é hoje ou nos próximos 3 dias (de calendário), da mais urgente para a menos.
 *  `days` = dias que faltam (0 = é hoje). Atrasadas ficam de fora: já têm o seu aviso. */
export function shipSoon<S extends { channel: string; sold_at: string; shipped_at?: string | null }>(sales: S[], now = new Date()) {
  const noon = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)
  return sales.flatMap(sale => {
    const by = !sale.shipped_at && shipBy(sale)
    const days = by ? Math.round((+noon(by) - +noon(now)) / 864e5) : -1
    return days >= 0 && days <= 3 ? [{ sale, days }] : []
  }).sort((a, b) => a.days - b.days)
}

/** Vendas cujo QR já pode ser apagado: concluídas há mais de 1 dia. Num lote, só quando todas o estiverem. */
export function expiredQr<S extends { qr?: string | null; done_at?: string | null; lot?: string | null }>(sales: S[], now = new Date()) {
  const old = (x: S) => !!x.done_at && +now - +new Date(x.done_at) > 864e5
  return sales.filter(x => x.qr && old(x) && (!x.lot || sales.every(y => y.lot !== x.lot || old(y))))
}
