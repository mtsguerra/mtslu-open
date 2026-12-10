import { supabase } from './supabase'
import { toast } from './toast'

/** Foto de um produto: miniatura na linha (data URL) e, à parte, a versão grande no Storage. */
export type Pic = { photo: string | null; photo_full: string | null; blob?: Blob }

const bucket = () => supabase.storage.from('fotos')

function draw(img: ImageBitmap, side: number) {
  const k = Math.min(1, side / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  const g = c.getContext('2d')!
  g.fillStyle = '#fff' // o JPEG não tem transparência: sem isto um PNG transparente ficava preto
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(img, 0, 0, c.width, c.height)
  return c
}

/** Reduz no telemóvel: miniatura 480 px (~30 KB) e grande 1600 px (~250 KB, nítida no ecrã inteiro). */
export async function shrink(file: File): Promise<Pic> {
  const img = await createImageBitmap(file)
  const photo = draw(img, 480).toDataURL('image/jpeg', 0.75)
  // JPEG e não WebP: o Safari do iPhone pode não gravar WebP no canvas.
  const blob = await new Promise<Blob>((ok, ko) => draw(img, 1600).toBlob(b => (b ? ok(b) : ko(new Error('toBlob'))), 'image/jpeg', 0.85))
  img.close()
  return { photo, photo_full: null, blob }
}

/** Sobe a foto grande nova, se houver. Devolve as colunas a gravar, ou null se falhou. */
export async function storePic({ photo, photo_full, blob }: Pic) {
  if (!blob) return { photo, photo_full }
  const path = `${crypto.randomUUID()}.jpg`
  const { error } = await bucket().upload(path, blob, { contentType: 'image/jpeg' })
  if (error) { toast(`A foto não subiu: ${error.message}`, 'error'); return null }
  return { photo, photo_full: path }
}

/** Captura com o QR do envio: inteira (sem cortar), 1200 px e pouca compressão para se conseguir ler.
 *  Sobe-a e devolve o caminho no Storage, ou null se falhou. */
export async function storeQr(file: File) {
  let blob: Blob
  try {
    const img = await createImageBitmap(file)
    blob = await new Promise<Blob>((ok, ko) => draw(img, 1200).toBlob(b => (b ? ok(b) : ko(new Error('toBlob'))), 'image/jpeg', 0.92))
    img.close()
  } catch { toast('Não consegui ler essa imagem.', 'error'); return null }
  return (await storePic({ photo: null, photo_full: null, blob }))?.photo_full ?? null
}

/** Depois de gravar: apaga do Storage a foto grande que deixou de ser usada. */
export const dropOld = (old: string | null, now: string | null) => { if (old && old !== now) bucket().remove([old]) }

/** Link temporário (1 h) para abrir a foto grande. */
export const fullUrl = async (path: string) => (await bucket().createSignedUrl(path, 3600)).data?.signedUrl ?? null
