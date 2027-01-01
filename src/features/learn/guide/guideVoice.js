// Голос Пита-проводника: реплика шага — один или несколько файлов подряд через ОДИН элемент звука (его открывает жестом
// memoryStoryVoice.blessStoryVoice — нажатия «Играем» и «Пойдём»). Сама дальше не листает: шаг меняет человек.
//   say(urls) — сказать реплику (прежняя останавливается); stop() — тишина; onTalk(true|false) — звук пошёл / кончился: по нему Пит
//   открывает рот. Файла нет, не загрузился или браузер не дал звук — onTalk(true) не приходит: рот закрыт, текст на экране.
export const PART_GAP_MS = 250

export function createGuideVoice({ el, onTalk, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let run = 0, timer = 0, talking = false
  const talk = on => { if (talking !== on) { talking = on; onTalk(on) } }
  function quiet() {
    clearTimer(timer)
    const a = el()
    if (a) { a.onended = a.onerror = a.onplaying = null; try { a.pause() } catch { /* уже стоит */ } }
    talk(false)
  }
  return {
    say(urls) {
      quiet()
      const my = ++run
      const list = Array.isArray(urls) ? urls.filter(Boolean) : []
      const off = () => { if (my === run) talk(false) }
      const play = i => {
        if (my !== run || i >= list.length) { off(); return }
        try {
          const a = el()
          a.onplaying = () => { if (my === run) talk(true) }
          a.onended = () => { off(); if (my === run) timer = setTimer(() => play(i + 1), PART_GAP_MS) }
          a.onerror = off
          a.src = list[i]
          a.play()?.catch?.(off)
        } catch { off() }
      }
      play(0)
    },
    stop() { run++; quiet() },
  }
}
