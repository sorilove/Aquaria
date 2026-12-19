import * as T from 'three'
import type { Tank } from '../world/catalog.ts'

interface Picture {
  tank: Tank
  blob: Blob
}
const table = 'pictures'
// Photos never leave the browser. Store only a resized, metadata-free copy,
// separate from the small JSON settings saved after every slider adjustment.
async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('aquaria.photos', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(table, { keyPath: 'tank' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = request.onblocked = () => reject(request.error)
  })
}
async function transact<R>(job: (store: IDBObjectStore) => IDBRequest<R>): Promise<R> {
  const db = await database()
  try {
    return await new Promise<R>((resolve, reject) => {
      const tx = db.transaction(table, 'readwrite')
      const result = job(tx.objectStore(table))
      tx.oncomplete = () => resolve(result.result)
      tx.onabort = tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

async function fit(file: File) {
  const url = URL.createObjectURL(file)
  const img = new Image()
  try {
    img.src = url
    await img.decode()
    const factor = Math.min(1, 2840 / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * factor))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * factor))
    const c = canvas.getContext('2d', { alpha: false })!
    c.imageSmoothingQuality = 'high'
    c.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지를 읽을 수 없습니다.'))), 'image/webp', 0.93),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

export class Photos {
  urls = new Map<Tank, string>()
  private active?: T.Texture
  private src = ''
  async restore() {
    try {
      const all: Picture[] = await transact((s) => s.getAll())
      for (const p of all) this.urls.set(p.tank, URL.createObjectURL(p.blob))
    } catch {
      /* The built-in backgrounds also work without IndexedDB. */
    }
  }
  async set(tank: Tank, file?: File) {
    const blob = file ? await fit(file) : null
    const previous = this.urls.get(tank)
    let saved = true
    try {
      if (blob) await transact((s) => s.put({ tank, blob }))
      else await transact((s) => s.delete(tank))
    } catch {
      if (!blob) throw new Error('사진을 삭제할 수 없습니다.')
      saved = false
    }
    if (previous) URL.revokeObjectURL(previous)
    if (blob) this.urls.set(tank, URL.createObjectURL(blob))
    else this.urls.delete(tank)
    return saved
  }
  activate(tank: Tank, maps: Record<string, T.Texture>, refresh: () => void) {
    const url = this.urls.get(tank)
    if (url === this.src) return
    this.active?.dispose()
    this.active = undefined
    delete maps.photo
    this.src = url || ''
    if (!url) return
    new T.TextureLoader().load(url, (texture) => {
      if (url !== this.src) {
        texture.dispose()
        return
      }
      texture.colorSpace = T.SRGBColorSpace
      texture.anisotropy = 4
      maps.photo = this.active = texture
      refresh()
    })
  }
}
