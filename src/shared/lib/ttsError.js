// Понятная причина сбоя озвучки ElevenLabs (владелец 2026-12-19: «нужно, чтобы точнее писал причину»): вместо сырого JSON ответа — что случилось и что делать.
// status — HTTP-код функции tts-elevenlabs, body — её ответ текстом (внутри — ответ ElevenLabs), account — 'mia', если платит второй аккаунт (Мии); lent — чей голос озвучивается в долг ('mia' | 'pit'), когда платит чужой аккаунт (ttsBorrow.js).
const num = (s, re) => { const m = re.exec(s); return m ? Number(m[1]) : null }

export function ttsErrorText(status, body, account = null, lent = null) {
  const raw = String(body ?? ''), flat = raw.replace(/\\+"/g, '"'), who = account === 'mia' ? 'аккаунта ElevenLabs Мии' : 'аккаунта ElevenLabs'
  if (/quota_exceeded/.test(flat)) {
    const limit = num(flat, /quota of (\d+)/), left = num(flat, /have (\d+) credits? remaining/), need = num(flat, /while (\d+) credits? (?:are|is) required/)
    return `У ${who} закончились кредиты${left != null ? `: осталось ${left}` : ''}${need != null ? `, на эту реплику нужно ${need}` : ''}${limit != null ? ` (лимит ${limit} за период)` : ''}. Озвучка заработает после обновления квоты или смены тарифа в ElevenLabs`
  }
  if (/invalid_api_key|missing_api_key/.test(flat)) return `Ключ ${who} не подходит или отозван — замените его в секретах Supabase`
  if (/missing_permissions/.test(flat)) return `Ключу ${who} не хватает прав на озвучку (Text to Speech) — выдайте право в ElevenLabs`
  if (/voice_not_found/.test(flat) && lent) return `Голос ${lent === 'mia' ? 'Мии' : 'Пита'} не найден в аккаунте ${account === 'mia' ? 'Мии' : 'Пита'}, у которого заняты кредиты: добавьте тот же голос в этот аккаунт ElevenLabs (стандартные голоса есть в обоих) или выключите «Занять кредиты»`
  if (/voice_not_found/.test(flat)) return `Голос не найден у ${who}: его удалили или он из другого аккаунта — выберите голос заново`
  if (/detected_unusual_activity/.test(flat)) return 'ElevenLabs закрыл бесплатный тариф для этого аккаунта («необычная активность») — нужен платный тариф'
  if (/too_many_concurrent_requests|system_busy/.test(flat) || status === 429) return 'ElevenLabs занят или слишком много запросов сразу — повторите через минуту'
  if (/payment|subscription/.test(flat) && /required|issue|failed/.test(flat)) return `Проблема с оплатой тарифа ${who} — проверьте подписку в ElevenLabs`
  if (status === 401 || status === 403) return /ElevenLabs/.test(flat) ? `ElevenLabs отклонил запрос (${status}) — проверьте ключ и тариф ${who}` : 'Озвучка доступна только администратору — войдите заново'
  if (status >= 500 && !/ElevenLabs/.test(flat)) return `Сервер озвучки не ответил (${status}) — повторите позже`
  const msg = /"message":"([^"]+)"/.exec(flat)?.[1]
  return msg ? `ElevenLabs: ${msg}` : `Озвучка не удалась (${status}): ${raw.slice(0, 200)}`
}
