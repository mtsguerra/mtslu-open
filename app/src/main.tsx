import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { toast } from './toast'

// Fundo do computador em WebGL (versão económica). Só se descarrega com ecrã ≥ 900 px: no telemóvel nunca há WebGL.
const fabric = document.querySelector<HTMLElement>('.fabric')
if (fabric && matchMedia('(min-width: 900px)').matches) import('./fabricGl').then(m => m.startFabric(fabric))

// Versão nova publicada: uma janela já aberta (ou a app no iPhone) não a vê sem recarregar. Ao voltar à app, compara o
// ficheiro principal com o publicado e avisa (sem recarregar sozinho, para não perder um formulário a meio); volta a avisar
// sempre que se regressa à app enquanto a versão for outra.
const mine = document.querySelector<HTMLScriptElement>('script[src*="/assets/index-"]')?.src
if (mine) document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') return
  const html = await fetch('/', { cache: 'no-store' }).then(r => r.text()).catch(() => '')
  const now = html.match(/\/assets\/index-[\w-]+\.js/)?.[0]
  if (now && !mine.endsWith(now)) { toast('Nova versão do app', 'ok', { label: 'Atualizar', run: () => location.reload() }) }
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
