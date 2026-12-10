import { useState, type CSSProperties, type FormEvent } from 'react'
import { CircleCheck, CircleX, Pencil, Trash2, TriangleAlert } from 'lucide-react'
import { day, eur, grams, num, removeWithUndo, save, thisMonth, useRows, type Filament, type Packaging, type Print, type Settings } from '../db'
import { toast } from '../toast'
import { supabase } from '../supabase'
import { Empty, Group, Sheet, Skeleton, Stat } from '../ui'
import ColorRows, { type ColorRow } from '../ColorRows'
import { parseUses } from '../cost'
import FilamentPlan from './FilamentPlan'

// shortcut: cor deduzida do nome porque filaments não tem coluna de cor; trocar por f.color se um dia existir
const COLORS: [RegExp, string][] = [
  [/pret|black/, '#141414'], [/branc|white|natural/, '#ffffff'], [/vermelh|red/, '#e5262b'], [/azul|blue/, '#1f6bff'],
  [/verde|green/, '#17b04a'], [/amarel|yellow/, '#ffc800'], [/laranj|orange/, '#ff7a00'], [/rosa|pink/, '#ff4fa0'],
  [/roxo|lilás|lilas|violeta|purple/, '#7b3fe4'], [/cinz|grey|gray/, '#8e8e93'], [/castanh|marrom|brown/, '#8b4a1c'],
  [/dourad|gold/, '#d4a017'], [/prat|silver/, '#c0c4cc'], [/bege|beige/, '#e8d3a8'], [/transparent|clear/, '#cfe8f5'],
]
export const colorOf = (name: string) => COLORS.find(([re]) => re.test(name.toLowerCase()))?.[1] ?? 'var(--meter)'
// texto e barra sempre brancos; só no filamento branco ficam pretos
export const tint = (name: string) => { const ink = colorOf(name) === '#ffffff' ? '#141414' : '#ffffff'; return { '--c': colorOf(name), '--ink': ink, '--fill': ink } as CSSProperties }
// "PLA Basic Azul" → { color: 'Azul', rest: 'PLA Basic' }, para o nome da cor ser o título do cartão
const splitName = (name: string) => {
  const w = name.split(' ').find(w => COLORS.some(([re]) => re.test(w.toLowerCase())))
  return w ? { color: w, rest: name.replace(w, '').replace(/\s+/g, ' ').trim() } : { color: name, rest: '' }
}

export function Spool({ color, frac }: { color: string; frac: number }) {
  // disco do filamento encolhe do raio cheio (20) até ao miolo (9)
  return (
    <svg className="spool-icon" viewBox="0 0 48 48" aria-hidden>
      <circle cx="24" cy="24" r="22.5" className="spool-flange" />
      <g className="spool-fill" style={{ transform: `scale(${(9 + 11 * frac) / 20})` }}>
        <circle cx="24" cy="24" r="20" fill={color} className="spool-wind" />
        {[17, 14, 11].map(r => <circle key={r} cx="24" cy="24" r={r} fill="none" className="spool-line" />)}
      </g>
      <circle cx="24" cy="24" r="8" className="spool-hub" />
      <circle cx="24" cy="24" r="3" className="spool-hole" />
    </svg>
  )
}

// prateleira = série do nome ("PLA Basic Azul" → "PLA Basic"), senão o material
const shelfOf = (f: Filament) => splitName(f.name).rest || f.material || 'Outros'
// lombada: "PLA Basic" → "PLA B", "PETG HF" → "PETG HF" (palavras curtas ficam inteiras)
const abbr = (s: string) => s.split(' ').map((w, i) => (i === 0 || w.length <= 3 ? w : w[0]).toUpperCase()).join(' ')

type Mode = { kind: 'new' } | { kind: 'view' | 'buy' | 'edit'; f: Filament } | { kind: 'pack'; x?: Packaging } | { kind: 'buyPack'; x: Packaging } | { kind: 'waste' } | null

