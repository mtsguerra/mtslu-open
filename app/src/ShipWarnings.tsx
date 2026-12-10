import { ChevronRight, Truck } from 'lucide-react'
import type { Product, Profile, Sale } from './db'
import { shipSoon } from './stats'
import { saleCoder } from './screens/Sales'

const when = (days: number) => (days === 0 ? 'Enviar hoje' : days === 1 ? 'Enviar amanhã' : `Enviar em ${days} dias`)

/** Um aviso por venda com o prazo de envio a chegar (Início e Calendário). Tocar leva a Vender. */
export default function ShipWarnings({ sales, products, people, onSell }: { sales: Sale[]; products: Product[]; people: Profile[]; onSell: () => void }) {
  const code = saleCoder(sales, products, people)
  return shipSoon(sales).map(({ sale: x, days }) => (
    <button key={x.id} type="button" className={`ship-warn ${days <= 1 ? 'now' : ''}`} onClick={onSell}>
      <Truck size={22} aria-hidden />
      <span>
        <strong>{when(days)}</strong>
        <small>{x.quantity}× {products.find(p => p.id === x.product_id)?.name} · {code(x)}{x.customer ? ` · ${x.customer}` : ''}</small>
      </span>
      <ChevronRight size={18} aria-hidden />
    </button>
  ))
}
