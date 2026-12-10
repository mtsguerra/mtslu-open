import { useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Check, ChevronLeft, Disc3, LogOut, Store, Zap } from 'lucide-react'
import { eur, num, save, useRows, type Settings } from '../db'
import { minPrice } from '../cost'
import { toast } from '../toast'
import { supabase } from '../supabase'
import { Group, Skeleton } from '../ui'

const Section = ({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) => (
  <section className="cf-sec">
    <h2 className="cf-title"><span className="cf-icon" aria-hidden>{icon}</span>{title}</h2>
    {children}
  </section>
)

export default function Config({ back }: { back: () => void }) {
  const [settings, reload, loaded] = useRows<Settings>('settings')
  const s = settings[0]
  const formRef = useRef<HTMLFormElement>(null)
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const [, redraw] = useState(0) // as pré-visualizações leem o formulário a cada alteração
  const f = formRef.current ? new FormData(formRef.current) : null
  const kwh = f ? num(f.get('kwh')) : s?.energy_eur_kwh ?? NaN
  const watts = f ? num(f.get('watts')) : s?.printer_watts ?? NaN
  const margin = f ? num(f.get('margin')) : Math.round((s?.target_margin ?? 0) * 100)
  const mode = f ? String(f.get('mode')) : s?.mode
  const hour = (watts / 1000) * kwh

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const row = { energy_eur_kwh: num(f.get('kwh')), printer_watts: num(f.get('watts')), mode: String(f.get('mode')), target_margin: num(f.get('margin')) / 100, low_stock_g: num(f.get('low')), energy_estimated: f.get('estimated') === 'on' }
    if (!(row.energy_eur_kwh >= 0) || !(row.printer_watts > 0) || !(row.target_margin >= 0 && row.target_margin < 1) || !(row.low_stock_g >= 0)) return toast('Valores inválidos.', 'error')
    if (await save(supabase.from('settings').update(row).eq('id', 1), 'Salvo')) { reload(); setDirty(false); setSaved(true); setTimeout(() => setSaved(false), 1600) }
  }

  return (
    <div className="cf">
      <button className="back" onClick={back}><ChevronLeft size={22} aria-hidden /> Início</button>
      <header className="top"><h1>Configurações</h1></header>
      {!loaded ? <Skeleton rows={2} /> : s && (
        <form ref={formRef} className="cf-form" onSubmit={submit} onChange={() => { setDirty(true); redraw(x => x + 1) }} key={s.id}>
          <Section icon={<Zap size={16} />} title="Eletricidade">
            <div className="group form">
              <div className="fields">
                <label className="field">Preço da luz €/kWh<input name="kwh" inputMode="decimal" defaultValue={String(s.energy_eur_kwh).replace('.', ',')} /></label>
                <label className="field">Impressora em W<input name="watts" inputMode="decimal" defaultValue={s.printer_watts} /></label>
              </div>
              <p className="cf-live"><span>Uma hora imprimindo custa</span><b key={hour}>{hour >= 0 ? eur(hour) : '—'}</b></p>
              <label className="toggle"><input type="checkbox" role="switch" name="estimated" defaultChecked={s.energy_estimated} /><span>Preço da luz ainda é uma estimativa<small>Os custos aparecem com *</small></span></label>
              <small className="hint">O preço está na conta. A A1 com PLA gasta cerca de 100 W; uma tomada com medidor dá o valor real.</small>
            </div>
          </Section>

          <Section icon={<Store size={16} />} title="Negócio">
            <div className="group form">
              <div className="segmented" role="radiogroup" aria-label="Como trabalham">
                {([['stock', 'Para estoque'], ['order', 'Sob encomenda']] as const).map(([v, l]) => (
                  <label key={v} className={mode === v ? 'on' : ''}><input type="radio" name="mode" value={v} defaultChecked={s.mode === v} className="sr-only" />{l}</label>
                ))}
              </div>
              <small className="hint">{mode === 'order' ? 'A venda registra a impressão: não há peças prontas esperando.' : 'Imprime antes e vende o que está pronto.'}</small>
              <label className="field">Margem pretendida
                <span className="cf-range">
                  <input type="range" name="margin" min={0} max={95} step={1} defaultValue={Math.round(s.target_margin * 100)} style={{ '--v': `${(margin / 95) * 100}%` } as CSSProperties} />
                  <b>{margin} %</b>
                </span>
              </label>
              <p className="cf-live"><span>Por cada 1,00 € de custo, vender por pelo menos</span><b key={margin}>{margin >= 0 && margin < 100 ? eur(minPrice(1, margin / 100)) : '—'}</b></p>
            </div>
          </Section>

          <Section icon={<Disc3 size={16} />} title="Filamento">
            <div className="group form">
              <label className="field">Avisar quando um rolo tiver menos de (g)<input name="low" inputMode="numeric" defaultValue={s.low_stock_g} /></label>
            </div>
          </Section>

          <button className={`primary cf-save ${saved ? 'done' : ''} ${dirty ? 'float' : ''}`} disabled={!dirty}>{saved ? <><Check size={20} aria-hidden /> Salvo</> : dirty ? 'Salvar alterações' : 'Sem alterações'}</button>
        </form>
      )}
      <Group>
        <button className="cell link danger" onClick={() => supabase.auth.signOut()}><LogOut size={20} className="cell-icon" aria-hidden /> Sair da conta</button>
      </Group>
      <p className="cf-foot"><img src="/icon.svg" alt="" width={28} height={28} /> mtslu · oficina de impressão 3D</p>
    </div>
  )
}
