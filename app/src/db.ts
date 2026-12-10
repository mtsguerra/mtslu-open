import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { toast } from './toast'
import type { Use } from './cost'

export type Settings = {
  id: number; energy_eur_kwh: number; printer_watts: number
  mode: 'stock' | 'order'; target_margin: number; low_stock_g: number; energy_estimated: boolean
}
export type Profile = { id: string; name: string }
export type Filament = { id: number; name: string; material: string; eur_per_kg: number; stock_g: number }
export type Product = {
  id: number; name: string; grams: number | null; print_minutes: number | null; sale_price: number | null; packaging_eur: number; packaging_id: number | null
  default_filament_id: number | null; makerworld_url: string | null; active: boolean
  uses: Use[]; stock_adjust: number; photo: string | null; photo_full: string | null; folder: string | null; albums: Record<string, string>; code?: string | null
}
export type Print = {
  id: number; product_id: number | null; filament_id: number; quantity: number
  grams: number; minutes: number; success: boolean; printed_at: string; uses: Use[]; note?: string | null
}
export type Sale = {
  id: number; product_id: number; quantity: number; unit_price: number; fees: number
  customer: string | null; paid: boolean; sold_at: string; channel: string; received_by: string; packaging_id: number | null; prepared_at: string | null; shipped_at?: string | null; done_at?: string | null; lot?: string | null; qr?: string | null
}
export type Packaging = { id: number; name: string; eur_each: number; stock: number }
export type Idea = { id: number; name: string; url: string; created_by: string; created_at: string }
export type Note = { id: number; body: string; due: string | null; done: boolean; created_by: string; created_at: string }
export type Expense = { id: number; category: string; description: string | null; amount: number; spent_at: string; paid_by: string }

let channels = 0

// shortcut: carrega a tabela toda e filtra no cliente; paginar quando passar de alguns milhares de linhas.
export function useRows<T>(table: string) {
  const [rows, setRows] = useState<T[]>([])
  const [loaded, setLoaded] = useState(false)
  const reload = useCallback(() => {
    supabase.from(table).select().order('id', { ascending: false }).then(({ data, error }) => {
      if (error) toast(error.message, 'error')
      else setRows(data as T[])
      setLoaded(true)
    })
  }, [table])
  useEffect(reload, [reload])
  // Tempo real: qualquer alteração (do outro telemóvel, ou de um trigger) recarrega a tabela.
  useEffect(() => {
    const ch = supabase.channel(`rt-${channels++}-${table}`)
    ch.on('postgres_changes', { event: '*', schema: 'public', table }, reload)
    ch.subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [table, reload])
  return [rows, reload, loaded] as const
}

/** Corre uma escrita; avisa do erro (ou do sucesso, se houver mensagem) e devolve se correu bem. */
export async function save(q: PromiseLike<{ error: { message: string } | null }>, done?: string) {
  const { error } = await q
  if (error) toast(error.message, 'error')
  else if (done) toast(done)
  return !error
}

// euros ficam no formato pt-PT ("14,00 €"): em pt-BR o símbolo vai à frente ("€ 14,00")
export const eur = (n: number) => n.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })
export const grams = (g: number) => (Math.abs(g) >= 1000 ? `${(g / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg` : `${Math.round(g)} g`)
export const hm = (min: number) => `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}`
export const day = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
export { num } from './cost' // sem dependências do Supabase, para os testes
export const thisMonth = (iso: string) => {
  const d = new Date(iso), n = new Date()
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth()
}
export const monthName = () => new Date().toLocaleDateString('pt-BR', { month: 'long' }).replace(/^./, c => c.toUpperCase())

/** Apaga e deixa 5 s para anular (volta a inserir a linha, sem o id; o trigger do stock refaz as contas). */
export async function removeWithUndo(table: string, row: { id: number }, msg: string, reload: () => void) {
  if (!(await save(supabase.from(table).delete().eq('id', row.id)))) return
  reload()
  const rest = Object.fromEntries(Object.entries(row as Record<string, unknown>).filter(([k]) => k !== 'id'))
  toast(msg, 'ok', { label: 'Desfazer', run: async () => { if (await save(supabase.from(table).insert(rest), 'Restaurado')) reload() } })
}
