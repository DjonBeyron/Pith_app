import { paceMs } from './memoryStoryTiming.js'

// Ход рассказа-знакомства с голосом ПО РЕПЛИКАМ (без React и DOM): у каждой строки — свои файлы озвучки из каталога голоса «Знакомство»
// (Админ → «Голос» → «После игры»), они играют подряд; доиграли — после короткой паузы следующая строка. Строка не озвучена, файл не
// загрузился или браузер не дал звук — строка идёт текстом, в темпе чтения (как было до озвучки).
//   lines — строки; voice — по строке: массив адресов файлов или null; onLine(i), onEnd() — как у memoryStoryPlayer.startStory.
//   next() — «Дальше»: звук текущей строки останавливается, следующая выходит сразу и со своим голосом; на последней — конец.
// Звук идёт через ОДИН элемент: на iPhone он открывается жестом (blessStoryVoice зовут из нажатия «Далее» в окне итога игры) и дальше
// играет реплики без новых жестов. Не открыли — первая реплика пройдёт текстом, а нажатие «Дальше» само откроет звук.
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
export const LINE_GAP_MS = 350

let shared = null
/** Из жеста: открыть общий элемент звука рассказа (iPhone) */
export function blessStoryVoice(createAudio = () => new Audio()) {
  try {
    shared ??= createAudio()
    shared.src = SILENCE
    shared.play()?.catch?.(() => {})
  } catch { /* звука не будет — рассказ пойдёт текстом */ }
}
/** Общий элемент звука рассказа (его же берёт Пит-проводник, guide/guideVoice.js): открытый жестом или новый */
export function storyVoiceEl(createAudio = () => new Audio()) { shared ??= createAudio(); return shared }
/** Для тестов */
export function resetStoryVoice() { shared = null }

export function startVoicedStory({ lines, voice = [], onLine, onEnd, createAudio = () => new Audio(), setTimer = setTimeout, clearTimer = clearTimeout }) {
  let timer = 0, ended = false, cur = -1, run = 0
  let audio = null
  const el = () => { audio ??= shared ?? createAudio(); return audio }
  const quiet = () => { if (audio) { audio.onended = audio.onerror = null; try { audio.pause() } catch { /* уже стоит */ } } }
  const wait = (fn, ms) => { clearTimer(timer); timer = setTimer(fn, ms) }
  function finish() { if (ended) return; ended = true; clearTimer(timer); quiet(); onEnd() }
  const after = () => { if (cur >= lines.length - 1) finish(); else show(cur + 1) }
  function show(i) {
    quiet(); clearTimer(timer)
    cur = i
    const my = ++run
    onLine(i)
    const urls = Array.isArray(voice[i]) ? voice[i].filter(Boolean) : []
    const text = () => { if (my === run && !ended) { quiet(); wait(after, paceMs([lines[i]])) } }
    if (!urls.length) { text(); return }
    const play = k => {
      if (my !== run || ended) return
      if (k >= urls.length) { wait(after, LINE_GAP_MS); return }
      try {
        const a = el()
        a.onended = () => play(k + 1)
        a.onerror = text
        a.src = urls[k]
        a.play()?.catch?.(text)
      } catch { text() }
    }
    play(0)
  }

  if (!lines.length) { finish(); return { stop() {}, next() {} } }
  show(0)
  return {
    stop() { ended = true; clearTimer(timer); quiet() },
    next() { if (!ended) after() },
  }
}
