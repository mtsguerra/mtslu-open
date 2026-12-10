import { useState, type FormEvent } from 'react'
import { CalendarDays, Check, Trash2 } from 'lucide-react'
import { removeWithUndo, save, useRows, type Note, type Profile } from './db'
import { supabase } from './supabase'
import { dayKeyOf } from './stats'
import { More } from './ui'

const short = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })

/** Notas e lembretes, partilhados pelos dois. Com `day`, mostra e cria só as desse dia (no calendário);
 *  sem ele, todas: por fazer primeiro (as com dia mais cedo à frente), feitas no fim. */
export default function Notes({ day }: { day?: string }) {
  const [notes, reload] = useRows<Note>('notes')
  const [people] = useRows<Profile>('profiles')
  const who = new Map(people.map(p => [p.id, p.name]))
  const [busy, setBusy] = useState(false)
  const today = dayKeyOf(new Date())
  const list = (day ? notes.filter(n => n.due === day) : notes)
    .toSorted((a, b) => Number(a.done) - Number(b.done) || (a.due ?? '9999').localeCompare(b.due ?? '9999') || b.id - a.id)

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget, f = new FormData(form)
    const body = String(f.get('body')).trim()
    if (!body || busy) return
    setBusy(true)
    const ok = await save(supabase.from('notes').insert({ body, due: day ?? (String(f.get('due') ?? '') || null) }), 'Nota guardada')
    setBusy(false)
    if (ok) { form.reset(); reload() }
  }
  const toggle = async (n: Note) => { if (await save(supabase.from('notes').update({ done: !n.done }).eq('id', n.id))) reload() }

  const row = (n: Note) => (
    <div key={n.id} className={`cell note ${n.done ? 'done' : ''} ${!n.done && n.due && n.due <= today ? 'due' : ''}`}>
      <button className="icon-btn quiet note-check" onClick={() => toggle(n)} aria-label={n.done ? 'Marcar por fazer' : 'Marcar como feita'} aria-pressed={n.done}><Check size={14} strokeWidth={3} /></button>
      <span className="cell-main"><strong>{n.body}</strong><small>{[n.due && short(n.due), who.get(n.created_by)].filter(Boolean).join(' · ')}</small></span>
      <button className="icon-btn quiet" onClick={() => removeWithUndo('notes', n, 'Nota apagada', reload)} aria-label="Apagar nota"><Trash2 size={18} /></button>
    </div>
  )

  return (
    <div className="notes">
      <form className="notes-add" onSubmit={add}>
        <input name="body" placeholder={day ? 'Nota para este dia' : 'Nova nota ou lembrete'} autoComplete="off" aria-label="Texto da nota" maxLength={500} />
        {!day && <label className="notes-due"><CalendarDays size={18} aria-hidden /><input name="due" type="date" aria-label="Dia do lembrete (opcional)" /></label>}
        <button className="pill st-go" disabled={busy}>Adicionar</button>
      </form>
      {list.length === 0 ? <p className="group notes-none">Sem notas{day ? ' neste dia' : ''}.</p> : (
        <div className="group">{day ? <More items={list}>{row}</More> : list.map(row)}</div>
      )}
    </div>
  )
}
