import { useEffect, useRef, useState } from 'react'
import { fullUrl } from './photo'

/** O QR do envio em ecrã inteiro, sempre sobre branco, para ler no balcão. */
export default function QrView({ path, title, onReplace, onClose }: { path: string; title: string; onReplace: (file: File) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState<string | null>() // undefined = a carregar, null = falhou
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  useEffect(() => { setUrl(undefined); fullUrl(path).then(setUrl, () => setUrl(null)) }, [path])
  return (
    <dialog ref={ref} className="qr-view" aria-label={`QR do envio ${title}`} onClose={onClose}>
      <p><strong>{title}</strong></p>
      {url ? <img src={url} alt="QR code do envio" /> : <p className="qr-wait">{url === null ? 'Não consegui abrir o QR. Verifique a internet.' : 'Abrindo…'}</p>}
      <div className="qr-actions">
        <label className="qr-btn">Trocar imagem<input className="sr-only" type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) onReplace(f) }} /></label>
        {/* fora da app o iPhone deixa ampliar com dois dedos */}
        {url && <a className="qr-btn" href={url} target="_blank" rel="noreferrer">Ampliar</a>}
        <button type="button" className="qr-btn main" onClick={() => ref.current?.close()}>Fechar</button>
      </div>
    </dialog>
  )
}
