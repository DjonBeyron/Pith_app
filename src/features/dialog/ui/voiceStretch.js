// Замедление речи БЕЗ смены тона — для буферов игры (журнал владельца 2026-12-10, v3.3.492: при низком уровне слуха все реплики Мии шли темпом 0,88 через отдельный <audio>,
// подключённый к Web Audio, — на iPhone у такого пути срезается начало звука, а часы элемента бегут впереди слышимого, и текст облачка расходится с голосом).
// Теперь замедленная реплика — тот же буфер игры, только заранее растянутый во времени (WSOLA: короткие окна речи складываются внахлёст, место каждого окна подбирается
// по наибольшему сходству с продолжением предыдущего — высота голоса не меняется). Начало и конец файла переносятся без затухания окна: первый звук не срезается.
// Чистые функции: stretchPlan / stretchSamples — над Float32Array, stretchBuffer — над AudioBuffer (нужен контекст, чтобы создать новый буфер).

const WIN_S = 0.03, SEEK_S = 0.008, STEP = 8, SEEK_STEP = 3 // окно 30 мс, поиск ±8 мс; сходство — по каждому 8-му отсчёту, места — через 3 (расчёт реплики ≈ 10 мс, кадры не занимает)

/** x — отсчёты, rate — темп (0,88 → звук длиннее), sr — частота → { n, hop, at: Int32Array мест окон во входе, len: длина выхода } */
export function stretchPlan(x, rate, sr) {
  const n = Math.max(64, Math.round(sr * WIN_S) & ~1), hop = n / 2, seek = Math.round(sr * SEEK_S)
  const len = Math.ceil(x.length / rate), frames = Math.max(1, Math.ceil(len / hop))
  const at = new Int32Array(frames)
  const top = Math.max(0, x.length - n)
  for (let m = 1; m < frames; m++) {
    const ideal = Math.round(m * hop * rate), want = at[m - 1] + hop // want — естественное продолжение прошлого окна
    let best = Math.min(top, Math.max(0, ideal)), score = -Infinity
    if (want + n <= x.length) {
      for (let d = -seek; d <= seek; d += SEEK_STEP) {
        const p = ideal + d
        if (p < 0 || p > top) continue
        let dot = 0, pow = 1e-9
        for (let i = 0; i < n; i += STEP) { const v = x[p + i]; dot += v * x[want + i]; pow += v * v }
        const s = dot / Math.sqrt(pow)
        if (s > score) { score = s; best = p }
      }
    }
    at[m] = best
  }
  return { n, hop, at, len }
}

/** Сборка по плану: окна Ханна внахлёст наполовину (в сумме 1); у первого окна нет нарастания, у последнего — спада */
export function stretchSamples(x, plan) {
  const { n, hop, at, len } = plan
  const y = new Float32Array(len)
  const win = new Float32Array(n)
  for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)
  const last = at.length - 1
  for (let m = 0; m <= last; m++) {
    const p = at[m], o = m * hop
    for (let i = 0; i < n; i++) {
      const k = o + i
      if (k >= len) break
      const w = (m === 0 && i < hop) || (m === last && i >= hop) ? 1 : win[i]
      y[k] += (x[p + i] ?? 0) * w
    }
  }
  return y
}

/** AudioBuffer → новый AudioBuffer в темпе rate с той же высотой голоса; нечем создать / темп 1 → null (звучит исходный) */
export function stretchBuffer(buf, rate, ctx) {
  if (!buf || !(rate > 0) || rate === 1 || typeof ctx?.createBuffer !== 'function') return null
  const chs = buf.numberOfChannels || 1
  const plan = stretchPlan(buf.getChannelData(0), rate, buf.sampleRate) // места окон — по первому каналу, общие для всех: каналы не разъезжаются
  const out = ctx.createBuffer(chs, plan.len, buf.sampleRate)
  for (let c = 0; c < chs; c++) out.getChannelData(c).set(stretchSamples(buf.getChannelData(c), plan))
  return out
}