export default function Filaments() {
  const [filaments, reload, loaded] = useRows<Filament>('filaments')
  const [prints, reloadPrints] = useRows<Print>('prints')
  const [settings] = useRows<Settings>('settings')
  const [packagings, reloadPacks] = useRows<Packaging>('packagings')
  const lowAt = settings[0]?.low_stock_g ?? 200
  const [mode, setMode] = useState<Mode>(null)
  const used = new Map<number, number>()
  for (const p of prints) for (const u of p.uses?.length ? p.uses : [{ f: p.filament_id, g: p.grams }]) used.set(u.f, (used.get(u.f) ?? 0) + u.g)
  const fracOf = (f: Filament) => { const left = Math.max(f.stock_g, 0); return left / (left + (used.get(f.id) ?? 0) || 1) }
  const done = () => { setMode(null); reload(); reloadPacks() }
  const close = () => setMode(null)
  const shelves = new Map<string, Filament[]>()
  for (const f of [...filaments].sort((a, b) => b.stock_g - a.stock_g)) {
    shelves.set(shelfOf(f), [...(shelves.get(shelfOf(f)) ?? []), f])
  }

  return (
    <>
      <header className="top">
        <h1>Filamento</h1>
      </header>

      <section className="fil-hero">
        <div className="fil-hero-top">
          <div><small>Em estoque</small><b>{grams(filaments.reduce((n, f) => n + Math.max(f.stock_g, 0), 0))}</b></div>
          <div><small>Valor</small><b>{eur(filaments.reduce((n, f) => n + (Math.max(f.stock_g, 0) / 1000) * f.eur_per_kg, 0))}</b></div>
        </div>
        {/* mistura de cores do stock: cada rolo ocupa a fatia dos seus gramas */}
        <div className="fil-bar" role="img" aria-label={`Estoque por cor: ${filaments.filter(f => f.stock_g > 0).map(f => `${f.name} ${grams(f.stock_g)}`).join(', ')}`}>
          {[...filaments].filter(f => f.stock_g > 0).sort((a, b) => b.stock_g - a.stock_g).map(f => (
            <span key={f.id} style={{ flexGrow: f.stock_g, background: colorOf(f.name) }} />
          ))}
        </div>
        <p className="fil-hero-foot">
          <span>Este mês <b>{grams(prints.filter(p => thisMonth(p.printed_at)).reduce((n, p) => n + p.grams, 0))}</b></span>
          <span>Desde o início <b>{grams(prints.reduce((n, p) => n + p.grams, 0))}</b></span>
        </p>
      </section>

      {!loaded ? <Skeleton /> : !filaments.length ? (
        <Empty>Adicione os rolos que você já tem, por exemplo os 10 PLA Basic da A1 Combo. Toque em <strong>+</strong>.</Empty>
      ) : (
        <section className="group-wrap">
            <h2 className="group-title">Estante</h2>
            {[...shelves].map(([name, list]) => (
              <div key={name} className="shelf">
                <div className="shelf-row">
                  {list.map((f, i) => (
                    <button key={f.id} className={`shelf-box ${f.stock_g < lowAt ? 'low' : ''}`} onClick={() => setMode({ kind: 'view', f })}
                      style={{ ...tint(f.name), '--f': fracOf(f), '--i': i, '--empty': colorOf(f.name) === '#141414' ? '#3a3a3a' : `color-mix(in srgb, ${colorOf(f.name)} 58%, #000)` } as CSSProperties}>
                      <Spool color={colorOf(f.name)} frac={fracOf(f)} />
                      <span className="shelf-spine" aria-hidden><span>{abbr(shelfOf(f))}</span></span>
                      <b>{splitName(f.name).color}</b>
                      <small className={f.stock_g < lowAt ? 'warn' : ''}>{f.stock_g < lowAt && <TriangleAlert size={11} aria-label="Pouco estoque" />} {grams(f.stock_g)}</small>
                    </button>
                  ))}
                </div>
                <span className="shelf-label">{name} · {list.length} {list.length === 1 ? 'rolo' : 'rolos'}</span>
              </div>
            ))}
        </section>
      )}

      {loaded && filaments.length > 0 && <FilamentPlan filaments={filaments} prints={prints} />}

      <Group title="Testes e falhas">
        {prints.filter(p => !p.product_id).slice(0, 5).map(p => (
          <div key={p.id} className="cell">
            {p.success ? <CircleCheck size={20} className="cell-icon good" aria-label="Teste" /> : <CircleX size={20} className="cell-icon bad" aria-label="Falha" />}
            <span className="cell-main"><strong>{p.note || (p.success ? 'Teste' : 'Falha')}</strong><small>{p.success ? 'Teste' : 'Falha'} · {day(p.printed_at)} · {grams(p.grams)}</small></span>
            <button className="icon-btn quiet" onClick={() => removeWithUndo('prints', p, 'Excluído, filamento restaurado', () => { reloadPrints(); reload() })} aria-label="Excluir e devolver o filamento"><Trash2 size={18} /></button>
          </div>
        ))}
        <div className="cell">
          <span className="cell-main"><small>Calibrações, provas de cor ou impressões que deram errado: só desconta o filamento.</small></span>
          <button className="pill" onClick={() => setMode({ kind: 'waste' })}>Registrar</button>
        </div>
      </Group>

      <Group title="Embalagens">
        {packagings.map(x => (
          <div key={x.id} className="cell">
            <span className="cell-main"><strong>{x.name}</strong><small><span className={x.stock <= 0 ? 'bad' : ''}>{x.stock} un.</span> · {eur(x.eur_each)}/un.</small></span>
            <button className="pill" onClick={() => setMode({ kind: 'buyPack', x })}>Comprei</button>
            <button className="icon-btn quiet" onClick={() => setMode({ kind: 'pack', x })} aria-label={`Corrigir ${x.name}`}><Pencil size={18} /></button>
          </div>
        ))}
        <div className="cell">
          <span className="cell-main"><small>{packagings.length ? 'Cada produto escolhe a sua; cada venda desconta 1 por peça.' : 'Caixas, sacos ou envelopes. Cada produto escolhe a sua e cada venda desconta 1 por peça.'}</small></span>
          <button className="pill" onClick={() => setMode({ kind: 'pack' })}>Nova embalagem</button>
        </div>
      </Group>

      {mode?.kind === 'view' && (
        <Sheet title={mode.f.name} onClose={close}>
          <div className="spool-detail" style={tint(mode.f.name)}><Spool color={colorOf(mode.f.name)} frac={fracOf(mode.f)} /></div>
          <Group>
            <Stat label="Restante" value={grams(mode.f.stock_g)} />
            <Stat label="Já gastos" value={grams(used.get(mode.f.id) ?? 0)} />
            <Stat label="Material" value={mode.f.material} />
            <Stat label="Preço" value={`${eur(mode.f.eur_per_kg)}/kg`} />
            <Stat label="Valor restante" value={eur((Math.max(mode.f.stock_g, 0) / 1000) * mode.f.eur_per_kg)} />
          </Group>
          <div className="form">
            <button className="primary" onClick={() => setMode({ kind: 'buy', f: mode.f })}>Comprei mais</button>
            <button className="pill quiet" onClick={() => setMode({ kind: 'edit', f: mode.f })}>Corrigir estoque</button>
          </div>
        </Sheet>
      )}
      <button type="button" className="fab" onClick={() => setMode({ kind: 'new' })} aria-label="Novo filamento">
        Novo<span className="sm-icon" aria-hidden><span /><span /></span>
      </button>

      {mode?.kind === 'new' && <NewSheet onClose={close} onDone={done} />}
      {mode?.kind === 'buy' && <BuySheet f={mode.f} onClose={close} onDone={done} />}
      {mode?.kind === 'edit' && <EditSheet f={mode.f} onClose={close} onDone={done} />}
      {mode?.kind === 'waste' && <WasteSheet filaments={filaments} onClose={close} onDone={() => { done(); reloadPrints() }} />}
      {mode?.kind === 'pack' && <PackSheet x={mode.x} onClose={close} onDone={done} />}
      {mode?.kind === 'buyPack' && <BuyPackSheet x={mode.x} onClose={close} onDone={done} />}
    </>
  )
}

