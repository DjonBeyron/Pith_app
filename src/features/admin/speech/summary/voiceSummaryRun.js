import { voicePitLines } from '../../../rehearsal/rehearsalVoice.js'
import { generateWordAudio } from '../../../../shared/lib/wordAudio/wordAudioGenerate.js'
import { retryOnBorrow } from '../../../../shared/lib/ttsBorrowAsk.js'
import { voiceWithBorrow } from '../voiceBorrowPass.js'

// «Озвучить недостающие» из сводки: тот же путь, что у кнопок в самих разделах — реплики каталога (voicePitLines: ElevenLabs → R2 →
// настройки реплик; реплики Мии — её голосом), слова и переводы (generateWordAudio: голос Пита → R2 → общая библиотека word_audio).
// Кончились кредиты — вопрос «занять у другого аккаунта?» и повтор только упавшего (voiceBorrowPass.js / shared/lib/ttsBorrowAsk.js).
// → { failed: { id реплики | ключ слова: текст ошибки } }; onStep(текст) — что озвучивается сейчас.
export async function voiceSection(section, { onStep = () => {}, voiceLines = voicePitLines, generate = generateWordAudio, borrow = retryOnBorrow } = {}) {
  const rows = [...section.lines.map(id => ({ id, line: true })), ...section.words.map(w => ({ id: w.key, text: w.text }))]
  const pass = async list => {
    const failed = {}
    try {
      const ids = list.filter(r => r.line).map(r => r.id)
      if (ids.length) Object.assign(failed, (await voiceLines({ ids, onStep })).failed)
      for (const w of list.filter(r => !r.line)) {
        onStep(w.text)
        try { await generate(w.id, w.text) } catch (e) { failed[w.id] = e?.message || 'не получилось озвучить' }
      }
    } catch (e) { failed._all = e?.message || String(e) }
    return failed
  }
  return { failed: await voiceWithBorrow(rows, pass, borrow) }
}
