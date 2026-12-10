// Só em desenvolvimento (npm run dev, abrir com ?demo): dados falsos em memória para ver os ecrãs sem login.
import type { createClient } from '@supabase/supabase-js'

type Row = Record<string, unknown> & { id: number | string }
const now = Date.now(), d = (days: number) => new Date(now - days * 864e5).toISOString()
const db: Record<string, Row[]> = {
  settings: [{ id: 1, energy_eur_kwh: 0.2, printer_watts: 100, mode: 'stock', target_margin: 0.4, low_stock_g: 200, energy_estimated: true }],
  profiles: [{ id: 'a', name: 'Alex' }, { id: 'b', name: 'Bia' }],
  filaments: [
    { id: 1, name: 'PLA Basic Preto', material: 'PLA', eur_per_kg: 19.99, stock_g: 640 },
    { id: 2, name: 'PLA Basic Branco', material: 'PLA', eur_per_kg: 19.99, stock_g: 150 },
    { id: 3, name: 'PLA Basic Laranja', material: 'PLA', eur_per_kg: 19.99, stock_g: 1000 },
  ],
  products: [
    { id: 1, name: 'Vaso espiral', grams: 85, print_minutes: 190, sale_price: 14, packaging_eur: 0.3, packaging_id: 1, default_filament_id: 3, makerworld_url: 'https://makerworld.com', active: true, folder: 'Casa', albums: {} },
    { id: 2, name: 'Suporte de auscultadores', grams: 120, print_minutes: 260, sale_price: 18, packaging_eur: 0.3, packaging_id: 1, default_filament_id: 1, makerworld_url: null, active: true, folder: 'Casa', albums: {} },
    { id: 3, name: 'Porta-chaves com nome', grams: 9, print_minutes: 25, sale_price: 4, packaging_eur: 0.1, packaging_id: 2, default_filament_id: 2, makerworld_url: null, active: true, folder: 'Porta-chaves', albums: {} },
    { id: 4, name: 'Pikachu glasses holder no supports snap fit', grams: null, print_minutes: null, sale_price: null, packaging_eur: 0, default_filament_id: null, makerworld_url: 'https://makerworld.com/pt/models/2547928-pikachu-glasses-holder-no-supports-snap-fit', active: true, folder: 'Pokémon', albums: {} },
  ],
  packagings: [{ id: 1, name: 'Caixa pequena', eur_each: 0.3, stock: 20 }, { id: 2, name: 'Saco', eur_each: 0.1, stock: 3 }],
  prints: [
    { id: 1, product_id: 1, filament_id: 3, quantity: 2, grams: 170, minutes: 380, success: true, printed_at: d(6) },
    { id: 2, product_id: 2, filament_id: 1, quantity: 1, grams: 60, minutes: 120, success: false, printed_at: d(3) },
    { id: 3, product_id: 3, filament_id: 2, quantity: 10, grams: 90, minutes: 250, success: true, printed_at: d(1) },
  ],
  sales: [
    { id: 1, product_id: 1, quantity: 1, unit_price: 14, fees: 0, customer: 'Ana', channel: 'Vinted', paid: true, sold_at: d(5), received_by: 'a', prepared_at: d(5), shipped_at: d(4), done_at: d(2) },
    { id: 2, product_id: 3, quantity: 4, unit_price: 4, fees: 1.5, customer: 'Rui', channel: 'Feira', paid: false, sold_at: d(1), received_by: 'b', prepared_at: null },
  ],
  ideas: [{ id: 1, name: 'Suporte de fones', url: 'https://makerworld.com/en/models/1', created_by: 'a', created_at: d(1) }],
  notes: [{ id: 1, body: 'Comprar mais envelopes', due: new Date().toLocaleDateString('en-CA'), done: false, created_by: 'a', created_at: d(1) }],
  expenses: [
    { id: 1, category: 'equipamento', description: 'A1 Combo (metade)', amount: 200, spent_at: d(20), paid_by: 'a' },
    { id: 4, category: 'equipamento', description: 'A1 Combo (metade)', amount: 200, spent_at: d(20), paid_by: 'b' },
    { id: 2, category: 'embalagem', description: 'Caixas e fita', amount: 12.5, spent_at: d(9), paid_by: 'b' },
    { id: 3, category: 'portes', description: 'CTT', amount: 4.2, spent_at: d(2), paid_by: 'b' },
  ],
}

