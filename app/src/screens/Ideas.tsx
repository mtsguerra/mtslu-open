import { useState, type FormEvent } from 'react'
import { ExternalLink, Trash2 } from 'lucide-react'
import { nameFromUrl } from '../cost'
import { removeWithUndo, save, type Idea } from '../db'
import { toast } from '../toast'
import { supabase } from '../supabase'
import { Fold, More } from '../ui'

const domain = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }

/** "Para ver depois": links de produtos a avaliar, partilhados pelos dois. */
export default function Ideas({ ideas, reload, onCreate }: { ideas: Idea[]; reload: () => void; onCreate: (idea: Idea) => void }) {
  const [busy, setBusy] = useState(false) // um toque duplo não guarda o link duas vezes
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget, f = new FormData(form)
    const url = String(f.get('url')).trim()
    if (!/^https?:\/\//i.test(url)) return toast('Cole um link que comece por http.', 'error')
    if (busy) return
    setBusy(true)
    const ok = await save(supabase.from('ideas').insert({ url, name: String(f.get('name')).trim() || nameFromUrl(url) || domain(url) }), 'Link guardado')
    setBusy(false)
    if (ok) { form.reset(); reload() }
  }
  return (
    <Fold id="ideias" title={<>Para ver depois <span className="count">{ideas.length}</span></>} open={false}>
      <form className="id-add" onSubmit={add}>
        <input name="url" type="url" inputMode="url" placeholder="Cole o link" aria-label="Link do produto" required autoComplete="off" />
        <input name="name" placeholder="Nome (opcional)" aria-label="Nome (opcional)" autoComplete="off" />
        <button className="pill st-go" disabled={busy}>Guardar</button>
      </form>
      {ideas.length > 0 && (
        <div className="group">
          <More items={ideas}>{x => (
            <div key={x.id} className="cell id-row">
              <a className="cell-main" href={x.url} target="_blank" rel="noreferrer">
                <strong>{x.name}</strong>
                <small>{domain(x.url)} <ExternalLink size={12} aria-hidden /></small>
              </a>
              <button className="pill id-make" onClick={() => onCreate(x)}>Criar produto</button>
              <button className="icon-btn quiet" onClick={() => removeWithUndo('ideas', x, 'Link excluído', reload)} aria-label={`Excluir ${x.name}`}><Trash2 size={18} /></button>
            </div>
          )}</More>
        </div>
      )}
    </Fold>
  )
}
