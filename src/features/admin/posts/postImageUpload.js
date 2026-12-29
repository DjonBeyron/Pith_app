import { uploadToR2 } from '../../../shared/lib/r2.js'

// Фото для поста: проверка файла, сжатие на устройстве и загрузка в R2 тем же путём, что остальные файлы админки (shared/lib/r2.js).
// Картинка ужимается до MAX_SIDE по длинной стороне и сохраняется в WebP (браузер не умеет — JPEG): фото из генератора весит 1–3 МБ,
// после сжатия — 60–200 КБ. Если сжатый файл не меньше исходного, грузится исходный.
export const MAX_FILE_MB = 15
export const MAX_SIDE = 1280
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** Почему файл не годится: 'type' | 'big' | null */
export const imageProblem = file => (!file || !TYPES.includes(file.type) ? 'type' : file.size > MAX_FILE_MB * 1024 * 1024 ? 'big' : null)

/** Размеры после сжатия: длинная сторона не больше MAX_SIDE, пропорции те же */
export function fitSize(w, h, max = MAX_SIDE) {
  const k = Math.min(1, max / Math.max(w, h, 1))
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}

const toBlob = (canvas, type, q) => new Promise(resolve => canvas.toBlob(resolve, type, q))

export async function compressImage(file) {
  try {
    const bmp = await createImageBitmap(file)
    const { w, h } = fitSize(bmp.width, bmp.height)
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    canvas.getContext('2d').drawImage(bmp, 0, 0, w, h)
    bmp.close?.()
    let blob = await toBlob(canvas, 'image/webp', 0.84)
    if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.86)
    if (!blob || blob.size >= file.size) return file
    return new File([blob], `post-${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, { type: blob.type })
  } catch { return file } // не получилось сжать — грузим как есть
}

/** Файл → адрес картинки в R2 */
export async function uploadPostImage(file, { compress = compressImage, upload = uploadToR2 } = {}) {
  return upload(await compress(file))
}