function query(table: string) {
  let op: 'select' | 'insert' | 'update' | 'delete' = 'select', payload: Row | Row[] = { id: 0 }, match: [string, unknown] | null = null
  const run = () => {
    const rows = (db[table] ??= [])
    if (op === 'select') return { data: [...rows].sort((a, b) => (a.id < b.id ? 1 : -1)), error: null }
    let added: Row | null = null // a última inserida, para o .select().single()
    if (op === 'insert') for (const one of [payload].flat()) {
      const id = Math.max(0, ...rows.map(r => Number(r.id))) + 1
      const row: Row = { channel: 'Vinted', received_by: 'a', paid: false, prepared_at: null, fees: 0, active: true, success: true, printed_at: new Date().toISOString(), sold_at: new Date().toISOString(), spent_at: new Date().toISOString(), ...one, id }
      rows.push(added = row)
      if (table === 'prints') {
        const uses = (row.uses as { f: number; g: number }[] | undefined)?.length ? row.uses as { f: number; g: number }[] : [{ f: row.filament_id, g: row.grams }]
        for (const u of uses) { const f = db.filaments.find(x => x.id === u.f); if (f) f.stock_g = Number(f.stock_g) - Number(u.g) }
      }
      const pk = table === 'sales' && db.packagings.find(x => x.id === row.packaging_id)
      if (pk) pk.stock = Number(pk.stock) - 1 // como o trigger da 021: uma embalagem por venda
    }
    if (op === 'insert') return { data: added, error: null }
    const hit = rows.filter(r => match && r[match[0]] === match[1])
    const set = payload as Row // update recebe sempre um objeto
    if (op === 'update') hit.forEach(r => {
      // como o trigger da 021: trocar de embalagem repõe a antiga e desconta a nova (uma por venda)
      if (table === 'sales' && 'packaging_id' in set && set.packaging_id !== r.packaging_id) {
        const old = db.packagings.find(x => x.id === r.packaging_id), now = db.packagings.find(x => x.id === set.packaging_id)
        if (old) old.stock = Number(old.stock) + 1
        if (now) now.stock = Number(now.stock) - 1
      }
      Object.assign(r, set)
    })
    if (op === 'delete') db[table] = rows.filter(r => !hit.includes(r))
    return { data: null, error: null }
  }
  const q = {
    select: () => q, order: () => q, single: () => q,
    insert: (r: Row | Row[]) => ((op = 'insert'), (payload = r), q),
    update: (r: Row) => ((op = 'update'), (payload = r), q),
    delete: () => ((op = 'delete'), q),
    eq: (k: string, v: unknown) => ((match = [k, v]), q),
    then: (ok: (r: ReturnType<typeof run>) => unknown) => new Promise(r => setTimeout(r, 250)).then(() => ok(run())),
  }
  return q
}

const session = { user: { id: 'a' } }
const files = new Map<string, string>()
export const demoClient = () => ({
  from: query,
  channel: () => { const c = { on: () => c, subscribe: () => c }; return c },
  removeChannel: () => {},
  // as imagens ficam só na memória, para se poderem ver na demo
  storage: { from: () => ({
    upload: (path: string, blob: Blob) => { files.set(path, URL.createObjectURL(blob)); return Promise.resolve({ error: null }) },
    remove: () => Promise.resolve({ error: null }),
    createSignedUrl: (path: string) => Promise.resolve({ data: files.has(path) ? { signedUrl: files.get(path)! } : null, error: null }),
  }) },
  rpc: (fn: string, a: { p_filament: number; p_grams: number; p_packaging: number; p_units: number }) => {
    const f = fn === 'buy_packaging' ? db.packagings.find(x => x.id === a.p_packaging) : db.filaments.find(x => x.id === a.p_filament)
    if (f && fn === 'buy_packaging') f.stock = Number(f.stock) + a.p_units
    else if (f) f.stock_g = Number(f.stock_g) + a.p_grams
    return Promise.resolve({ data: null, error: null })
  },
  auth: {
    getSession: () => Promise.resolve({ data: { session } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithPassword: () => Promise.resolve({ error: null }),
    signOut: () => Promise.resolve({ error: null }),
  },
}) as unknown as ReturnType<typeof createClient>
