import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { ArrowDownUp, ExternalLink, Heart, Hourglass, ImagePlus, Link2, Plus, Search, Timer, TriangleAlert, Turtle, Zap } from 'lucide-react'
import { isComplete, minPrice, missing, nameFromUrl, parseUses, rowPrice, unitCost } from '../cost'
import { day, eur, hm, num, save, thisMonth, useRows, type Filament, type Idea, type Packaging, type Print, type Product, type Profile, type Sale, type Settings } from '../db'
import { toast } from '../toast'
import { supabase } from '../supabase'
import ColorRows, { emptyRows } from '../ColorRows'
import { byPrintTime, pieceStock, productColors, type TimeGroup } from '../stats'
import { dropOld, fullUrl, shrink, storePic, type Pic } from '../photo'
import { Empty, Sheet, Skeleton } from '../ui'
import { colorOf, tint } from './Filaments'
import Ideas from './Ideas'
import type { CSSProperties } from 'react'

const NO_FOLDER = 'Sem pasta'
const NO_COLOR = 'Sem cor'
const TIMES: Record<TimeGroup, [typeof Zap, string, string]> = {
  rapido: [Zap, 'Rápidos', 'até 2h'], medio: [Timer, 'Médios', '2h a 4h'], demorado: [Turtle, 'Demorados', 'mais de 4h'], sem: [Hourglass, 'Sem tempo', ''],
}
// muda a galeria com os cartões a deslizar para o novo sítio (View Transitions); sem suporte ou com Reduzir movimento, muda logo
const glide = (fn: () => void) =>
  'startViewTransition' in document && !matchMedia('(prefers-reduced-motion: reduce)').matches ? document.startViewTransition(() => flushSync(fn)) : fn()

type Sort = 'tempo' | 'marca' | 'nome' | 'vendidos' | 'margem' | 'prontas' | 'recentes'
const SORTS: [Sort, string][] = [['tempo', 'Tempo'], ['marca', 'Marca'], ['nome', 'Nome'], ['vendidos', 'Mais vendidos'], ['margem', 'Maior margem'], ['prontas', 'Mais prontas'], ['recentes', 'Mais recentes']]

type Filter = 'all' | 'fav' | 'ready' | 'missing'
const FILTERS: [Filter, string][] = [['all', 'Todos'], ['fav', 'Favoritos'], ['ready', 'Com peças prontas'], ['missing', 'Faltam dados']]
// pesquisa sem maiúsculas nem acentos: "pokemon" encontra "Pokémon"
const fold = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

// shortcut: favoritos ficam só neste aparelho (localStorage); passar para uma coluna em products se os sócios quiserem partilhá-los
function useFavorites() {
  const [favs, setFavs] = useState(() => new Set<number>(JSON.parse(localStorage.getItem('mtslu:fav') ?? '[]')))
  const toggle = (id: number) => setFavs(prev => {
    const next = new Set(prev)
    if (!next.delete(id)) next.add(id)
    localStorage.setItem('mtslu:fav', JSON.stringify([...next]))
    return next
  })
  return [favs, toggle] as const
}

