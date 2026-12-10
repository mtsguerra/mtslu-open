// Corre com: npm test (Node executa TypeScript direto)
import assert from 'node:assert/strict'
import { printCost, unitCost, kgPrice, missing, nameFromUrl } from '../src/cost.ts'

const s = { energy_eur_kwh: 0.2, printer_watts: 100 }
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`)

// 50 g a 20 €/kg = 1 €; 2 h × 0,1 kW × 0,20 €/kWh = 0,04 €; embalagem 0,50 €
const u = unitCost({ grams: 50, print_minutes: 120, packaging_eur: 0.5 }, 20, s)
near(u.filament, 1); near(u.energy, 0.04); near(u.total, 1.54)
near(printCost(0, 0, 20, s).total, 0)

const spools = [{ id: 1, eur_per_kg: 20 }, { id: 2, eur_per_kg: 30 }]
near(kgPrice(2, spools), 30)
near(kgPrice(null, spools), 25)
near(kgPrice(9, []), 0)

assert.deepEqual(missing({ grams: null, print_minutes: 0, sale_price: 0 }), ['gramas', 'tempo'])
assert.deepEqual(missing({ grams: 5, print_minutes: 10, sale_price: null }), ['preço'])
assert.equal(nameFromUrl('https://makerworld.com/pt/models/2547928-pikachu-glasses-holder-no-supports-snap-fit?from=search'), 'Pikachu glasses holder no supports snap fit')
assert.equal(nameFromUrl('https://example.com/x'), '')
console.log('cost: ok')

import { minPrice } from '../src/cost.ts'
import { payback, pieceStock, productMargins, since, toCsv, totals, byCategory } from '../src/stats.ts'

// custo 6 € com 40 % de margem sobre o preço → 10 €; arredonda para cima ao cêntimo
near(minPrice(6, 0.4), 10)
near(minPrice(1.54, 0.4), 2.57)

const sale = (o: object) => ({ product_id: 1, quantity: 1, unit_price: 10, fees: 0, paid: true, sold_at: new Date().toISOString(), ...o })
const exp = (o: object) => ({ category: 'outro', amount: 5, spent_at: new Date().toISOString(), paid_by: 'a', ...o })
const t = totals([sale({ quantity: 2, fees: 1 }), sale({ paid: false })], [exp({ amount: 4 })])
near(t.received, 19); near(t.pending, 10); near(t.profit, 15)

// equipamento não conta como custo operacional: 19 − 5 = 14 de lucro, de 100 investidos
const pb = payback([sale({ quantity: 2, fees: 1 })], [exp({ category: 'equipamento', amount: 100 }), exp({ amount: 5 })])
near(pb.invested, 100); near(pb.operating, 14); near(pb.recovered, 14)
near(payback([sale({ quantity: 20 })], [exp({ category: 'equipamento', amount: 100 })]).recovered, 100)

assert.deepEqual(byCategory([exp({ amount: 1 }), exp({ category: 'x', amount: 9 })]).map(c => c[0]), ['x', 'outro'])
assert.equal(since('all'), null)
assert.equal(since('year', new Date(2026, 5, 15))!.getMonth(), 0)
assert.equal(since('3m', new Date(2026, 0, 15))!.getFullYear(), 2025)

const st = pieceStock([{ product_id: 1, quantity: 5, success: true }, { product_id: 1, quantity: 3, success: false }], [{ product_id: 1, quantity: 2 }])
assert.equal(st.get(1), 3)

const pm = productMargins([sale({ quantity: 2 })], [{ id: 1, name: 'A', grams: 50, print_minutes: 120, packaging_eur: 0.5, default_filament_id: 1 }], [{ id: 1, eur_per_kg: 20 }], s)
near(pm[0].margin, 20 - 2 * 1.54)

assert.equal(toCsv([['a;b', 'c"d'], ['x', 1.5]]), '﻿"a;b";"c""d"\r\nx;1,5')
assert.equal(toCsv([['=HYPERLINK("x")', '-5', 'ok'], [-1.5]]), '﻿"\'=HYPERLINK(""x"")";\'-5;ok\r\n-1,5')
import { canMake, parseUses, rowPrice, scale } from '../src/cost.ts'
const two = [{ id: 1, eur_per_kg: 20, stock_g: 100 }, { id: 2, eur_per_kg: 40, stock_g: 25 }]
const uses = [{ f: 1, g: 30 }, { f: 2, g: 10 }]
near(rowPrice(uses, 1, two), 25); near(rowPrice([], 2, two), 40)
assert.equal(canMake({ uses, grams: 40, default_filament_id: 1 }, two), 2)
assert.equal(canMake({ grams: 40, default_filament_id: 1 }, two), 2)
assert.equal(canMake({ grams: 40, default_filament_id: null }, two), null)
assert.deepEqual(scale(uses, 2)[1], { f: 2, g: 20 })
assert.deepEqual(parseUses([{ f: '1', g: '1,5' }]), { uses: [{ f: 1, g: 1.5 }], grams: 1.5, main: 1 })
assert.equal(parseUses([{ f: '', g: '3' }]), null)
assert.equal(pieceStock([], [{ product_id: 1, quantity: 2 }], [{ id: 1, stock_adjust: 5 }]).get(1), 3)
console.log('stats: ok')
// produto sem gramas/tempo fica fora das margens
assert.equal(productMargins([sale({})], [{ id: 1, name: 'A', grams: null, print_minutes: null, packaging_eur: 0, default_filament_id: 1 }], [{ id: 1, eur_per_kg: 20 }], s).length, 0)

// números escritos à portuguesa
import { num } from '../src/cost.ts'
assert.equal(num('1,5'), 1.5)
assert.equal(num('1.200,50'), 1200.5)
assert.equal(num('1.5'), 1.5)
assert.equal(num('12'), 12)
assert.ok(Number.isNaN(num('')))
// slug só com traços ou com % solto não rebenta
assert.equal(nameFromUrl('/models/1---'), '')
assert.equal(nameFromUrl('/models/1-50%-off'), '50% off')
