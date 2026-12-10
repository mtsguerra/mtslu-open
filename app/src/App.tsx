import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { CalendarDays, NotebookPen, ChartColumn, Disc3, Euro, House, Package, Plus, Printer, Receipt, Settings } from 'lucide-react'
import { REMEMBER, supabase } from './supabase'
import { Toaster } from './toast'
import StaggeredMenu from './StaggeredMenu'
import Home from './screens/Home'
import Products from './screens/Products'
import Prints from './screens/Prints'
import Sales from './screens/Sales'
import Filaments from './screens/Filaments'
import Expenses from './screens/Expenses'
import Config from './screens/Config'
import Analysis from './screens/Analysis'
import Calendar from './screens/Calendar'
import Notes from './Notes'
import { Sheet } from './ui'
import { useRows, type Sale } from './db'
import { dropOld } from './photo'
import { expiredQr } from './stats'
import './dock.css'

function Login() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    const f = new FormData(e.currentTarget)
    const remember = f.has('remember')
    localStorage.setItem(REMEMBER, remember ? '1' : '0')
    // Pede ao iOS para não apagar os dados da app (e a sessão) quando falta espaço.
    if (remember) navigator.storage?.persist?.()
    const { error } = await supabase.auth.signInWithPassword({
      email: String(f.get('email')),
      password: String(f.get('password')),
    })
    setBusy(false)
    setError(error ? 'E-mail ou senha errados. Tente outra vez.' : '')
  }
  return (
    <main className="login">
      <img src="/icon.svg" alt="" width={72} height={72} className="login-mark" />
      <h1>mtslu</h1>
      <p className="muted">Produção, filamento e vendas da oficina.</p>
      <form className="group form" onSubmit={submit}>
        <label className="field">E-mail<input name="email" type="email" autoComplete="username" required /></label>
        <label className="field">Senha<input name="password" type="password" autoComplete="current-password" required /></label>
        <label className="toggle"><input name="remember" type="checkbox" defaultChecked={localStorage.getItem(REMEMBER) !== '0'} /> Manter conectado</label>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  )
}

const MENU = [
  ['inicio', 'Início'], ['produtos', 'Produtos'], ['imprimir', 'Imprimir'], ['vendas', 'Vender'], ['calendario', 'Calendário'],
  ['filamentos', 'Filamento'], ['analise', 'Análise'], ['gastos', 'Gastos'], ['config', 'Configurações'],
] as const

// Dock do computador (só CSS): os 9 ecrãs à vista, com o mesmo MENU.
const ICONS = { inicio: House, produtos: Package, imprimir: Printer, vendas: Euro, calendario: CalendarDays, filamentos: Disc3, analise: ChartColumn, gastos: Receipt, config: Settings }

function Shell() {
  const [tab, setTab] = useState(location.hash.slice(1) || 'inicio')
  const go = (t: string) => {
    if (t === tab) return scrollTo({ top: 0, behavior: 'smooth' })
    const swap = () => { location.hash = t; setTab(t); scrollTo(0, 0) }
    // Cross-fade nativo entre ecrãs onde existir (Safari 18+); sem ele troca direto.
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(swap)
    else swap()
  }
  const home = () => go('inicio')
  const [menu, setMenu] = useState<'right' | 'bottom' | null>(null)
  const [notes, setNotes] = useState(false) // painel de notas e lembretes, em qualquer ecrã
  // Apaga os QR de envio já sem uso. shortcut: corre quando alguém abre a app, não há tarefa agendada no servidor.
  const [sales] = useRows<Sale>('sales')
  useEffect(() => {
    for (const x of expiredQr(sales)) supabase.from('sales').update({ qr: null }).eq('id', x.id).then(({ error }) => { if (!error) dropOld(x.qr!, null) })
  }, [sales])
  return (
    <>
      <StaggeredMenu items={MENU} current={tab} onSelect={go} open={menu} onOpen={setMenu} />
      <nav className="deskbar" aria-label="Telas">
        {MENU.map(([id, label], i) => {
          const Icon = ICONS[id]
          return (
            <button key={id} className={`${tab === id ? 'on' : ''} ${i === 6 ? 'gap' : ''}`} onClick={() => go(id)} aria-label={label} aria-current={tab === id ? 'page' : undefined}>
              <Icon size={22} strokeWidth={tab === id ? 2.2 : 1.8} aria-hidden />
              <span className="deskbar-label" aria-hidden>{label}</span>
            </button>
          )
        })}
      </nav>
      <button className="notes-fab icon-btn" onClick={() => setNotes(true)} aria-label="Notas e lembretes"><NotebookPen size={20} /></button>
      {notes && <Sheet side title="Notas e lembretes" onClose={() => setNotes(false)}><Notes /></Sheet>}
      <main key={tab}>
        {tab === 'produtos' ? <Products />
          : tab === 'imprimir' ? <Prints />
          : tab === 'vendas' ? <Sales />
          : tab === 'calendario' ? <><header className="top"><h1>Calendário</h1></header><Calendar onSell={() => go('vendas')} /></>
          : tab === 'filamentos' ? <Filaments />
          : tab === 'gastos' ? <Expenses back={home} />
          : tab === 'analise' ? <Analysis back={home} />
          : tab === 'config' ? <Config back={home} />
          : <Home go={go} />}
      </main>
      <nav className="tabs float" aria-label="Seções">
        {([['inicio', 'Início', House], null, ['produtos', 'Estoque', Package]] as const).map(item => {
          if (!item) return (
            <button key="add" className="add" onClick={() => setMenu('bottom')} aria-expanded={menu !== null} aria-controls="sm-panel" aria-label="Abrir menu">
              <Plus size={28} strokeWidth={2.2} aria-hidden />
            </button>
          )
          const [id, label, Icon] = item
          return (
            <button key={id} className={tab === id ? 'on' : ''} onClick={() => go(id)} aria-label={label} aria-current={tab === id ? 'page' : undefined}>
              <Icon size={24} strokeWidth={tab === id ? 2.2 : 1.8} aria-hidden />
            </button>
          )
        })}
      </nav>
    </>
  )
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  return (
    <>
      {session === undefined ? null : session ? <Shell /> : <Login />}
      <Toaster />
    </>
  )
}
