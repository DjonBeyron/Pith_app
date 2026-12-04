// Звонок на стойке «Микафе» (DialogCounter): короткий «дзынь» синтезом — два затухающих тона. Контекст создаётся в самом тапе (жест разрешает звук) и закрывается, когда звон стих.
export function ringBell() {
  try {
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext
    if (!AC) return
    const ctx = new AC(), t = ctx.currentTime
    for (const [freq, vol, len] of [[1760, 0.22, 0.9], [2640, 0.12, 0.6], [3520, 0.05, 0.35]]) {
      const osc = ctx.createOscillator(), gain = ctx.createGain()
      osc.type = 'sine'; osc.frequency.value = freq
      gain.gain.setValueAtTime(vol, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + len)
      osc.connect(gain).connect(ctx.destination); osc.start(t); osc.stop(t + len)
    }
    setTimeout(() => ctx.close().catch(() => {}), 1200)
  } catch { /* звука нет — Мия всё равно выйдет */ }
}