export default function Products() {
  const [products, reload, loaded] = useRows<Product>('products')
  const [filaments] = useRows<Filament>('filaments')
  const [settings] = useRows<Settings>('settings')
  const [prints] = useRows<Print>('prints')
  const [sales] = useRows<Sale>('sales')
  const [people] = useRows<Profile>('profiles')
  const [packagings] = useRows<Packaging>('packagings')
  const stock = pieceStock(prints, sales, products)
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [ideas, reloadIdeas] = useRows<Idea>('ideas')
  const [fromIdea, setFromIdea] = useState<Idea | null>(null) // ideia a transformar em produto
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [favs, toggleFav] = useFavorites()
  // shortcut: a ordem fica só neste aparelho (localStorage), como os favoritos
  const [sort, setSort] = useState<Sort>(() => (SORTS.some(([k]) => k === localStorage.getItem('mtslu:ordem')) ? localStorage.getItem('mtslu:ordem') as Sort : 'tempo'))
  const pickSort = (v: Sort) => { setSort(v); localStorage.setItem('mtslu:ordem', v) }
  const s = settings[0]
  const costOf = (p: Product) => (s && isComplete(p) ? unitCost(p, rowPrice(p.uses, p.default_filament_id, filaments), s) : null)
  const marginOf = (p: Product) => { const c = costOf(p); return c && p.sale_price != null ? p.sale_price - c.total : null }
  const sold = new Map<number, number>(), soldMonth = new Map<number, number>(), lastSale = new Map<number, string>()
  for (const x of sales) {
    sold.set(x.product_id, (sold.get(x.product_id) ?? 0) + x.quantity)
    if (thisMonth(x.sold_at)) soldMonth.set(x.product_id, (soldMonth.get(x.product_id) ?? 0) + x.quantity)
    if (!lastSale.has(x.product_id) || x.sold_at > lastSale.get(x.product_id)!) lastSale.set(x.product_id, x.sold_at)
  }
  const q = fold(query.trim())
  const matchQ = (p: Product) => !q || fold(p.name).includes(q) || fold(p.folder ?? '').includes(q)
  const matchF = (p: Product, f: Filter) => f === 'all' || (f === 'fav' && favs.has(p.id)) || (f === 'ready' && (stock.get(p.id) ?? 0) > 0) || (f === 'missing' && !isComplete(p))
  // cada produto entra em todas as cores dos seus filamentos; sem nenhum, em "Sem cor"
  const colorsOf = (p: Product) => { const c = productColors(p, filaments); return c.length ? c : [NO_COLOR] }
  const colors = [...new Set(products.filter(p => p.active).flatMap(colorsOf))].sort((a, b) => Number(a === NO_COLOR) - Number(b === NO_COLOR) || a.localeCompare(b, 'pt'))
  const [colorPick, setColor] = useState('') // '' = todas
  const color = colors.includes(colorPick) ? colorPick : '' // a cor escolhida pode deixar de ter produtos
  const matchC = (p: Product, c: string) => !c || colorsOf(p).includes(c)
  const shown = (p: Product) => matchQ(p) && matchF(p, filter) && matchC(p, color)
  const countOf = (f: Filter) => products.filter(p => p.active && matchQ(p) && matchF(p, f) && matchC(p, color)).length
  const countColor = (c: string) => products.filter(p => p.active && matchQ(p) && matchF(p, filter) && matchC(p, c)).length
  const dot = (c: string) => <i className="color-dot" style={{ background: colorOf(c) }} aria-hidden />
  // sem foto: cartão na cor do filamento habitual, com as iniciais
  const cover = (p: Product): CSSProperties => { const f = filaments.find(x => x.id === p.default_filament_id); return f ? tint(f.name) : { '--c': 'var(--raisin)', '--ink': 'var(--white)' } as CSSProperties }
  // vendas dos últimos 6 meses, para o gráfico da ficha
  const months = (id: number) => Array.from({ length: 6 }, (_, k) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + k)
    return { label: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), n: sales.filter(x => x.product_id === id && new Date(x.sold_at).getMonth() === d.getMonth() && new Date(x.sold_at).getFullYear() === d.getFullYear()).reduce((t, x) => t + x.quantity, 0) }
  })
  // por nome ou marca: favoritos primeiro; por tempo: o mais rápido primeiro; nas outras ordens manda o número escolhido
  const key = (p: Product) => (sort === 'vendidos' ? sold.get(p.id) ?? 0 : sort === 'margem' ? marginOf(p) ?? -Infinity : sort === 'prontas' ? stock.get(p.id) ?? 0 : p.id)
  const order = (a: Product, b: Product) =>
    sort === 'nome' || sort === 'marca' ? Number(favs.has(b.id)) - Number(favs.has(a.id)) || a.name.localeCompare(b.name, 'pt')
      : sort === 'tempo' ? (a.print_minutes || Infinity) - (b.print_minutes || Infinity) || a.name.localeCompare(b.name, 'pt')
        : key(b) - key(a) || a.name.localeCompare(b.name, 'pt')
  const best = (f: (p: Product) => number | null) => products.filter(p => p.active).reduce<[Product, number] | null>((top, p) => { const v = f(p); return v != null && v > 0 && (!top || v > top[1]) ? [p, v] : top }, null)
  const topSold = best(p => soldMonth.get(p.id) ?? 0), topMargin = best(marginOf)
  const active = products.filter(p => p.active && shown(p)).sort(order)
  const archived = products.filter(p => !p.active && shown(p)).sort(order)
  const folders = [...new Set(products.map(p => p.folder).filter((f): f is string => !!f))].sort((a, b) => a.localeCompare(b, 'pt'))
  const byFolder = new Map<string, Product[]>()
  for (const p of active) byFolder.set(p.folder || NO_FOLDER, [...(byFolder.get(p.folder || NO_FOLDER) ?? []), p])
  const incomplete = products.filter(p => p.active && !isComplete(p)).length

  // Galeria: a foto manda; o nome por baixo; o aviso de dados em falta é só um símbolo no canto.
  const tile = (p: Product, i: number) => {
    const lack = missing(p)
    const fav = favs.has(p.id)
    const tones = productColors(p, filaments)
    return (
      <div key={p.id} className="g-tile" style={{ '--i': i, viewTransitionName: `p-${p.id}`, ...(p.photo ? {} : cover(p)) } as CSSProperties}>
        <button className="g-open" onClick={() => setEditing(p)}>
          <span className={`g-photo ${p.photo ? '' : 'cover'}`}>
            {p.photo ? <img src={p.photo} alt="" loading="lazy" /> : <b aria-hidden>{initials(p.name)}</b>}
            {!!p.print_minutes && <span className="g-min"><Timer size={12} strokeWidth={2.4} aria-hidden /> <span className="sr-only">Tempo de impressão: </span>{hm(p.print_minutes)}</span>}
            {lack.length > 0 && <span className="g-warn" title={`Faltam dados: ${lack.join(', ')}`}><TriangleAlert size={13} strokeWidth={2.4} aria-hidden /></span>}
          </span>
          <span className="g-name" title={p.name}>{p.name}{lack.length > 0 && <span className="sr-only">. Faltam dados: {lack.join(', ')}</span>}</span>
          <small className="g-meta">{tones.length > 0 && <span className="g-dots" role="img" aria-label={`Cores: ${tones.join(', ')}`}>{tones.map(c => <span key={c} title={c}>{dot(c)}</span>)}</span>}{p.sale_price != null ? `${eur(p.sale_price)} · ` : ''}{stock.get(p.id) ?? 0} prontas</small>
        </button>
        <button className={`g-fav ${fav ? 'on' : ''}`} onClick={() => toggleFav(p.id)} aria-pressed={fav} aria-label={`Favorito: ${p.name}`}>
          <Heart size={16} strokeWidth={2.2} fill={fav ? 'currentColor' : 'none'} aria-hidden />
        </button>
      </div>
    )
  }
  const gallery = (list: Product[]) => <div className="gallery">{list.map((p, i) => tile(p, i))}</div>

  return (
    <>
      <header className="top">
        <h1>Produtos</h1>
        <button className="add-btn" onClick={() => setEditing('new')}><Plus size={20} strokeWidth={2.4} aria-hidden /><span>Novo produto</span></button>
      </header>
      {products.length > 0 && (
        <div className="g-tools">
          <label className="g-search">
            <Search size={18} aria-hidden />
            <input type="search" placeholder="Pesquisar produtos" aria-label="Pesquisar produtos" value={query} onChange={e => setQuery(e.target.value)} />
          </label>
          <div className="chips" role="radiogroup" aria-label="Filtro">
            {FILTERS.map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={filter === id} className={`chip ${filter === id ? 'on' : ''}`} onClick={() => glide(() => setFilter(id))}>{label} <span className="chip-n">{countOf(id)}</span></button>
            ))}
          </div>
          {colors.some(c => c !== NO_COLOR) && (
            <div className="chips g-colors" role="radiogroup" aria-label="Cor">
              {['', ...colors].map(c => (
                <button key={c} type="button" role="radio" aria-checked={color === c} className={`chip ${color === c ? 'on' : ''}`} onClick={() => glide(() => setColor(c))}>
                  {c && c !== NO_COLOR && dot(c)}{c || 'Todas'} <span className="chip-n">{countColor(c)}</span>
                </button>
              ))}
            </div>
          )}
          <label className="g-sort">
            <ArrowDownUp size={15} aria-hidden /> Ordenar
            <select value={sort} onChange={e => { const v = e.target.value as Sort; glide(() => pickSort(v)) }} aria-label="Ordenar produtos">
              {SORTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
        </div>
      )}
      <Ideas ideas={ideas} reload={reloadIdeas} onCreate={setFromIdea} />
      {!loaded ? <Skeleton /> : !products.length ? (
        <Empty>Ainda sem produtos. Toque em <strong>+</strong>, cole o link do MakerWorld e adicione uma foto. O resto você preenche depois.</Empty>
      ) : (
        <>
          {!q && filter === 'all' && !color && (topSold || topMargin) && (
            <section className="group-wrap">
              <h2 className="group-title">Destaques</h2>
              <div className="spots">
                {topSold && <Spot style={cover(topSold[0])} p={topSold[0]} label="Mais vendido este mês" stat={`${topSold[1]} ${topSold[1] === 1 ? 'peça' : 'peças'}`} onOpen={() => setEditing(topSold[0])} />}
                {topMargin && <Spot style={cover(topMargin[0])} p={topMargin[0]} label="Maior margem" stat={`${eur(topMargin[1])} por peça`} onOpen={() => setEditing(topMargin[0])} />}
              </div>
            </section>
          )}
          {!active.length && !archived.length && <Empty>Nada encontrado{query ? ` para “${query}”` : ''}.</Empty>}
          {sort === 'tempo' ? byPrintTime(active).map(([g, list]) => {
            const [Icon, title, range] = TIMES[g]
            return (
              <section key={g} className="group-wrap"><h2 className="group-title g-time"><Icon size={19} aria-hidden /> {title}{range && <span> · {range}</span>} <small className="group-n">{list.length}</small></h2>{gallery(list)}</section>
            )
          }) : sort === 'nome' ? active.length > 0 && (
            <section className="group-wrap"><h2 className="group-title">À venda <small className="group-n">{active.length}</small></h2>{gallery(active)}</section>
          ) : [...byFolder].sort(([a], [b]) => (a === NO_FOLDER ? 1 : b === NO_FOLDER ? -1 : a.localeCompare(b, 'pt'))).map(([f, list]) => (
            <section key={f} className="group-wrap"><h2 className="group-title">{byFolder.size > 1 || f !== NO_FOLDER ? f : 'À venda'} <small className="group-n">{list.length}</small></h2>{gallery(list)}</section>
          ))}
          {incomplete > 0 && <p className="footnote"><TriangleAlert size={13} aria-hidden /> {incomplete === 1 ? '1 produto ainda não tem' : `${incomplete} produtos ainda não têm`} gramas, tempo ou preço: fica fora dos custos e das margens até completar.</p>}
          {archived.length > 0 && <section className="group-wrap archived"><h2 className="group-title">Arquivados</h2>{gallery(archived)}</section>}
        </>
      )}
      {editing === 'new' && <NewProduct folders={folders} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />}
      {fromIdea && <NewProduct idea={fromIdea} folders={folders} onClose={() => setFromIdea(null)} onSaved={async () => {
        setFromIdea(null); reload()
        // o produto já está gravado: a ideia sai da lista
        if (await save(supabase.from('ideas').delete().eq('id', fromIdea.id))) reloadIdeas()
      }} />}
      {editing && editing !== 'new' && (
        <ProductSheet product={editing} coverStyle={cover(editing)} months={months(editing.id)} cost={costOf(editing)} sold={sold.get(editing.id) ?? 0} last={lastSale.get(editing.id)} filaments={filaments} packagings={packagings} people={people} folders={folders} s={s} ready={stock.get(editing.id) ?? 0} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload() }} />
      )}
    </>
  )
}

