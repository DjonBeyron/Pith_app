// Темп чата финала — ПРАВИЛА ЧАТА УРОКА (владелец 2026-12-19: «чтобы это работало как мой оригинальный чат»): прошлое сообщение отыграло — сразу точки «печатает» и через TYPING_MS
// приходит следующее (player/useGraphPlayer.js). Своего «тем дольше, чем длиннее текст» нет.
// Первое сообщение (владелец 2026-12-24): точки со звуком, через FIRST_TYPING_MS — кружок; точки показываются, когда звук готов, но не позже FIRST_SOUND_WAIT_MS от входа.
// После текста Пита (владелец 2026-12-25): пока ученик его читает, Пит «печатает» следующее — точки и звук держатся время чтения (readMs) + 20 %, не меньше TYPING_MS и не больше READ_MAX_MS.
// Так же перед панелью выбора. Тишина перед точками — только после «картинки»-итога: кружок приходит через AFTER_REPORT_MS (владелец: «через 4 сек»).
// Панель выбора — как следующая нода урока: точки, потом подъём.
export const TYPING_MS = 1400
export const FIRST_TYPING_MS = 1500
export const FIRST_SOUND_WAIT_MS = 900
export const AFTER_REPORT_MS = 4000
export const READ_WORD_MS = 280 // ≈215 слов в минуту — средний темп чтения по-русски про себя
export const READ_EXTRA = 1.2
export const READ_MAX_MS = 7000

/** За сколько читается текст: слова и числа, слово длиннее семи букв — за полтора; эмодзи и знаки не считаются */
export const readMs = text => (String(text ?? '').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? []).reduce((ms, w) => ms + READ_WORD_MS * (w.length > 7 ? 1.5 : 1), 0)

/** Сколько держать точки после сообщения prev: после текста — пока его читают, после остального — обычные */
export const dotsMs = prev => (prev?.kind === 'text' ? Math.round(Math.min(READ_MAX_MS, Math.max(TYPING_MS, readMs(prev.text) * READ_EXTRA))) : TYPING_MS)

/** Сколько идут точки перед сообщением m (first — первое в ленте, prev — прошлое); ответ ученика приходит без точек */
export const typingMs = (m, first = false, prev = null) => (m?.kind === 'me' ? 0 : first ? FIRST_TYPING_MS : dotsMs(prev))

/** Тишина перед точками: только после «картинки»-итога — её читают */
export const gapMs = (m, prev = null) => (m?.kind !== 'me' && prev?.kind === 'report' ? Math.max(0, AFTER_REPORT_MS - TYPING_MS) : 0)

/** Сколько ждать до точек: since мс назад пришло прошлое сообщение (тишина считается от него, перезапуск таймера её не удлиняет); точки уже идут — ждать нечего */
export const beforeDotsMs = (gap, since = 0, dotsOn = false) => (dotsOn ? 0 : Math.max(0, gap - Math.max(0, since)))

/** Сколько ещё ждать до сообщения, если точки уже идут waited мс (ждали итог с сервера): лишнего сверх обычной паузы не добавляем */
export const restMs = (total, waited = 0) => Math.max(0, total - Math.max(0, waited))
