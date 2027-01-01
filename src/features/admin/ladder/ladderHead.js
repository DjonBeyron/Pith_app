// Шапка раздела «Первая игра новичка»: ОДНА строка состояния и ОДНО следующее действие (подача; годность слов считает ladderForm).
// tone: 'ok' зелёный — готово · 'bad' красный — мешает запуску, надо сделать · 'todo' — идёт настройка, вот следующий шаг ·
// 'save' — осталось только сохранить (самое заметное). action — что делает главная кнопка: preset | voice | save | words | more |
// toggle | reload | fill | null. 'warn' жёлтый — работает, но стоит поправить (лесенка короче 15 слов). help — какое пояснение «?» уместно рядом (ключ helpTexts.js).
import { LADDER_MIN } from './ladderForm.js'
import { wordsText } from './ladderSteps.js'
import { isShortLadder, fillGain } from './ladderPreset.js'

const head = (tone, text, extra = {}) => ({ tone, text, note: null, action: null, label: null, primary: false, help: 'game', ...extra })

export function ladderHead(f, steps) {
  const { now, editing, dirty, hasSaved } = f
  if (!editing) {
    if (!now.ok && now.why === 'offline') return head('bad', 'Не получилось загрузить слова', { note: 'Проверь сеть и нажми кнопку ниже.', action: 'reload', label: 'Загрузить заново', primary: true })
    if (now.ok) return head('ok', `✓ Готова: игра сама подобрала ${wordsText(now.words.length)} из твоих фраз`, { note: 'Хочешь задать слова сам — возьми готовый набор.', action: 'preset', label: 'Взять готовый набор (15 слов)' })
    return head('bad', 'Не настроена — новичкам игру пока не предлагаем', { note: 'Нажми кнопку: получишь 15 подобранных слов, останется озвучить и сохранить.', action: 'preset', label: 'Взять готовый набор (15 слов)', primary: true })
  }
  const { current, words, sound, save } = steps
  const broken = hasSaved && !dirty && current !== 0 // сохранённая лесенка перестала годиться
  const lead = n => (broken ? 'Игра не собирается' : `Шаг ${n} из 3`), tone = broken ? 'bad' : 'todo'
  if (current === 1) {
    const few = words.count < LADDER_MIN
    return head(tone, `${lead(1)} · слов ${words.count}, нужно 6–15`, { note: words.hint, help: 'game', primary: true, ...(few ? { action: 'more', label: '+ Добавить слова' } : { action: 'words', label: 'Показать слова' }) })
  }
  if (current === 2) {
    if (sound.busy) return head('todo', `${lead(2)} · озвучиваю…`, { help: 'voice' })
    return head(sound.error ? 'bad' : tone, `${lead(2)} · ${sound.status}`, { note: sound.error, help: 'voice', action: 'voice', label: `🔊 Озвучить всё (осталось ${wordsText(sound.left)})`, primary: true })
  }
  if (current === 3) {
    if (!save.can) return head('bad', `${lead(3)} · сохранить пока нельзя`, { note: save.why, help: 'save', action: 'words', label: 'Показать слова', primary: true })
    return head('save', 'Шаг 3 из 3 · осталось сохранить', { note: 'Пока не сохранено, игра эти слова не использует.', help: 'save', action: 'save', label: 'Сохранить', primary: true })
  }
  if (now.ok && now.source === 'setting' && isShortLadder(now.words) && fillGain(f.rows) > 0) return head('warn', `Готова: ${wordsText(now.words.length)}. Для точной оценки уровня нужно 15 — по три на ступень, от «с нуля» до B2`, { note: 'Кнопка добавит недостающие слова из готового набора; твои слова останутся. Потом — «Озвучить всё» и «Сохранить».', help: 'levels', action: 'fill', label: 'Дополнить до 15 слов', primary: true })
  if (now.ok && now.source === 'setting') return head('ok', `✓ Готова: ${wordsText(now.words.length)}`, { action: 'toggle', label: 'Изменить' })
  return head('bad', 'Сохранена, но игра её не берёт', { note: 'Открой слова — у негодного слова написана причина.', action: 'words', label: 'Показать слова', primary: true })
}
