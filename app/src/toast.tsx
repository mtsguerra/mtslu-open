import { useEffect, useState } from 'react'
import { CircleCheck, CircleX } from 'lucide-react'

type Action = { label: string; run: () => void }
type Toast = { id: number; msg: string; kind: 'ok' | 'error'; action?: Action }

export const toast = (msg: string, kind: Toast['kind'] = 'ok', action?: Action) =>
  dispatchEvent(new CustomEvent<Omit<Toast, 'id'>>('app-toast', { detail: { msg, kind, action } }))

let next = 0
export function Toaster() {
  const [items, setItems] = useState<Toast[]>([])
  useEffect(() => {
    const on = (e: Event) => {
      const t = { ...(e as CustomEvent<Omit<Toast, 'id'>>).detail, id: next++ }
      setItems(xs => [...xs.slice(-2), t])
      setTimeout(() => setItems(xs => xs.filter(x => x.id !== t.id)), t.kind === 'error' || t.action ? 5000 : 2600)
    }
    addEventListener('app-toast', on)
    return () => removeEventListener('app-toast', on)
  }, [])
  return (
    <div className="toasts" aria-live="polite">
      {items.map(t => (
        <div key={t.id} className={`toast ${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
          {t.kind === 'error' ? <CircleX size={18} aria-hidden /> : <CircleCheck size={18} aria-hidden />}
          <span>{t.msg}</span>
          {t.action && <button onClick={() => { t.action!.run(); setItems(xs => xs.filter(x => x.id !== t.id)) }}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  )
}
