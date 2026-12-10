import assert from 'node:assert/strict'
import { byWeekday, gramsBySpool, payback, paybackBy, splitFees } from '../src/stats.ts'

const people = [{ id: 'm', name: 'M' }, { id: 'l', name: 'L' }]
const eq = (paid_by: string, amount: number) => ({ category: 'equipamento', amount, spent_at: '2026-01-01', paid_by })
const sale = (unit_price: number) => ({ product_id: 1, quantity: 1, unit_price, fees: 0, paid: true, sold_at: '2026-01-02' })
const exps = [eq('m', 200), eq('l', 200), { category: 'filamento', amount: 20, spent_at: '2026-01-01', paid_by: 'm' }]

// lucro 120 − 20 = 100 → geral 100 de 400; cada um 50 de 200
assert.equal(payback([sale(120)], exps).recovered, 100)
assert.deepEqual(paybackBy([sale(120)], exps, people).map(p => [p.invested, p.recovered]), [[200, 50], [200, 50]])
// prejuízo não fica negativo; lucro a mais fica no teto
assert.equal(paybackBy([], exps, people)[0].recovered, 0)
assert.equal(paybackBy([sale(2000)], exps, people)[1].recovered, 200)

// séries: semana começa à segunda; equipamento fora; lucro acumulado
import { series, salesBy } from '../src/stats.ts'
const at = (iso: string, unit_price: number, product_id = 1) => ({ product_id, quantity: 1, unit_price, fees: 0, paid: true, sold_at: iso })
const now = new Date(2026, 11, 9) // quarta, 9 dez
const w = series([at('2026-12-01T12:00', 10), at('2026-12-08T12:00', 5)], [eq('m', 400), { category: 'filamento', amount: 4, spent_at: '2026-12-09T08:00', paid_by: 'm' }], new Date(2026, 11, 1), 'week', new Date(2026, 11, 9, 20))
assert.deepEqual(w.map(o => [o.start.getDate(), o.revenue, o.spent, o.profit]), [[30, 10, 0, 10], [7, 5, 4, 11]])
assert.equal(series([], [], new Date(2026, 11, 1), 'day', now).length, 9)
assert.deepEqual(salesBy([at('2026-12-01', 3, 2), at('2026-12-02', 10, 1), at('2026-12-03', 4, 2)], s => s.product_id), [[1, { qty: 1, revenue: 10 }], [2, { qty: 2, revenue: 7 }]])

// acerto 50/50: lucro 14 − 12 = 2 → 1 para cada
import { settle } from '../src/stats.ts'
const sold = (received_by: string, unit_price: number, paid = true) => ({ product_id: 1, quantity: 1, unit_price, fees: 1, paid, sold_at: '2026-12-01', received_by })
const st2 = settle([sold('m', 15), sold('l', 50, false)], [{ category: 'portes', amount: 12, spent_at: '2026-12-01', paid_by: 'l' }], people)
// M recebeu 14 e não pagou nada: tem 14, devia ter 1 → deve 13. L pagou 12: devia ter 1 → recebe 13.
assert.deepEqual(st2.map(p => [p.id, p.received, p.paid, p.balance]), [['m', 14, 0, 13], ['l', 0, 12, -13]])
assert.equal(st2.reduce((n, p) => n + p.balance, 0), 0) // o que um deve é o que o outro recebe
// equipamento 200 cada e nada vendido: ninguém deve nada
assert.ok(settle([], exps.filter(e => e.category === 'equipamento'), people).every(p => p.balance === 0))
assert.deepEqual(settle([], [], []), [])

