import { createClient } from '@supabase/supabase-js'
import { demoClient } from './demo'

// "Manter sessão iniciada" (por omissão sim): a sessão fica no localStorage; sem isso, só até fechar a app.
export const REMEMBER = 'mtslu-lembrar'
const store = () => (localStorage.getItem(REMEMBER) === '0' ? sessionStorage : localStorage)

export const supabase = import.meta.env.DEV && new URLSearchParams(location.search).has('demo')
  ? demoClient()
  : createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
      auth: {
        storage: {
          getItem: k => store().getItem(k),
          setItem: (k, v) => store().setItem(k, v),
          removeItem: k => { localStorage.removeItem(k); sessionStorage.removeItem(k) },
        },
      },
    })
