import { useEffect, useState } from 'react'
import { loadCefr } from './loadCefr.js'

// Словарь уровней для формы: null, пока грузится или если не загрузился (форма работает и без него)
export function useCefr(load = loadCefr) {
  const [cefr, setCefr] = useState(null)
  useEffect(() => { let live = true; load().then(m => { if (live) setCefr(m) }); return () => { live = false } }, [load])
  return cefr
}