type SheetProps = { onClose: () => void; onDone: () => void }

function NewSheet({ onClose, onDone }: SheetProps) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const row = { name: String(f.get('name')).trim(), material: String(f.get('material')).trim() || 'PLA', eur_per_kg: num(f.get('kg')), stock_g: num(f.get('spools')) * 1000 }
    if (!row.name || !(row.eur_per_kg >= 0) || !(row.stock_g >= 0)) return toast('Falta nome, €/kg ou rolos.', 'error')
    if (await save(supabase.from('filaments').insert(row), 'Filamento adicionado')) onDone()
  }
  return (
    <Sheet title="Novo filamento" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">Nome<input name="name" placeholder="PLA Basic Preto" required /></label>
        <div className="fields">
          <label className="field">Material<input name="material" defaultValue="PLA" /></label>
          <label className="field">Rolos de 1 kg<input name="spools" inputMode="decimal" defaultValue={1} /></label>
        </div>
        <label className="field">€/kg de reposição<input name="kg" inputMode="decimal" placeholder="Ex.: 20" required /></label>
        <small className="hint">Para rolos que você já tem: não lança gasto. Em uma compra nova, use “Comprei mais”.</small>
        <button className="primary">Adicionar</button>
      </form>
    </Sheet>
  )
}

function BuySheet({ f, onClose, onDone }: SheetProps & { f: Filament }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const q = supabase.rpc('buy_filament', { p_filament: f.id, p_grams: num(d.get('spools')) * 1000, p_eur: num(d.get('eur')) })
    if (await save(q, 'Compra registrada')) onDone()
  }
  return (
    <Sheet title={`Compra · ${f.name}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="fields">
          <label className="field">Rolos de 1 kg<input name="spools" inputMode="decimal" defaultValue={1} /></label>
          <label className="field">Total pago €<input name="eur" inputMode="decimal" required /></label>
        </div>
        <small className="hint">Soma ao estoque, atualiza o €/kg pela média e lança o gasto no seu nome.</small>
        <button className="primary">Registrar compra</button>
      </form>
    </Sheet>
  )
}

function EditSheet({ f, onClose, onDone }: SheetProps & { f: Filament }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const row = { name: String(d.get('name')).trim(), material: String(d.get('material')).trim(), eur_per_kg: num(d.get('kg')), stock_g: num(d.get('stock')) }
    if (!row.name || !(row.eur_per_kg >= 0) || Number.isNaN(row.stock_g)) return toast('Valores inválidos.', 'error')
    if (await save(supabase.from('filaments').update(row).eq('id', f.id), 'Filamento atualizado')) onDone()
  }
  return (
    <Sheet title={f.name} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">Nome<input name="name" defaultValue={f.name} required /></label>
        <div className="fields">
          <label className="field">Material<input name="material" defaultValue={f.material} /></label>
          <label className="field">€/kg<input name="kg" inputMode="decimal" defaultValue={f.eur_per_kg} /></label>
        </div>
        <label className="field">Estoque real em gramas<input name="stock" inputMode="decimal" defaultValue={Math.round(f.stock_g)} /></label>
        <small className="hint">Pese o rolo e desconte o peso da bobina vazia.</small>
        <button className="primary">Salvar</button>
      </form>
    </Sheet>
  )
}

function PackSheet({ x, onClose, onDone }: SheetProps & { x?: Packaging }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const row = { name: String(d.get('name')).trim(), eur_each: num(d.get('eur')), stock: Math.round(num(d.get('stock'))) }
    if (!row.name || !(row.eur_each >= 0) || Number.isNaN(row.stock)) return toast('Falta nome, preço ou quantidade.', 'error')
    const q = x ? supabase.from('packagings').update(row).eq('id', x.id) : supabase.from('packagings').insert(row)
    if (await save(q, x ? 'Embalagem atualizada' : 'Embalagem adicionada')) onDone()
  }
  return (
    <Sheet title={x?.name ?? 'Nova embalagem'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">Nome<input name="name" defaultValue={x?.name} placeholder="Caixa pequena" required /></label>
        <div className="fields">
          <label className="field">€ por unidade<input name="eur" inputMode="decimal" defaultValue={x?.eur_each ?? ''} placeholder="Ex.: 0,30" required /></label>
          <label className="field">{x ? 'Estoque real' : 'Quantas você tem'}<input name="stock" inputMode="numeric" defaultValue={x?.stock ?? 0} /></label>
        </div>
        <small className="hint">{x ? 'Conte as que você tem e corrija aqui.' : 'Para as que você já tem: não lança gasto. Em uma compra nova, use “Comprei”.'}</small>
        <button className="primary">Salvar</button>
      </form>
    </Sheet>
  )
}

function BuyPackSheet({ x, onClose, onDone }: SheetProps & { x: Packaging }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const q = supabase.rpc('buy_packaging', { p_packaging: x.id, p_units: Math.round(num(d.get('units'))), p_eur: num(d.get('eur')) })
    if (await save(q, 'Compra registrada')) onDone()
  }
  return (
    <Sheet title={`Compra · ${x.name}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="fields">
          <label className="field">Unidades<input name="units" inputMode="numeric" required /></label>
          <label className="field">Total pago €<input name="eur" inputMode="decimal" required /></label>
        </div>
        <small className="hint">Soma ao estoque, atualiza o € por unidade pela média e lança o gasto no seu nome.</small>
        <button className="primary">Registrar compra</button>
      </form>
    </Sheet>
  )
}

