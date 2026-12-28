import {
  MessageSquare, Mic, PlayCircle, Video, Image, Smile,
  Info, Pin, SpellCheck, Layers, Images, UserPlus, Table2, SmilePlus, Link2, Smartphone,
  PenLine, Keyboard, Speech, Cat, DoorOpen, Bot, MessageCircleQuestion, MessageCircleReply, MessageCircleWarning, ClipboardCheck,
} from 'lucide-react'

// Справочник типов нод канваса (вынесен из NodeTypeSelect.jsx: react-refresh
// требует, чтобы файл компонента экспортировал только компоненты).
// group — для группировки в выпадающем меню выбора типа (см. isGroupStart
// ниже): 'content' — обычная доставка сообщения, 'interactive' — нода с
// проверкой ответа пользователя.
export const NODE_TYPES = [
  { value: 'text',            label: 'Текстовое сообщение', icon: MessageSquare, color: '#7a7a96', group: 'content' },
  { value: 'audio',           label: 'Голосовое сообщение', icon: Mic,           color: '#6a9ec4', group: 'content' },
  { value: 'circle',          label: 'Видеосообщение',      icon: PlayCircle,    color: '#c47e7e', group: 'content' },
  { value: 'video',           label: 'Видео',               icon: Video,         color: '#9a7abc', group: 'content' },
  { value: 'scene',           label: 'Сцена',              icon: Cat,           color: '#d4a03a', group: 'content' },
  { value: 'photo',           label: 'Фото',                icon: Image,         color: '#6aaa6a', group: 'content' },
  { value: 'sticker',         label: 'Стикер',              icon: Smile,         color: '#c87850', group: 'content' },
  { value: 'reaction',        label: 'Реакция на сообщение', icon: SmilePlus,    color: '#c85a8a', group: 'content' },
  { value: 'system',          label: 'Системное сообщение', icon: Info,          color: '#6a7a8a', group: 'content' },
  { value: 'pin_message',     label: 'Закрепить сообщение', icon: Pin,           color: '#aa8830', group: 'content' },
  { value: 'lesson_ref',      label: 'Ссылка на урок/модуль', icon: Link2,       color: '#5a9ac8', group: 'content' },
  { value: 'rotate_phone',    label: 'Переверни телефон',   icon: Smartphone,    color: '#4aa89a', group: 'content' },
  { value: 'word_choice',     label: 'Выбери слово',        icon: SpellCheck,    color: '#c89050', group: 'interactive' },
  { value: 'phrase_assembly', label: 'Собери фразу',        icon: Layers,        color: '#3a9888', group: 'interactive' },
  { value: 'fill_blanks',     label: 'Составь предложение', icon: PenLine,       color: '#c45a7a', group: 'interactive' },
  { value: 'type_word',       label: 'Напечатай слово',     icon: Keyboard,      color: '#b8a040', group: 'interactive' },
  { value: 'say_phrase',      label: 'Сказать фразу',       icon: Speech,        color: '#d4684a', group: 'interactive' },
  { value: 'table',           label: 'Таблица',             icon: Table2,        color: '#8a6fd4', group: 'interactive' },
  { value: 'photo_choice',    label: 'Выбрать фото',        icon: Images,        color: '#2a94b4', group: 'interactive' },
  { value: 'registration',   label: 'Регистрация',          icon: UserPlus,      color: '#4a8ab4', group: 'interactive' },
]

// Ноды сцены финала-диалога. В список типов обычного урока НЕ входят: доступны только на холсте вкладки «Финал» (FinalCanvas.jsx отдаёт FINAL_NODE_TYPES
// через NodeTypeListContext.js), в уроке их нет ни в меню, ни в плеере. Сами ноды — те же CanvasNode (nano / mini / max, порты, связи), свой только редактор содержимого.
export const DIALOG_NODE_TYPES = [
  { value: 'dlg_auto',  label: 'Пит: сообщение приложения (авто)', icon: Bot,              color: '#8a90a0', group: 'dialog' },
  { value: 'dlg_go',    label: 'Кнопка: в сцену',          icon: DoorOpen,               color: '#8a90a0', group: 'dialog' },
  { value: 'dlg_ask',   label: 'Собеседник спрашивает',    icon: MessageCircleQuestion,  color: '#5b8def', group: 'dialog' },
  { value: 'dlg_say',   label: 'Ответ ученика',            icon: MessageCircleReply,     color: '#3fbf7f', group: 'dialog' },
  { value: 'dlg_mia',   label: 'Собеседник: если ответа нет или он не понят', icon: MessageCircleWarning,  color: '#e2605c', group: 'dialog' },
  { value: 'dlg_outro', label: 'Разбор Пита после сцены',  icon: ClipboardCheck,         color: '#b6fe3b', group: 'dialog' },
]
// Что можно поставить на холст финала: сообщения чата Пита (те же ноды, что в уроке) и ноды сцены
export const FINAL_NODE_TYPES = [...NODE_TYPES.filter(t => ['text', 'audio', 'circle', 'system'].includes(t.value)), ...DIALOG_NODE_TYPES]

export const TYPE_COLOR = Object.fromEntries([...NODE_TYPES, ...DIALOG_NODE_TYPES].map(t => [t.value, t.color]))

// Короткие имена — для подписи на дальнем зуме. Полные («Текстовое сообщение»)
// туда не влезают: нода там шириной в палец, а подпись должна читаться целиком
export const TYPE_SHORT = {
  text: 'Текст', audio: 'Голос', circle: 'Кружок', video: 'Видео', scene: 'Сцена', photo: 'Фото',
  sticker: 'Стикер', reaction: 'Реакция', system: 'Система', pin_message: 'Закреп',
  word_choice: 'Слово', phrase_assembly: 'Фраза', fill_blanks: 'Пропуски', type_word: 'Печать', say_phrase: 'Речь', table: 'Таблица',
  photo_choice: 'Фото-выбор', registration: 'Регистрация',
  lesson_ref: 'Ссылка', rotate_phone: 'Поверни',
  dlg_auto: 'Авто', dlg_go: 'В сцену', dlg_ask: 'Мия', dlg_say: 'Ответ', dlg_mia: 'Если не так', dlg_outro: 'Разбор',
}

// true для первого элемента новой группы (кроме самой первой) — используется
// в NodeTypeSelect.jsx/InsertNodeButton.jsx, чтобы отделить группы отступом
// в выпадающем меню выбора типа
export function isGroupStart(index, list = NODE_TYPES) {
  return index > 0 && list[index].group !== list[index - 1].group
}

// Смешивает цвет типа с тёмной базой ноды (#12141a) вместо rgba-прозрачности,
// чтобы фон оставался тёмным независимо от того, что под ним. Общая для
// canvas (CanvasNode.jsx) и продакшен-списка (ProductionRow.jsx) — фон ноды
// должен выглядеть одинаково в обоих редакторах одних и тех же данных.
export function colorBg(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  const br = 18, bg = 20, bb = 26  // #12141a
  return `rgb(${Math.round(br + (r - br) * alpha)},${Math.round(bg + (g - bg) * alpha)},${Math.round(bb + (b - bb) * alpha)})`
}