// custo da peça, lucro da venda e peças a imprimir
import { pieceCost, saleProfit, toPrint } from '../src/stats.ts'
const cs = { energy_eur_kwh: 0.2, printer_watts: 100 }
const vaso = { id: 1, name: 'Vaso', grams: 100, print_minutes: 120, packaging_eur: 0.5, default_filament_id: 1 }
// 0,1 kg × 20 € + 2 h × 0,1 kW × 0,2 € + 0,5 € = 2 + 0,04 + 0,5
assert.equal(pieceCost(vaso, [{ id: 1, eur_per_kg: 20 }], cs)!.toFixed(2), '2.54')
assert.equal(pieceCost({ ...vaso, grams: null }, [], cs), null)
assert.equal(saleProfit({ quantity: 2, unit_price: 10, fees: 1 }, 2.54)!.toFixed(2), '13.92')
assert.equal(saleProfit({ quantity: 2, unit_price: 10, fees: 1 }, null), null)
// stock já com a venda descontada: 5 prontas − 3 = 2 (nada a imprimir); 1 − 3 = −2 (2); −5 com outras por preparar (só as 3 desta)
assert.deepEqual([toPrint(3, 2), toPrint(3, -2), toPrint(3, -5), toPrint(1, 0)], [0, 2, 3, 0])

// repor filamento: da impressão mais recente para trás, só as boas do produto
import { giveBack } from '../src/stats.ts'
const pr = (id: number, product_id: number, quantity: number, printed_at: string, success = true) => ({ id, product_id, quantity, success, printed_at })
const prs = [pr(1, 7, 10, '2026-12-03'), pr(2, 7, 2, '2026-12-08'), pr(3, 7, 5, '2026-12-09', false), pr(4, 8, 3, '2026-12-09')]
assert.deepEqual(giveBack(prs, 7, 1).ops.map(o => [o.print.id, o.keep]), [[2, 1]])
assert.deepEqual(giveBack(prs, 7, 4).ops.map(o => [o.print.id, o.keep]), [[2, 0], [1, 8]])
assert.equal(giveBack(prs, 7, 15).missing, 3)
assert.equal(giveBack(prs, 9, 2).missing, 2)

// dia da semana: 2026-12-07 é segunda, 2026-12-13 domingo
const wd = byWeekday([{ ...sale(10), sold_at: '2026-12-07T12:00:00' }, { ...sale(5), quantity: 2, sold_at: '2026-12-13T12:00:00' }])
assert.deepEqual([wd[0], wd[6]], [{ qty: 1, revenue: 10 }, { qty: 2, revenue: 10 }])
// filamento por rolo: multicor por cor, antiga para filament_id
assert.deepEqual(gramsBySpool([{ grams: 30, filament_id: 1, uses: [{ f: 1, g: 10 }, { f: 2, g: 20 }] }, { grams: 5, filament_id: 1 }]), [[2, 20], [1, 15]])
// datas com fusos escritos de formas diferentes: ordena pelo instante, não pelo texto
const tz = [{ id: 1, product_id: 7, quantity: 1, success: true, printed_at: '2026-12-08T23:30:00-02:00' }, { id: 2, product_id: 7, quantity: 1, success: true, printed_at: '2026-12-09T00:30:00Z' }]
assert.deepEqual(giveBack(tz, 7, 1).ops.map(o => o.print.id), [1])

// taxas do lote: à proporção do valor, soma sempre o total ao cêntimo
assert.deepEqual(splitFees(3, [10, 20]), [1, 2])
assert.deepEqual(splitFees(1, [1, 1, 1]), [0.33, 0.33, 0.34])
assert.deepEqual(splitFees(2, [0, 0]), [1, 1])

// fases da venda, lucro estimado vs atual, tempo médio e código do pedido
import { avgDaysToDone, phaseOf, profitSplit, saleCode } from '../src/stats.ts'
const ph = (prepared_at: string | null, shipped_at: string | null = null, done_at: string | null = null) => ({ product_id: 1, quantity: 1, unit_price: 10, fees: 0, sold_at: '2026-12-01T12:00', prepared_at, shipped_at, done_at })
assert.deepEqual([ph(null), ph('x'), ph('x', 'x'), ph('x', 'x', 'x')].map(phaseOf), ['imprimir', 'enviar', 'enviado', 'concluido'])
assert.deepEqual(profitSplit([ph(null), ph('x', 'x', '2026-12-04T12:00')], () => 4), { estimated: 12, current: 6 })
assert.deepEqual(profitSplit([ph(null)], () => null), { estimated: 0, current: 0 })
assert.equal(avgDaysToDone([ph('x', 'x', '2026-12-04T12:00'), ph('x', 'x', '2026-12-02T12:00'), ph(null)]), 2)
assert.equal(avgDaysToDone([ph(null)]), null)
assert.equal(saleCode('Vinted', 'Alex', 'SO', 12), 'VA-SO-0012')
assert.equal(saleCode('Em mão', 'Bia Costa', 'SW', 3), 'EB-SW-0003')

