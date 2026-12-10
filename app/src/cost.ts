export type CostSettings = { energy_eur_kwh: number; printer_watts: number }
type Spool = { id: number; eur_per_kg: number }

export function printCost(grams: number, minutes: number, eurPerKg: number, s: CostSettings) {
  const filament = (grams / 1000) * eurPerKg
  const energy = (minutes / 60) * (s.printer_watts / 1000) * s.energy_eur_kwh
  return { filament, energy, total: filament + energy }
}

export function unitCost(
  p: { grams: number; print_minutes: number; packaging_eur: number },
  eurPerKg: number,
  s: CostSettings,
) {
  const c = printCost(p.grams, p.print_minutes, eurPerKg, s)
  return { ...c, packaging: p.packaging_eur, total: c.total + p.packaging_eur }
}

// Preço do filamento por defeito do produto; sem ele, a média dos filamentos.
export function kgPrice(filamentId: number | null | undefined, spools: Spool[]) {
  const f = spools.find(x => x.id === filamentId)
  if (f) return f.eur_per_kg
  return spools.length ? spools.reduce((n, x) => n + x.eur_per_kg, 0) / spools.length : 0
}

/** O que falta para o produto entrar nas contas (vazio = completo). */
export function missing(p: { grams: number | null; print_minutes: number | null; sale_price: number | null }) {
  return [!p.grams && 'gramas', !p.print_minutes && 'tempo', p.sale_price == null && 'preço'].filter((x): x is string => !!x)
}
export type Complete<T> = T & { grams: number; print_minutes: number; sale_price: number }
export const isComplete = <T extends { grams: number | null; print_minutes: number | null; sale_price: number | null }>(p: T): p is Complete<T> => !missing(p).length

/** Nome a partir do link do MakerWorld: …/models/2547928-pikachu-glasses-holder → "Pikachu glasses holder". */
export function nameFromUrl(url: string) {
  const slug = /\/models\/\d+-([^/?#]+)/.exec(url)?.[1]
  if (!slug) return ''
  let words = slug
  try { words = decodeURIComponent(slug) } catch { /* % solto no link: fica o texto como está */ }
  words = words.replace(/-/g, ' ').trim()
  return words ? words[0].toUpperCase() + words.slice(1) : ''
}

/** Preço que dá a margem pedida sobre o preço (margem 0,4 → 40 % do preço é lucro), arredondado para cima ao cêntimo. */
export const minPrice = (cost: number, margin: number) => Math.ceil((cost / (1 - margin)) * 100 - 1e-9) / 100

export type Use = { f: number; g: number }
const total = (uses: Use[]) => uses.reduce((n, u) => n + u.g, 0)

/** €/kg de uma peça ou impressão: média das cores pelos gramas; sem lista de cores, o do filamento. */
export function rowPrice(uses: Use[] | undefined, filamentId: number | null | undefined, spools: Spool[]) {
  const g = uses?.length ? total(uses) : 0
  return g ? uses!.reduce((n, u) => n + u.g * kgPrice(u.f, spools), 0) / g : kgPrice(filamentId, spools)
}

export const scale = (uses: Use[], n: number) => uses.map(u => ({ f: u.f, g: u.g * n }))

/** Converte as linhas do formulário; null se alguma estiver incompleta. Aceita vírgula decimal. */
export function parseUses(rows: { f: string; g: string }[]) {
  const uses = rows.map(r => ({ f: Number(r.f), g: Number(r.g.replace(',', '.')) }))
  return uses.length && uses.every(u => u.f > 0 && u.g > 0) ? { uses, grams: total(uses), main: uses[0].f } : null
}

/** Quantas peças dá para fazer com o filamento que há (null = produto sem filamento definido). */
export function canMake(p: { uses?: Use[]; grams: number | null; default_filament_id: number | null }, spools: { id: number; stock_g: number }[]) {
  const need = new Map<number, number>()
  for (const u of p.uses?.length ? p.uses : p.default_filament_id && p.grams ? [{ f: p.default_filament_id, g: p.grams }] : []) need.set(u.f, (need.get(u.f) ?? 0) + u.g)
  if (!need.size) return null
  return Math.max(0, Math.min(...[...need].map(([f, g]) => Math.floor((spools.find(x => x.id === f)?.stock_g ?? 0) / g))))
}

/** Aceita vírgula decimal ("1,5") e pontos de milhares antes da vírgula ("1.200,50"). Campo vazio = NaN. */
export const num = (v: FormDataEntryValue | null) => (v === null || v === '' ? NaN : Number(String(v).replace(/\.(?=.*,)/g, '').replace(',', '.')))