export const initials = (name: string) => name.split(/\s+/).filter(w => w.length > 2 || /^\p{Lu}/u.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || name[0]?.toUpperCase()

function Spot({ p, label, stat, style, onOpen }: { p: Product; label: string; stat: string; style: CSSProperties; onOpen: () => void }) {
  return (
    <button className="spot" onClick={onOpen}>
      <span className={`spot-photo ${p.photo ? '' : 'cover'}`} style={p.photo ? undefined : style}>{p.photo ? <img src={p.photo} alt="" /> : <b aria-hidden>{initials(p.name)}</b>}</span>
      <span className="spot-text"><small>{label}</small><b>{p.name}</b><span>{stat}</span></span>
    </button>
  )
}

function PhotoField({ pic, setPic }: { pic: Pic; setPic: (p: Pic) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  useEffect(() => { setUrl(null); if (pic.photo_full) fullUrl(pic.photo_full).then(setUrl) }, [pic.photo_full])
  const pick = async (file?: File) => {
    if (file) try { setPic(await shrink(file)) } catch { toast('Não consegui ler essa foto.', 'error') }
  }
  // Quadrado para tocar ou (no computador) arrastar a foto; o input do sistema fica escondido.
  return (
    <div className="photo-field">
      <label className={`photo-drop ${over ? 'over' : ''} ${pic.photo ? 'has' : ''}`}
        onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]) }}>
        {pic.photo ? <img src={pic.photo} alt="Foto do produto" /> : (
          <span className="photo-empty"><ImagePlus size={30} strokeWidth={1.6} aria-hidden /><b>Escolher foto</b><small>ou arrastar para cá</small></span>
        )}
        <input className="sr-only" type="file" accept="image/*" aria-label="Foto" onChange={e => pick(e.target.files?.[0])} />
      </label>
      {pic.photo && (
        <div className="photo-actions">
          {/* Abre fora da app: o iPhone dá zoom com dois dedos sem código nosso. */}
          {url && <a href={url} target="_blank" rel="noreferrer" className="pill quiet">Ver maior</a>}
          <button type="button" className="pill quiet" onClick={() => setPic({ photo: null, photo_full: null })}>Remover</button>
        </div>
      )}
    </div>
  )
}

