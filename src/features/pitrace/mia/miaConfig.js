// Включатель эпизода «Мия» (прототип): по умолчанию включён; localStorage pithy_race_mia_v1 = '0' выключает (для сравнения и отладки), '1' — снова включает.
export const MIA_KEY = 'pithy_race_mia_v1'
/** Мия участвует в игре с этим планом: выключатель включён и план не запретил её (plan.noMia — «Репетиция заказа» перед финалом: Мия ждёт в кафе, в игре её нет) */
export const miaFor = (plan, storage = globalThis.localStorage) => !plan?.noMia && miaOn(storage)
export const miaOn = (storage = globalThis.localStorage) => { try { return storage?.getItem(MIA_KEY) !== '0' } catch { return true } }
