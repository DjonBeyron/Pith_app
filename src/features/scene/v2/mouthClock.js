// Часы рта: по какому моменту файла сейчас рисовать рот (владелец 2026-12-25: «рот слегка не синхронен со звуком»). Чистая логика без DOM — тесты в mouthClock.test.js.
//
//  1. Сглаженные часы (createMouthClock). Рот опрашивает audio.currentTime каждый кадр, но сами часы элемента могут обновляться реже кадра (ступеньками —
//     <audio> на iPhone, буфер Web Audio с крупным блоком вывода): между обновлениями значение «залежалое», и рот отставал на возраст значения (стенд: шаг часов
//     100 мс → рот позже звука до 93 мс, шаг 250 мс → до 203 мс). Здесь время между обновлениями досчитывается по performance.now(): каждое ИЗМЕНЕНИЕ часов —
//     опора (время файла, время стены); оценка — самая «свежая» опора за последние CLOCK_WINDOW_MS, продолженная вперёд со скоростью воспроизведения.
//     Оценка не убегает от часов дальше, чем они могли устареть: время с их последнего изменения, но не больше 1,25 × самого длинного шага часов за окно (+ интервал
//     опроса), и не больше CLOCK_MAX_AHEAD_MS; назад не идёт. Пока шаг часов неизвестен (меньше двух изменений), рот идёт по часам как есть — поэтому СТОЯЩИЕ часы
//     не досчитываются: на iPhone часы в первые доли секунды после 'playing' могут стоять, и скорее всего звука в это время ещё нет (вывод разгоняется); то же при
//     буферизации посреди файла. Что там на деле, покажет строка «рот: …» в журнале (mouthDiag.js). Часы идут каждый кадр (Chromium) — оценка ≈ часам.
//  2. Упреждение (mouthLeadSec) — одна точка, где решается, насколько раньше звука рисовать рот:
//     MOUTH_LEAD_MS — запись в DOM видна только в следующем кадре (≈ 16 мс) + фаза опроса (0…16 мс) + рот чуть раньше звука воспринимается естественнее, чем позже
//     (стенд: запись рта за 35–60 мс до фронта звука, на экране — за 20–45 мс; без упреждения — от −23 до +15 мс к моменту записи, то есть на экране до двух кадров позже звука);
//     опрос по таймеру (слабое устройство 35 мс, репетиция 40 мс) — плюс половина его шага;
//     AUDIO_OUT_LAG_MS — задержка вывода: на сколько currentTime у <audio> опережает то, что уже слышно. По умолчанию 0 (осторожно): Safari и Chromium отдают currentTime
//     уже с поправкой на вывод; если по журналу с iPhone рот окажется раньше звука (наушники Bluetooth) — увеличить здесь. У «элемента»-буфера игры (isBufferAudio)
//     задержка вывода уже вычтена в его часах (dialogBufferAudio.voiceLag: outputLatency + baseLatency + ручной сдвиг админа) — второй раз не вычитается.
//     Закрывается рот с ПОЛОВИНОЙ упреждения (уровень — больший из «через упреждение» и «через половину», mouthLevelAt): на экране рот закрыт через 1–2 кадра после конца звука, не раньше него.

export const MOUTH_LEAD_MS = 35
export const AUDIO_OUT_LAG_MS = 0
export const CLOCK_WINDOW_MS = 500
export const CLOCK_MAX_AHEAD_MS = 300
const SEEK_S = 0.35 // часы прыгнули дальше, чем могло набежать, или назад — перемотка: опоры сбрасываются
const GAP_MAX_MS = 50
const STEP_SLACK = 1.25

/** Уровень для рта в момент at (с) при упреждении lead (с): открыться — по громкости «через упреждение», закрыться — «через половину упреждения». levelOf(sec) → 0…1 */
export const mouthLevelAt = (levelOf, at, lead) => (lead > 0 ? Math.max(levelOf(at + lead), levelOf(at + lead / 2)) : levelOf(at + lead))

/** Упреждение рта в секундах ФАЙЛА: pollMs — шаг опроса по таймеру (0 — каждый кадр), rate — скорость воспроизведения, audio — элемент (у буфера игры задержка вывода уже учтена) */
export function mouthLeadSec({ pollMs = 0, rate = 1, audio = null, outLagMs = AUDIO_OUT_LAG_MS } = {}) {
  const r = Number.isFinite(rate) && rate > 0 ? rate : 1
  return (MOUTH_LEAD_MS + Math.max(0, pollMs) / 2 - (audio?.isBufferAudio ? 0 : outLagMs)) * r / 1000
}

/** Скорость элемента для досчёта времени между обновлениями часов (нет / негодная — 1) */
export const rateOf = audio => { const r = audio?.playbackRate; return Number.isFinite(r) && r > 0 ? r : 1 }

export function createMouthClock({ windowMs = CLOCK_WINDOW_MS, maxAheadMs = CLOCK_MAX_AHEAD_MS } = {}) {
  const at = [], aw = [] // опоры: время файла (с) и время стены (мс) в момент, когда часы изменились
  let lastRaw = NaN, lastChange = 0, lastRead = NaN, est = NaN
  function reset() { at.length = 0; aw.length = 0; lastRaw = NaN; lastRead = NaN; est = NaN }
  /** raw — audio.currentTime (с), wall — performance.now() (мс), rate — скорость воспроизведения → оценка времени файла сейчас (с) */
  function read(raw, wall, rate = 1) {
    if (!Number.isFinite(raw) || !Number.isFinite(wall)) return raw
    const k = rate / 1000
    if (raw !== lastRaw) {
      const first = Number.isNaN(lastRaw)
      if (first || raw < lastRaw || raw - lastRaw > (wall - lastChange) * k + SEEK_S) { at.length = 0; aw.length = 0; est = NaN }
      if (!first) { at.push(raw); aw.push(wall) }
      lastRaw = raw; lastChange = wall
    }
    while (aw.length > 1 && wall - aw[0] > windowMs) { at.shift(); aw.shift() }
    let best = raw
    for (let i = 0; i < at.length; i++) { const v = at[i] + (wall - aw[i]) * k; if (v > best) best = v }
    const gap = Number.isNaN(lastRead) ? 0 : Math.min(GAP_MAX_MS, Math.max(0, wall - lastRead))
    lastRead = wall
    let step = 0 // самый длинный шаг часов за окно: дольше него (с запасом) значение не «залёживается» — значит, часы встали
    for (let i = 1; i < aw.length; i++) if (aw[i] - aw[i - 1] > step) step = aw[i] - aw[i - 1]
    const cap = raw + (step ? Math.min(maxAheadMs, Math.min(wall - lastChange, step * STEP_SLACK) + gap) * k : 0)
    const next = Math.min(best, cap)
    est = Number.isNaN(est) || next > est ? next : est
    return est
  }
  return { read, reset }
}
