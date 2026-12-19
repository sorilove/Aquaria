import type * as T from 'three'

// Picking is sparse. Read only the clicked texel from the decoded WebP
// instead of retaining a second RGBA buffer for every species and plant.
let read: CanvasRenderingContext2D | null = null
export function visibleAt(map: T.Texture, u: number, v: number, alpha: number) {
  if (!read) {
    const sample = document.createElement('canvas')
    sample.width = sample.height = 1
    read = sample.getContext('2d', { willReadFrequently: true })
    if (!read) return true
    read.imageSmoothingEnabled = false
    read.globalCompositeOperation = 'copy'
  }
  const im = map.image as HTMLImageElement
  const x = Math.min(im.width - 1, Math.max(0, Math.floor(u * im.width)))
  const y = Math.min(im.height - 1, Math.max(0, Math.floor((1 - v) * im.height)))
  read.drawImage(im, x, y, 1, 1, 0, 0, 1, 1)
  return read.getImageData(0, 0, 1, 1).data[3] >= alpha * 255
}
