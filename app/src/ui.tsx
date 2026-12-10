import { cloneElement, useEffect, useRef, useState, type CSSProperties, type ReactElement, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { Minus, Plus, X } from 'lucide-react'

// Último toque/clique: no computador a folha cresce a partir daí (ex.: do botão "Novo produto").
let tap = { x: 0, y: 0, t: 0 }
if (typeof window !== 'undefined') addEventListener('pointerdown', e => { tap = { x: e.clientX, y: e.clientY, t: Date.now() } }, { capture: true, passive: true })

/** Folha que sobe do fundo (dialog nativo: foco preso, Esc fecha, fundo escurece). No computador abre no meio, a partir do clique;
 *  com `side`, é um painel que desliza da direita. */
export function Sheet({ title, onClose, children, side }: { title: string; onClose: () => void; children: ReactNode; side?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    // distância do clique ao centro do ecrã (onde a janela fica); sem clique recente (teclado), abre do centro
    const fresh = Date.now() - tap.t < 800
    d?.style.setProperty('--dx', `${fresh ? tap.x - innerWidth / 2 : 0}px`)
    d?.style.setProperty('--dy', `${fresh ? tap.y - innerHeight / 2 : 0}px`)
    d?.showModal()
    return () => d?.close()
  }, [])
  // Arrastar o cabeçalho para baixo fecha a folha (como no iOS): passa 90 px ou arrasto rápido.
  const [drag, setDrag] = useState<{ y: number; from: number; t: number } | null>(null)
  const [dy, setDy] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ y: e.clientY, from: e.clientY, t: e.timeStamp })
  }
  const move = (e: PointerEvent) => { if (drag) setDy(Math.max(0, e.clientY - drag.y)) }
  const up = (e: PointerEvent) => {
    if (!drag) return
    const fast = (e.clientY - drag.from) / Math.max(1, e.timeStamp - drag.t) > 0.5
    setDrag(null)
    if (dy > 90 || (fast && dy > 20)) { setLeaving(true); setDy(0); setTimeout(onClose, 220) } else setDy(0)
  }
  const style = !leaving && (dy || drag) ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined
  // fechar com animação (X, Esc, clique fora): a classe "leaving" anima e só depois desmonta
  const close = () => { if (!leaving) { setLeaving(true); setTimeout(onClose, 230) } }
  return (
    <dialog
      ref={ref}
      className={`sheet ${side ? 'side' : ''} ${leaving ? 'leaving' : ''}`}
      style={style}
      aria-label={title}
      onCancel={e => { e.preventDefault(); close() }}
      onClick={e => { if (e.target === e.currentTarget) close() }}
    >
      <div className="sheet-body">
        <div className="sheet-head" style={{ touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={close} aria-label="Fechar"><X size={20} /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export const Group = ({ title, children, tone, id }: { title?: ReactNode; children: ReactNode; tone?: 'warn'; id?: string }) => (
  <section className="group-wrap" id={id}>
    {title && <h2 className="group-title">{title}</h2>}
    <div className={`group ${tone ? `tone-${tone}` : ''}`}>{children}</div>
  </section>
)

/** Secção que se abre e fecha (details nativo); o conteúdo traz a sua própria `.group`. Lembra o estado em cada aparelho pela chave `id`.
 *  A altura anima-se com Web Animations: o Safari do iPhone ainda não anima height: auto só com CSS. */
export function Fold({ id, title, children, open = true }: { id: string; title: ReactNode; children: ReactNode; open?: boolean }) {
  const key = `fold:${id}`
  const [init] = useState(() => (localStorage.getItem(key) ?? (open ? '1' : '0')) === '1')
  const ref = useRef<HTMLDetailsElement>(null)
  const anims = useRef<Animation[]>([])
  const toggle = (e: MouseEvent) => {
    e.preventDefault()
    const d = ref.current!, body = d.lastElementChild as HTMLElement
    const opening = d.dataset.open == null
    localStorage.setItem(key, opening ? '1' : '0')
    d.toggleAttribute('data-open', opening)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { d.open = opening; return }
    // a meio de outra animação, parte da altura e opacidade em que está
    const from = d.open ? body.getBoundingClientRect().height : 0, pad = d.open ? getComputedStyle(body).paddingTop : '0px', fade = d.open ? +getComputedStyle(body).opacity : 0
    anims.current.forEach(a => a.cancel())
    d.open = true
    const to = opening ? body.getBoundingClientRect().height : 0
    body.style.overflow = 'hidden'
    // abrir: curva das folhas do iOS, as linhas descem uma a uma; fechar: mais curto, o conteúdo some antes da altura
    const h = body.animate({ height: [`${from}px`, `${to}px`], paddingTop: [pad, opening ? '8px' : '0px'] }, opening
      ? { duration: 460, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
      : { duration: 280, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' })
    const o = body.animate(opening ? { opacity: [fade, 1] } : { opacity: [fade, 0, 0], offset: [0, 0.55, 1] }, { duration: opening ? 160 : 280, easing: 'linear' })
    const rows = opening && fade === 0 ? [...body.querySelectorAll<HTMLElement>('.cell')].slice(0, 8).map((c, i) =>
      c.animate({ opacity: [0, 1], transform: ['translateY(-8px)', 'none'] },
        { duration: 340, delay: 40 + i * 35, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' })) : []
    anims.current = [h, o, ...rows]
    h.onfinish = () => { if (!opening) d.open = false; body.style.overflow = ''; anims.current = [] }
  }
  return (
    <details ref={ref} className="group-wrap fold" open={init} data-open={init || undefined}>
      <summary className="group-title" onClick={toggle}>{title}</summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}

export const Stat = ({ label, value, tone }: { label: string; value: string; tone?: 'bad' }) => (
  <div className="cell"><span className="cell-label">{label}</span><span className={`cell-value ${tone ?? ''}`}>{value}</span></div>
)

export const Skeleton = ({ rows = 3 }: { rows?: number }) => (
  <div className="group" aria-busy="true" aria-label="Carregando">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="cell"><span className="skel" /></div>)}
  </div>
)

export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>

/** Ids que apareceram desde a última renderização (para animar só as linhas novas). Ler o ref no render é de propósito: é o "valor anterior". */
export function useFresh(ids: number[], loaded: boolean) {
  const seen = useRef<Set<number> | null>(null)
  const fresh = seen.current ? new Set(ids.filter(i => !seen.current!.has(i))) : new Set<number>()
  useEffect(() => { if (loaded) seen.current = new Set(ids) })
  return fresh
}

/** Algarismos que rolam como um conta-quilómetros; cada coluna é um algarismo, alinhadas da direita. */
export function Odometer({ value }: { value: string }) {
  const chars = [...value]
  return (
    <span className="odo" aria-hidden>
      {chars.map((c, i) => {
        const key = chars.length - i // da direita: as unidades ficam sempre na mesma coluna
        return /\d/.test(c)
          ? <span key={key} className="odo-d"><span style={{ '--n': c } as CSSProperties}>{'0123456789'.split('').map(d => <i key={d}>{d}</i>)}</span></span>
          : <span key={key} className="odo-c">{c}</span>
      })}
    </span>
  )
}

/** Campo numérico com − e +. Tocar soma 1; manter carregado repete e acelera (de 5 em 5). Também se escreve à mão. */
export function Stepper({ value, onChange, placeholder, label, name, min = 0 }: { value: string; onChange: (v: string) => void; placeholder?: string; label: string; name?: string; min?: number }) {
  const timer = useRef(0)
  const cur = useRef(value)
  cur.current = value
  const bump = (d: number) => {
    const base = cur.current === '' ? Number(placeholder) || 0 : Number(cur.current.replace(',', '.')) || 0
    const next = Math.max(min, Math.round((base + d) * 100) / 100) // mantém as décimas: 12,5 + 1 = 13,5
    cur.current = String(next).replace('.', ',')
    onChange(cur.current)
  }
  const stop = () => clearTimeout(timer.current)
  const start = (dir: number) => {
    let n = 0
    bump(dir)
    const tick = () => { n++; bump(dir * (n > 12 ? 5 : 1)); timer.current = window.setTimeout(tick, n > 12 ? 110 : 90) }
    timer.current = window.setTimeout(tick, 420)
  }
  useEffect(() => stop, [])
  const btn = (dir: number) => ({
    type: 'button' as const,
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); start(dir) },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
    onClick: (e: MouseEvent) => { if (e.detail === 0) bump(dir) }, // teclado (Enter/Espaço); o rato e o dedo já contaram no pointerdown
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  })
  const shown = value || placeholder || ''
  return (
    <span className={`num-step ${value ? '' : 'empty'}`}>
      <button {...btn(-1)} className="icon-btn" aria-label={`Menos ${label}`} disabled={(Number(shown.replace(',', '.')) || 0) <= min}><Minus size={16} /></button>
      <span className="num-field">
        <input name={name} value={value} onChange={e => onChange(e.target.value)} inputMode="decimal" placeholder={placeholder} aria-label={label} autoComplete="off" />
        <Odometer value={shown} />
      </span>
      <button {...btn(1)} className="icon-btn" aria-label={`Mais ${label}`}><Plus size={16} /></button>
    </span>
  )
}

const STEP = 5
/** Lista aos bocados: 5 linhas, "Ver mais" junta outras 5, "Ver tudo" mostra o resto. Para voltar a 5, mudar a `key`.
 *  As linhas `pinned` aparecem sempre, mesmo para lá das primeiras. */
export function More<T>({ items, pinned, children }: { items: T[]; pinned?: (item: T) => boolean; children: (item: T) => ReactElement<{ className?: string; style?: CSSProperties }> }) {
  const [shown, setShown] = useState(STEP)
  const visible = items.filter((x, i) => i < shown || pinned?.(x))
  const rest = items.length - visible.length
  return (
    <>
      {visible.map((x, i) => {
        const row = children(x)
        // as linhas que chegam depois das primeiras entram em cascata
        return cloneElement(row, { className: `${row.props.className ?? ''} ${i < STEP ? '' : 'more-in'}`, style: { ...row.props.style, '--j': Math.max(0, i - (shown - STEP)) } as CSSProperties })
      })}
      {rest > 0 && (
        <div className="more">
          <button type="button" className="pill quiet" onClick={() => setShown(shown + STEP)}>Ver mais ({Math.min(STEP, rest)})</button>
          <button type="button" className="pill quiet" onClick={() => setShown(items.length)}>Ver tudo ({items.length})</button>
        </div>
      )}
    </>
  )
}