// filamento para as peças em falta: só stock negativo; multicor por cor; sem dados → unknown
import { filamentNeeded } from '../src/stats.ts'
const fn = filamentNeeded([
  { id: 1, grams: 43, default_filament_id: 7 },
  { id: 2, grams: 59, default_filament_id: 7, uses: [{ f: 7, g: 50 }, { f: 8, g: 9 }] },
  { id: 3, grams: null, default_filament_id: 7 },
  { id: 4, grams: 10, default_filament_id: 7 },
], new Map([[1, -2], [2, -1], [3, -1], [4, 3]]))
assert.deepEqual([...fn.need], [[7, 136], [8, 9]])
assert.deepEqual(fn.unknown, [3])

// calendário: dias úteis, prazo da Vinted e acontecimentos por dia
import { addBusinessDays, calendarEvents, dayKeyOf, shipBy } from '../src/stats.ts'
assert.equal(dayKeyOf(addBusinessDays('2026-12-10T15:00', 5)), '2026-12-17') // quinta + 5 úteis = quinta seguinte
assert.equal(dayKeyOf(addBusinessDays('2026-12-12T10:00', 5)), '2026-12-18') // sábado → sexta seguinte
assert.equal(dayKeyOf(addBusinessDays('2026-12-11T10:00', 1)), '2026-12-14') // sexta + 1 = segunda
assert.equal(dayKeyOf(addBusinessDays('2026-12-04T10:00', 2)), '2026-12-09') // salta o fim de semana e o dia 8
assert.equal(dayKeyOf(addBusinessDays('2026-04-02T10:00', 1)), '2026-04-06') // Sexta-feira Santa (Páscoa a 5/4/2026)
assert.equal(dayKeyOf(addBusinessDays('2027-05-26T10:00', 1)), '2027-05-28') // Corpo de Deus 27/5/2027
assert.equal(dayKeyOf(addBusinessDays('2026-12-31T10:00', 1)), '2027-01-04') // Ano Novo
assert.equal(shipBy({ channel: 'Feira', sold_at: '2026-12-10T12:00' }), null)
const cal = (id: number, o: object) => ({ id, channel: 'Vinted', sold_at: '2026-12-01T12:00', paid: true, prepared_at: null, shipped_at: null, done_at: null, ...o })
const ev = calendarEvents([cal(1, {}), cal(2, { sold_at: '2026-12-09T12:00' }), cal(3, { prepared_at: 'x', shipped_at: '2026-12-03T12:00', paid: false })], new Date(2026, 11, 10, 9))
assert.deepEqual(ev.get('2026-12-09')!.map(e => [e.kind, e.sale.id]), [['atrasado', 1], ['venda', 2]])
assert.deepEqual(ev.get('2026-12-16')!.map(e => [e.kind, e.sale.id]), [['prazo', 2]])
assert.deepEqual(ev.get('2026-12-03')!.map(e => [e.kind, e.sale.id]), [['receber', 3]])
assert.equal(ev.get('2026-12-01')!.filter(e => e.kind === 'venda').length, 2) // 1 e 3 vendidas nesse dia

