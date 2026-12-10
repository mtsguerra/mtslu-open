// Adaptado do StaggeredMenu do React Bits: sem logótipo, redes sociais nem lado esquerdo, que a app não usa.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import './StaggeredMenu.css'

type From = 'right' | 'bottom'
type Props = {
  items: readonly (readonly [id: string, label: string])[]; current: string; onSelect: (id: string) => void
  // aberto e de que lado entram as camadas: o botão Menu abre da direita, o + da barra de baixo abre de baixo
  open: From | null; onOpen: (from: From | null) => void
}

export default function StaggeredMenu({ items, current, onSelect, open: from, onOpen }: Props) {
  const open = from !== null
  // o lado só muda ao abrir; fechar usa o mesmo lado para a animação voltar pelo mesmo caminho
  const [side, setSide] = useState<From>('right')
  if (from && from !== side) setSide(from)
  const setOpen = (o: boolean) => onOpen(o ? 'right' : null)
  const root = useRef<HTMLDivElement>(null)
  const tl = useRef<gsap.core.Timeline>(null)
  // arrastar para a direita fecha o menu (como no iOS); só conta se o gesto for mais horizontal que vertical
  const drag = useRef<{ x: number; y: number; dx: number; h?: boolean } | null>(null)
  const layers = () => root.current!.querySelectorAll('.sm-layer')

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      tl.current = gsap.timeline({ paused: true, defaults: { ease: 'power4.out' } })
        .set('.sm-layers', { visibility: 'visible' })
        .fromTo('.sm-layer', side === 'bottom' ? { yPercent: 100 } : { xPercent: 100 }, { xPercent: 0, yPercent: 0, duration: 0.5, stagger: 0.07 }, 0)
        .fromTo('.sm-label', { yPercent: 140, rotate: 10 }, { yPercent: 0, rotate: 0, duration: 0.8, stagger: 0.06 }, 0.25)
        .fromTo('.sm-item', { '--sm-num': 0 }, { '--sm-num': 1, duration: 0.4, stagger: 0.06 }, 0.35)
        .fromTo('.sm-icon', { rotate: 0 }, { rotate: 225, duration: 0.8 }, 0)
        .fromTo('.sm-words', { yPercent: 0 }, { yPercent: -50, duration: 0.5 }, 0)
    }, root)
    return () => ctx.revert()
  }, [side])

  useEffect(() => {
    const t = tl.current!
    if (open) gsap.set(layers(), { x: 0 }) // o arrasto anterior deixou as camadas deslocadas
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) t.pause().progress(open ? 1 : 0)
    else if (open) t.timeScale(0.7).play() // 0.7 = ~40% mais lento ao abrir
    else t.timeScale(1.5).reverse()
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onOpen(null) }
    // Com o menu aberto, o resto da página não recebe toques, foco nem scroll.
    const behind = document.querySelectorAll<HTMLElement>('main, .tabs')
    behind.forEach(el => { el.inert = true })
    document.body.style.overflow = 'hidden'
    addEventListener('keydown', esc)
    return () => {
      behind.forEach(el => { el.inert = false })
      document.body.style.overflow = ''
      removeEventListener('keydown', esc)
    }
  }, [open, onOpen])

  return (
    <div ref={root} className="sm">
      <button type="button" className="sm-toggle" aria-expanded={open} aria-controls="sm-panel" aria-label={open ? 'Fechar menu' : 'Abrir menu'} onClick={() => setOpen(!open)}>
        <span className="sm-textWrap" aria-hidden><span className="sm-words"><span>Menu</span><span>Fechar</span></span></span>
        <span className="sm-icon" aria-hidden><span /><span /></span>
      </button>
      <div
        className="sm-layers" inert={!open}
        onTouchStart={e => { const t = e.touches[0]; drag.current = { x: t.clientX, y: t.clientY, dx: 0 } }}
        onTouchMove={e => {
          const d = drag.current, t = e.touches[0]
          if (!d) return
          const dx = t.clientX - d.x, dy = t.clientY - d.y
          if (d.h === undefined) {
            if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return
            d.h = dx > Math.abs(dy)
          }
          if (d.h) gsap.set(layers(), { x: (d.dx = Math.max(0, dx)) })
        }}
        onTouchEnd={() => {
          const d = drag.current
          drag.current = null
          if (!d?.h) return
          if (d.dx > innerWidth * 0.25) onOpen(null)
          else gsap.to(layers(), { x: 0, duration: 0.25, ease: 'power3.out' })
        }}
        onTouchCancel={() => { drag.current = null; gsap.to(layers(), { x: 0, duration: 0.25 }) }}
      >
        <div className="sm-layer sm-back" aria-hidden />
        <div className="sm-layer sm-mid" aria-hidden />
        <nav id="sm-panel" className="sm-layer sm-panel" aria-label="Menu">
          <ul>
            {items.map(([id, label]) => (
              <li key={id}>
                <button type="button" className="sm-item" aria-current={current === id ? 'page' : undefined} onClick={() => { setOpen(false); onSelect(id) }}>
                  <span className="sm-label">{label}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  )
}
