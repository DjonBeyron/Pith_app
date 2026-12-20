// «Занять кредиты» между двумя аккаунтами ElevenLabs (владелец 2026-12-20): у Мии кончились — её реплики оплачивает аккаунт Пита, и наоборот.
// Голос при этом остаётся СВОЙ: меняется только ключ, которым платим (поле payer запроса к функции tts-elevenlabs). Выбор — на этом устройстве.
// Значение: '' — каждый платит сам; 'mia' — Мия занимает у Пита; 'pit' — Пит занимает у Мии.
const KEY = 'pithy_tts_borrow'
const read = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }

export const ttsBorrow = () => { const v = read(); return v === 'mia' || v === 'pit' ? v : '' }
export function setTtsBorrow(v) { try { if (v === 'mia' || v === 'pit') localStorage.setItem(KEY, v); else localStorage.removeItem(KEY) } catch { /* без хранилища — без заимствования */ } }

/** Кто платит за реплику: account — чей голос ('mia' или пусто — Пит). → 'mia' | 'pit' */
export function ttsPayer(account, borrow = ttsBorrow()) {
  const own = account === 'mia' ? 'mia' : 'pit'
  return borrow === own ? (own === 'mia' ? 'pit' : 'mia') : own
}