const FolderField = ({ folders, value }: { folders: string[]; value?: string | null }) => (
  <>
    <label className="field">Marca / pasta<input name="folder" list="folders" defaultValue={value ?? ''} placeholder="Ex.: Pokémon, Casa, Chaveiros" /></label>
    <datalist id="folders">{folders.map(f => <option key={f} value={f} />)}</datalist>
  </>
)

/** Criar é rápido: link, foto, nome e pasta. Gramas, tempo e preço vêm depois, ao abrir o produto. */
function NewProduct({ idea, folders, onClose, onSaved }: { idea?: Idea; folders: string[]; onClose: () => void; onSaved: () => void }) {
  const [pic, setPic] = useState<Pic>({ photo: null, photo_full: null })
  const nameRef = useRef<HTMLInputElement>(null)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const url = String(f.get('url')).trim()
    const row = { makerworld_url: url || null, name: String(f.get('name')).trim() || nameFromUrl(url), folder: String(f.get('folder')).trim() || null }
    if (!row.name) return toast('Cole o link do MakerWorld ou escreva um nome.', 'error')
    const photos = await storePic(pic)
    if (!photos) return
    if (await save(supabase.from('products').insert({ ...row, ...photos }), 'Produto criado. Complete os dados quando puder.')) onSaved()
    else dropOld(photos.photo_full, null)
  }
  return (
    <Sheet title="Novo produto" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="np-grid">
          <PhotoField pic={pic} setPic={setPic} />
          <div className="np-fields">
            <label className="field">Link MakerWorld
              <span className="with-icon"><Link2 size={18} aria-hidden />
                <input name="url" type="url" inputMode="url" placeholder="https://makerworld.com/…" autoFocus={!idea} defaultValue={idea?.url}
                  onChange={e => { const n = nameFromUrl(e.target.value); if (n && nameRef.current && !nameRef.current.dataset.typed) nameRef.current.value = n }} />
              </span>
            </label>
            <label className="field">Nome<input name="name" ref={nameRef} defaultValue={idea?.name} data-typed={idea ? '1' : undefined} onInput={e => { e.currentTarget.dataset.typed = '1' }} placeholder="Vem do link" /></label>
            <FolderField folders={folders} />
          </div>
        </div>
        <p className="np-note">Gramas, tempo, preço, cores e álbuns de fotos são preenchidos depois, ao abrir o produto.</p>
        <button className="primary with-plus"><Plus size={20} strokeWidth={2.4} aria-hidden />Criar produto</button>
      </form>
    </Sheet>
  )
}

