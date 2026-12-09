// Ключ озвучки реплики финала: текст без регистра, «___» (дырок подсказки) и лишних пробелов. Отдельный файл: его берут и карта озвучки (dialogVoice.js), и урок с Питом (lesson/) — без круга импортов.
export const voiceKey = text => String(text ?? '').toLowerCase().replace(/_+/g, ' ').replace(/\s+/g, ' ').trim()
export const spokenText = text => String(text ?? '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim()