// consumo de filamento: gramas por semana e total semanal
import { filamentUse } from '../src/stats.ts'
const usePr = (printed_at: string, grams: number) => ({ printed_at, grams, filament_id: 7 })
const useNow = new Date('2026-12-10T12:00')
const use = filamentUse([usePr('2026-11-12T12:00', 300), usePr('2026-12-09T12:00', 100), usePr('2026-01-01T12:00', 999)], useNow)
assert.equal(use.rate.get(7), 50) // 400 g em 8 semanas; a de janeiro fica fora
assert.equal(use.weeks.length, 8)
assert.equal(use.weeks[7].grams, 100)
assert.equal(use.weeks[3].grams, 300)
assert.equal(filamentUse([usePr('2026-12-01T12:00', 100)], useNow).rate.size, 0) // 9 dias de histórico: sem previsão
assert.equal(filamentUse([usePr('2026-11-26T12:00', 100)], useNow).rate.get(7), 50) // 2 semanas
assert.equal(filamentUse([], useNow).rate.size, 0)
// comparar preços: por kg, e oferta sem cores aparece em todas
import { offersFor } from '../src/stats.ts'
const offer = (store: string, price: number, kg: number, colors: string[] | null) => ({ store, price, kg, colors, material: 'PLA', product: '', confirmed: true, url: '' })
const shop = [offer('um', 12, 1, null), offer('pack', 33, 3, null), offer('azul', 10, 1, ['Azul'])]
assert.deepEqual(offersFor(shop, 'PLA', '').map(o => o.store), ['azul', 'pack', 'um'])
assert.deepEqual(offersFor(shop, 'PLA', 'Preto').map(o => o.store), ['pack', 'um'])
assert.deepEqual(offersFor(shop, 'PETG', ''), [])

// gastos por mês (6 meses, atravessa o ano) e gasto por peça sem o equipamento
import { monthlySpend, spendPerPiece } from '../src/stats.ts'
const gasto = (spent_at: string, amount: number, category = 'outro') => ({ spent_at, amount, category })
const gastos = [gasto('2027-01-31T23:00', 5), gasto('2027-01-02T12:00', 8), gasto('2026-12-15T12:00', 100, 'equipamento'), gasto('2026-07-01T12:00', 999)]
const meses = monthlySpend(gastos, new Date('2027-01-31T23:30'))
assert.deepEqual(meses.map(m => m.total), [0, 0, 0, 0, 100, 13])
assert.equal(meses[5].biggest?.amount, 8)
assert.equal(meses[0].biggest, undefined)
assert.equal(spendPerPiece(gastos.slice(0, 3), [{ quantity: 3 }, { quantity: 1 }]), 13 / 4)
assert.equal(spendPerPiece(gastos, []), null)

// cores de um produto: multicor conta cada cor (sem repetir); uses manda sobre o filamento habitual
import { productColors } from '../src/stats.ts'
const rolos = [{ id: 1, name: 'PLA Basic Preto' }, { id: 2, name: 'PLA Basic Azul' }, { id: 3, name: 'PLA Basic Preto' }, { id: 4, name: 'PETG HF Branco' }]
assert.deepEqual(productColors({ default_filament_id: 1 }, rolos), ['Preto'])
assert.deepEqual(productColors({ default_filament_id: 4, uses: [{ f: 2, g: 5 }, { f: 1, g: 5 }, { f: 3, g: 1 }] }, rolos), ['Azul', 'Preto'])
assert.deepEqual(productColors({ default_filament_id: 4 }, rolos), ['PETG HF Branco'])
assert.deepEqual(productColors({ default_filament_id: null, uses: [] }, rolos), [])
assert.deepEqual(productColors({ default_filament_id: 99 }, rolos), [])

// produtos por tempo de impressão: limites 120 e 240 min, do mais rápido ao mais lento, sem grupos vazios
import { byPrintTime } from '../src/stats.ts'
const peca = (name: string, print_minutes: number | null) => ({ name, print_minutes })
const grupos = (ps: ReturnType<typeof peca>[]) => byPrintTime(ps).map(([g, l]) => [g, l.map(p => p.name)])
assert.deepEqual(grupos([peca('g', 241), peca('f', 240), peca('e', 121), peca('d', 120), peca('c', 25), peca('b', null), peca('a', 25)]),
  [['rapido', ['a', 'c', 'd']], ['medio', ['e', 'f']], ['demorado', ['g']], ['sem', ['b']]])
