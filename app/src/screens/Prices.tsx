import { useState, type CSSProperties, type FormEvent } from 'react'
import { ExternalLink, ShoppingBag, TrendingDown, TrendingUp, Trophy, TriangleAlert } from 'lucide-react'
import { eur, num, save, type Filament } from '../db'
import { toast } from '../toast'
import { supabase } from '../supabase'
import { offersFor, rankOffers, shelfPrice, spoolColor, type Offer } from '../stats'
import { Sheet } from '../ui'
import { colorOf } from './Filaments'
import precos from '../precos.json'

const offers: Offer[] = precos.offers
// a cor é da posição no ranking: dourado e azul (em index.css, .p1 e .p2), vermelho no 3º e daí para baixo cada vez mais escuro, até ao bordô
const redFor = (i: number, n: number) => `color-mix(in srgb, #4A0306 ${n > 4 ? ((i - 3) / (n - 4)) * 100 : 0}%, #9A0000)`
const QUANTITIES = [1, 2, 4, 10]
const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, 'pt'))

/** Preços de filamento nas lojas (precos.json: aqui só um exemplo, preencher com as lojas que usar), da compra mais barata para a quantidade escolhida.
 *  "Comprei" só lança o gasto; o estoque não muda. */
export default function Prices({ filaments }: { filaments: Filament[] }) {
  const materials = uniq(offers.map(o => o.material))
  const [material, setMaterial] = useState(materials[0] ?? '')
  const [color, setColor] = useState('') // '' = todas
  const [kg, setKg] = useState(1)
  const [onlySure, setOnlySure] = useState(false)
  const [buying, setBuying] = useState<ReturnType<typeof rankOffers>[number] | null>(null)
  const [busy, setBusy] = useState(false)
  // as nossas cores ("PLA Basic Azul" → "Azul") e as que as lojas listam
  const colors = uniq([
    ...filaments.filter(f => f.material === material).map(f => spoolColor(f.name, material)),
    ...offers.filter(o => o.material === material).flatMap(o => o.colors ?? []),
  ])
  const list = rankOffers(offersFor(offers, material, color).filter(o => !onlySure || o.confirmed), kg)
  const min = list[0]?.total ?? 0, max = list.at(-1)?.total ?? 0 // a lista já vem da mais barata para a mais cara
  const ours = shelfPrice(filaments, material, color)

  async function buy(e: FormEvent<HTMLFormElement>, { offer: o, packs }: { offer: Offer; packs: number }) {
    e.preventDefault()
    const amount = num(new FormData(e.currentTarget).get('amount'))
    if (!(amount > 0)) return toast('Informe um valor maior que zero.', 'error')
    if (busy) return
    setBusy(true)
    const { data, error } = await supabase.from('expenses').insert({ category: 'filamento', amount, description: `${packs > 1 ? `${packs}× ` : ''}${o.product} (${o.store})` }).select('id').single()
    setBusy(false)
    if (error) return toast(error.message, 'error')
    setBuying(null)
    toast(`Gasto de ${eur(amount)} registrado`, 'ok', { label: 'Desfazer', run: () => save(supabase.from('expenses').delete().eq('id', data.id), 'Gasto excluído') })
  }

  return (
    <section className="group-wrap pc">
      <div className="pc-head">
        <h2 className="group-title">Comparar preços</h2>
        <small className="pc-date">preços de {new Date(`${precos.checked}T12:00`).toLocaleDateString('pt-BR')}</small>
      </div>
      {materials.length > 1 && (
        <div className="segmented" role="radiogroup" aria-label="Material">
          {materials.map(m => <button key={m} type="button" role="radio" aria-checked={m === material} className={m === material ? 'on' : ''} onClick={() => { setMaterial(m); setColor('') }}>{m}</button>)}
        </div>
      )}
      <div className="pc-colors" role="radiogroup" aria-label="Cor">
        {['', ...colors].map(c => (
          <button key={c} type="button" role="radio" aria-checked={c === color} className="pc-color" onClick={() => setColor(c)}>
            <i style={c ? { background: colorOf(c) } : undefined} className={c ? '' : 'all'} aria-hidden />{c || 'Todas'}
          </button>
        ))}
      </div>
      <div className="pc-controls">
        <div className="segmented" role="radiogroup" aria-label="Quantidade">
          {QUANTITIES.map(n => <button key={n} type="button" role="radio" aria-checked={n === kg} className={n === kg ? 'on' : ''} onClick={() => setKg(n)}>{n} kg</button>)}
        </div>
        <label className="toggle"><input type="checkbox" checked={onlySure} onChange={e => setOnlySure(e.target.checked)} /> <span>Só preços confirmados</span></label>
      </div>
      {ours !== null && <p className="pc-ours">{color ? `O teu ${color.toLowerCase()}` : 'O teu filamento'} custa em média <b>{eur(ours)}/kg</b></p>}
      {list.length === 0 && <p className="group pc-none">Nenhuma oferta com preço confirmado para esta cor.</p>}
      <ol className="pc-grid" key={`${material} ${color} ${kg} ${onlySure}`}>
        {list.map((r, i) => {
          const o = r.offer, best = r.total - min < 0.005, perKg = o.price / o.kg
          const vsOurs = ours === null ? 0 : ours - perKg
          return (
            <li key={`${o.store} ${o.product}`} className={`pc-card p${i + 1} ${best ? 'best' : ''}`} style={{ ...(i > 2 && { '--s': redFor(i, list.length) }), '--i': i } as CSSProperties}>
              <div className="pc-band">
                <span className="pc-rank">{i + 1}º</span>
                <span className="pc-store"><strong>{o.store}</strong><small>{o.product}</small></span>
                {best && <span className="pc-badge"><Trophy size={14} aria-hidden /> mais barato</span>}
              </div>
              <div className="pc-body">
                <p className="pc-price"><b>{eur(r.total)}</b> por {r.kg} kg</p>
                <p className="pc-detail">{eur(perKg)}/kg{r.packs > 1 ? ` · ${r.packs} pacotes de ${o.kg} kg` : ''}{r.kg > kg ? ` · sobram ${r.kg - kg} kg` : ''}</p>
                <div className="pc-bar" aria-hidden><span style={{ width: `${(r.total / (max || 1)) * 100}%` }} /></div>
                <p className="pc-save">{max - min < 0.005 ? 'o melhor preço'
                  : max - r.total < 0.005 ? <>a mais cara: +{eur(r.total - min)} que a mais barata</>
                    : <>poupa <b>{eur(max - r.total)}</b> face à mais cara</>}</p>
                {ours !== null && Math.abs(vsOurs) >= 0.005 && (
                  <p className="pc-vs">{vsOurs > 0 ? <TrendingDown size={16} aria-hidden /> : <TrendingUp size={16} aria-hidden />} {eur(Math.abs(vsOurs))}/kg mais {vsOurs > 0 ? 'barato' : 'caro'} que o teu</p>
                )}
                {((color && !o.colors) || !o.confirmed) && (
                  <p className="pc-doubts">
                    {!o.confirmed && <span><TriangleAlert size={13} aria-hidden /> preço a confirmar</span>}
                    {color && !o.colors && <span><TriangleAlert size={13} aria-hidden /> confirmar cor na loja</span>}
                  </p>
                )}
                <div className="pc-actions">
                  <a className="pc-see" href={o.url} target="_blank" rel="noreferrer" aria-label={`Ver ${o.product} na ${o.store}`}>Ver na loja <ExternalLink size={15} aria-hidden /></a>
                  <button className="pc-buy" onClick={() => setBuying(r)}><ShoppingBag size={15} aria-hidden /> Comprei</button>
                </div>
              </div>
            </li>
          )
        })}
      </ol>

      {buying && (
        <Sheet title="Comprei" onClose={() => setBuying(null)}>
          <form className="form" onSubmit={e => buy(e, buying)}>
            <p><strong>{buying.packs > 1 ? `${buying.packs}× ` : ''}{buying.offer.product}</strong> · {buying.offer.store}</p>
            <label className="field">Valor pago, com frete €<input name="amount" inputMode="decimal" defaultValue={buying.total.toFixed(2).replace('.', ',')} required autoComplete="off" /></label>
            <small className="hint">Só lança o gasto, o estoque não muda. Não use também “Comprei mais” no rolo: o gasto ficaria em dobro.</small>
            <button className="primary" disabled={busy}>{busy ? 'Registrando…' : 'Registrar gasto'}</button>
          </form>
        </Sheet>
      )}
    </section>
  )
}
