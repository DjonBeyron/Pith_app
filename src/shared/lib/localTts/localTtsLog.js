// Журнал локальной озвучки на этом устройстве (в памяти вкладки): каждый запрос к пускателю и серверу на ПК, ответы и сбои. Уходит в GitHub кнопкой «📤 Лог озвучки» (localTtsReport.js).
const lines = []
export function ttsLog(text) { lines.push(`${new Date().toISOString().slice(11, 23)} ${text}`); if (lines.length > 400) lines.shift() }
export const ttsLogLines = () => lines.slice()
