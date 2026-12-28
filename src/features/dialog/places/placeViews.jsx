// Вид мест из placeRegistry.js: стена за собеседником (Backdrop, sign — надпись вывески) и значки перехода в сцену (icons). Нет записи у места — берётся вид кафе.
import { Pizza, Coffee } from 'lucide-react'
import DialogBackdrop from '../ui/DialogBackdrop.jsx'

const VIEWS = { cafe: { Backdrop: DialogBackdrop, icons: [Pizza, Coffee] } }
export const placeView = id => VIEWS[id] ?? VIEWS.cafe