function ProductSheet({ product: p, coverStyle, months, cost, sold, last, filaments, packagings, people, folders, s, ready, onClose, onSaved }: { product: Product; coverStyle: CSSProperties; months: { label: string; n: number }[]; cost: ReturnType<typeof unitCost> | null; sold: number; last?: string; filaments: Filament[]; packagings: Packaging[]; people: Profile[]; folders: string[]; s?: Settings; ready: number; onClose: () => void; onSaved: () => void }) {
  const formRef = useRef<HTMLFormElement>(null)
  const [pic, setPic] = useState<Pic>({ photo: p.photo, photo_full: p.photo_full })
  const [multi, setMulti] = useState(!!p.uses?.length)
  const [packId, setPackId] = useState(p.packaging_id ? String(p.packaging_id) : '')
  // com embalagem escolhida, o custo é o dela (a base de dados mantém-no igual em packaging_eur)
  const packEur = (f: FormData) => (f.get('pack') ? packagings.find(x => x.id === Number(f.get('pack')))?.eur_each ?? 0 : num(f.get('packaging')) || 0)
  const [rows, setRows] = useState(() => (p.uses?.length ? p.uses.map(u => ({ f: String(u.f), g: String(u.g) })) : emptyRows()))
  // Preço mínimo para a margem pretendida, recalculado a cada alteração do formulário.
  const suggest = (form: HTMLFormElement | null, colorRows = rows, isMulti = multi) => {
    if (!form || !s) return null
    const f = new FormData(form)
    const colors = isMulti ? parseUses(colorRows) : null
    const grams = isMulti ? colors?.grams ?? NaN : num(f.get('grams')), print_minutes = (num(f.get('h')) || 0) * 60 + (num(f.get('m')) || 0)
    if (!(grams > 0) || !(print_minutes > 0)) return null
    const fil = f.get('filament') ? Number(f.get('filament')) : null
    return minPrice(unitCost({ grams, print_minutes, packaging_eur: packEur(f) }, rowPrice(colors?.uses, fil, filaments), s).total, s.target_margin)
  }
  const [min, setMin] = useState<number | null>(() => (s && isComplete(p) ? minPrice(unitCost(p, rowPrice(p.uses, p.default_filament_id, filaments), s).total, s.target_margin) : null))
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const colors = multi ? parseUses(rows) : null
    if (multi && !colors) return toast('Em cada cor, escolha o filamento e os gramas.', 'error')
    const now = Math.round(num(f.get('ready')) || 0)
    const opt = (v: number) => (v > 0 ? v : null) // vazio = ainda não se sabe
    const minutes = Math.round((num(f.get('h')) || 0) * 60 + (num(f.get('m')) || 0))
    const price = String(f.get('price')).trim() ? num(f.get('price')) : null
    const row = {
      // só mexe no acerto se o número de prontas foi alterado
      ...(now !== ready && { stock_adjust: p.stock_adjust + now - ready }),
      uses: colors?.uses ?? [],
      name: String(f.get('name')).trim(),
      grams: opt(colors?.grams ?? num(f.get('grams'))),
      print_minutes: opt(minutes),
      sale_price: price,
      packaging_eur: packEur(f),
      packaging_id: f.get('pack') ? Number(f.get('pack')) : null,
      default_filament_id: colors?.main ?? (f.get('filament') ? Number(f.get('filament')) : null),
      makerworld_url: String(f.get('url')).trim() || null,
      folder: String(f.get('folder')).trim() || null,
      albums: Object.fromEntries(people.map(x => [x.id, String(f.get(`album-${x.id}`) ?? '').trim()]).filter(([, v]) => v)),
      active: f.get('active') === 'on',
    }
    if (!row.name) return toast('Falta o nome.', 'error')
    if (price !== null && !(price >= 0)) return toast('Preço inválido.', 'error')
    const photos = await storePic(pic)
    if (!photos) return
    if (await save(supabase.from('products').update({ ...row, ...photos }).eq('id', p.id), 'Produto salvo')) { dropOld(p.photo_full, photos.photo_full); onSaved() }
    else dropOld(photos.photo_full, p.photo_full)
  }
  const lack = missing(p)
  return (
    <Sheet title={p.name} onClose={onClose}>
      <div className="pf">
        <div className={`pf-photo ${p.photo ? '' : 'cover'}`} style={p.photo ? undefined : coverStyle}>{p.photo ? <img src={p.photo} alt="" /> : <b aria-hidden>{initials(p.name)}</b>}</div>
        <div className="pf-head">
          <b>{p.sale_price != null ? eur(p.sale_price) : 'Sem preço'}</b>
          <small>{ready} {ready === 1 ? 'pronta' : 'prontas'} · {sold} {sold === 1 ? 'vendida' : 'vendidas'}{last ? ` · última em ${day(last)}` : ''}</small>
        </div>
        {cost && p.sale_price != null && p.sale_price > 0 && <Breakdown price={p.sale_price} cost={cost} />}
        <div className="pf-months" role="img" aria-label={`Vendas por mês: ${months.map(m => `${m.label} ${m.n}`).join(', ')}`}>
          {months.map((m, k) => (
            <div key={k}><span style={{ height: `${Math.max(4, (m.n / Math.max(1, ...months.map(x => x.n))) * 100)}%` }} className={m.n ? '' : 'zero'} /><b>{m.n || ''}</b><small>{m.label}</small></div>
          ))}
        </div>
        {p.makerworld_url && <a className="pill pf-link" href={p.makerworld_url} target="_blank" rel="noreferrer">Abrir no MakerWorld <ExternalLink size={14} aria-hidden /></a>}
      </div>
      <details className="pf-edit" open={lack.length > 0}>
        <summary>Editar produto</summary>
      <form className="form" ref={formRef} onChange={e => setMin(suggest(e.currentTarget))} onSubmit={submit}>
        {lack.length > 0 && <p className="hint"><TriangleAlert size={14} aria-hidden /> Faltam: {lack.join(', ')}.</p>}
        <PhotoField pic={pic} setPic={setPic} />
        <label className="field">Nome<input name="name" defaultValue={p.name} required /></label>
        <FolderField folders={folders} value={p.folder} />
        <div className="fields">
          {!multi && <label className="field">Gramas por peça<input name="grams" inputMode="decimal" defaultValue={p.grams ?? ''} /></label>}
          <label className="field">Horas<input name="h" inputMode="numeric" defaultValue={p.print_minutes ? Math.floor(p.print_minutes / 60) : ''} /></label>
          <label className="field">Min<input name="m" inputMode="numeric" defaultValue={p.print_minutes ? p.print_minutes % 60 : ''} /></label>
        </div>
        <small className="hint">Use o total do Bambu Studio, com as purgas do AMS.</small>
        <label className="toggle"><input type="checkbox" checked={multi} onChange={e => setMulti(e.target.checked)} /> <span>Multicor (AMS)</span></label>
        {multi && <ColorRows rows={rows} onChange={r => { setRows(r); setMin(suggest(formRef.current, r)) }} filaments={filaments} label="Gramas por peça, por cor" />}
        <div className="fields">
          <label className="field">Preço de venda €<input name="price" inputMode="decimal" defaultValue={p.sale_price ?? ''} /></label>
          {!packId && <label className="field">Embalagem €<input name="packaging" inputMode="decimal" defaultValue={p.packaging_eur} /></label>}
        </div>
        <label className="field">Embalagem (desconta 1 por peça vendida)
          <select name="pack" value={packId} onChange={e => setPackId(e.target.value)}>
            <option value="">Nenhuma ou só o valor em €</option>
            {packagings.map(x => <option key={x.id} value={x.id}>{x.name} · {eur(x.eur_each)} · {x.stock} em estoque</option>)}
          </select>
        </label>
        {min !== null && s && (
          <p className="hint">
            Para {Math.round(s.target_margin * 100)} % de margem, cobre pelo menos <strong>{eur(min)}</strong>.{' '}
            <button type="button" className="pill quiet" onClick={() => { (formRef.current!.elements.namedItem('price') as HTMLInputElement).value = min.toFixed(2) }}>Usar</button>
          </p>
        )}
        {!multi && <label className="field">Filamento habitual
          <select name="filament" defaultValue={p.default_filament_id ?? ''}>
            <option value="">Média dos filamentos</option>
            {filaments.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>}
        <label className="field">Peças prontas agora<input name="ready" inputMode="numeric" defaultValue={ready} /></label>
        <small className="hint">Para as que já existem. Não gasta filamento.</small>
        <label className="field">Link MakerWorld<input name="url" type="url" inputMode="url" defaultValue={p.makerworld_url ?? ''} placeholder="https://makerworld.com/…" /></label>
        {p.makerworld_url && <a className="inline-link" href={p.makerworld_url} target="_blank" rel="noreferrer">Abrir modelo <ExternalLink size={14} aria-hidden /></a>}
        {people.map(x => (
          <div key={x.id}>
            <label className="field">Fotos do {x.name} (link do álbum)<input name={`album-${x.id}`} type="url" inputMode="url" defaultValue={p.albums?.[x.id] ?? ''} placeholder="Álbum compartilhado do iCloud ou Google Fotos" /></label>
            {p.albums?.[x.id] && <a className="inline-link" href={p.albums[x.id]} target="_blank" rel="noreferrer">Abrir fotos do {x.name} <ExternalLink size={14} aria-hidden /></a>}
          </div>
        ))}
        <label className="toggle"><input type="checkbox" name="active" defaultChecked={p.active} /> <span>À venda (aparece em Imprimir e Vender)</span></label>
        <button className="primary">Salvar</button>
      </form>
      </details>
    </Sheet>
  )
}

/** O preço partido em filamento, luz, embalagem e o que sobra. */
function Breakdown({ price, cost }: { price: number; cost: ReturnType<typeof unitCost> }) {
  const profit = price - cost.total
  const parts: [string, number, string][] = [['Filamento', cost.filament, 'f'], ['Luz', cost.energy, 'e'], ['Embalagem', cost.packaging, 'p'], ['Lucro', Math.max(0, profit), 'l']]
  return (
    <div className="pf-split">
      <div className="pf-bar" role="img" aria-label={parts.map(([n, v]) => `${n} ${eur(v)}`).join(', ')}>
        {parts.map(([n, v, k]) => v > 0 && <span key={n} className={`pf-${k}`} style={{ flexGrow: v }} />)}
      </div>
      <ul>
        {parts.map(([n, v, k]) => <li key={n}><i className={`pf-${k}`} aria-hidden />{n} <b>{eur(v)}</b></li>)}
      </ul>
      <p className={profit < 0 ? 'bad' : ''}>{profit < 0 ? `Prejuízo de ${eur(-profit)} por peça` : `Sobra ${eur(profit)} por peça (${Math.round((profit / price) * 100)}%)`}</p>
    </div>
  )
}