assert.deepEqual(grupos([peca('x', 300)]), [['demorado', ['x']]])
assert.deepEqual(grupos([]), [])

// comparar preços por quantidade: pacotes inteiros, reordena pelo total; e o €/kg que temos na estante
import { rankOffers, shelfPrice } from '../src/stats.ts'
const lojas = [offer('um', 12, 1, null), offer('tres', 33, 3, null)]
assert.deepEqual(rankOffers(lojas, 1).map(r => [r.offer.store, r.packs, r.kg, r.total]), [['um', 1, 1, 12], ['tres', 1, 3, 33]])
assert.deepEqual(rankOffers(lojas, 4).map(r => [r.offer.store, r.packs, r.kg, r.total]), [['um', 4, 4, 48], ['tres', 2, 6, 66]])
assert.deepEqual(rankOffers([offer('um', 11, 1, null), offer('tres', 33, 3, null)], 2).map(r => r.offer.store), ['um', 'tres'])
assert.deepEqual(rankOffers([offer('um', 11, 1, null), offer('tres', 33, 3, null)], 3).map(r => r.total), [33, 33])
assert.equal(rankOffers([offer('x', 10.99, 1, null)], 10)[0].total, 109.9)
const estante = [{ name: 'PLA Basic Preto', material: 'PLA', eur_per_kg: 20 }, { name: 'PLA Basic Preto', material: 'PLA', eur_per_kg: 10 }, { name: 'PLA Basic Azul', material: 'PLA', eur_per_kg: 30 }, { name: 'PLA Basic Verde', material: 'PLA', eur_per_kg: 0 }]
assert.equal(shelfPrice(estante, 'PLA', 'Preto'), 15)
assert.equal(shelfPrice(estante, 'PLA', ''), 20)
assert.equal(shelfPrice(estante, 'PLA', 'Verde'), null)
assert.equal(shelfPrice(estante, 'PETG', ''), null)

// aviso de envio: prazo nos próximos 3 dias
import { shipSoon } from '../src/stats.ts'
const soonSale = (sold_at: string, shipped_at: string | null = null) => ({ channel: 'Vinted', sold_at, shipped_at })
// prazos: vendida 2/12 → 10/12; 3/12 → 11/12; 4/12 → 14/12 (o dia 8 é feriado); 1/12 → 9/12
const soonList = [soonSale('2026-12-04T12:00'), soonSale('2026-12-03T12:00'), soonSale('2026-12-02T12:00'), soonSale('2026-12-01T12:00'), soonSale('2026-12-03T12:00', 'x')]
const soonOn = (day: string) => shipSoon(soonList, new Date(`${day}T18:00`)).map(x => [x.sale.sold_at.slice(8, 10), x.days])
assert.deepEqual(soonOn('2026-12-10'), [['02', 0], ['03', 1]]) // a de 4/12 ainda está a 4 dias; a de 1/12 está atrasada
assert.deepEqual(soonOn('2026-12-11'), [['03', 0], ['04', 3]])

// QR do envio: apaga-se 1 dia depois de concluída
import { expiredQr } from '../src/stats.ts'
const qrSale = (id: number, done_at: string | null, lot: string | null = null, qr: string | null = 'a.jpg') => ({ id, done_at, lot, qr })
const gone = expiredQr([qrSale(1, '2026-12-08T12:00'), qrSale(2, '2026-12-10T09:00'), qrSale(3, null), qrSale(4, '2026-12-01T12:00', null, null),
  qrSale(5, '2026-12-01T12:00', 'L'), qrSale(6, null, 'L', null), qrSale(7, '2026-12-01T12:00', 'M'), qrSale(8, '2026-12-02T12:00', 'M', null)], new Date('2026-12-10T12:00'))
assert.deepEqual(gone.map(x => x.id), [1, 7])
