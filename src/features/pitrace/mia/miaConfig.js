// Включатель эпизода «Мия» (прототип): по умолчанию включён; localStorage pithy_race_mia_v1 = '0' выключает (для сравнения и отладки), '1' — снова включает.
export const MIA_KEY = 'pithy_race_mia_v1'
/** Мия участвует в игре: выключатель включён. В игре-знакомстве (plan.intro, первая игра нового пользователя) Мии нет вовсе —
 *  ни «Допроса», ни фразы «Некоторые слова забылись»: при ошибке игра идёт дальше (решение владельца 2026-12-30) */
export const miaFor = (plan, storage = globalThis.localStorage) => !plan?.intro && miaOn(storage)
export const miaOn = (storage = globalThis.localStorage) => { try { return storage?.getItem(MIA_KEY) !== '0' } catch { return true } }