function WasteSheet({ filaments, onClose, onDone }: SheetProps & { filaments: Filament[] }) {
  const [fail, setFail] = useState(false)
  const [rows, setRows] = useState<ColorRow[]>([{ f: '', g: '' }])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const note = String(new FormData(e.currentTarget).get('note')).trim()
    const c = parseUses(rows)
    if (!c) return toast('Em cada cor, escolha o filamento e os gramas.', 'error')
    if (!note) return toast('Escreva uma descrição curta.', 'error')
    // sem produto: não conta peças nem tempo, só desconta o filamento de cada cor (trigger)
    const row = { product_id: null, filament_id: c.main, uses: c.uses, grams: c.grams, minutes: 0, quantity: 1, success: !fail, note }
    if (await save(supabase.from('prints').insert(row), `${fail ? 'Falha registrada' : 'Teste registrado'} · ${grams(c.grams)} descontados`)) onDone()
  }
  return (
    <Sheet title="Teste ou falha" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="segmented" role="radiogroup" aria-label="Tipo">
          <button type="button" role="radio" aria-checked={!fail} className={!fail ? 'on' : ''} onClick={() => setFail(false)}><CircleCheck size={18} aria-hidden /> Teste</button>
          <button type="button" role="radio" aria-checked={fail} className={fail ? 'on bad' : ''} onClick={() => setFail(true)}><CircleX size={18} aria-hidden /> Falha</button>
        </div>
        <label className="field">O que aconteceu ou o que você fez<input name="note" placeholder={fail ? 'Ex.: descolou da mesa no meio' : 'Ex.: calibração da mesa'} maxLength={120} required /></label>
        <ColorRows rows={rows} onChange={setRows} filaments={filaments} label="Filamento gasto, por cor" />
        <small className="hint">Desconta só os gramas de cada rolo. Não conta peças nem horas.</small>
        <button className="primary">Registrar</button>
      </form>
    </Sheet>
  )
}
