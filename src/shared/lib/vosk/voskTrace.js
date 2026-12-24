// Путь звука одного захода Vosk для журнала (финал-диалог: «первое Hi не слышит» — в журнале сцены был виден только голос в микрофоне и готовый черновик, а что между ними — нет).
// traceOf(trace, since) → набор обработчиков для voskRecognizer (или null, если шаг журнал не просил: data.trace нет — ничего не считается). trace(kind, info), info.ms — мс от старта захода:
//  • mic    — поток микрофона получен, узлы подключены (micMs — сколько ждали поток);
//  • audio  — ПЕРВЫЙ кусок звука дошёл до движка (rms): с этого момента распознаватель реально слушает; до него звука нет вовсе (ничего не копится и не теряется);
//  • voice  — первый кусок громче LOUD_RMS (rms): ученик заговорил;
//  • gate   — затвор тишины открылся (звук идёт в Vosk) / закрылся (не идёт), rms куска;
//  • partial — СЫРОЙ черновик Vosk сменился (с [unk]; пустые черновики движок не присылает): видно, что декодер выдал и когда;
//  • skip   — итог эндпойнтера из одного шума ([unk]) пропущен, запись идёт дальше;
//  • result — итог: сырой текст, что прошло фильтр, чем остановились, сколько звука не отдано (gatedMs), сколько голоса (voiceMs), первый черновик, усиление, слова с уверенностью.
// Чистые функции, без браузера.
export const LOUD_RMS = 0.01

const r4 = v => Math.round((Number(v) || 0) * 1e4) / 1e4

export function traceOf(trace, since = () => 0) {
  if (typeof trace !== 'function') return null
  let first = false, loud = false, last = null
  const say = (kind, info = {}) => { try { trace(kind, { ms: since(), ...info }) } catch { /* журнал не мешает распознаванию */ } }
  return {
    ready: info => say('mic', { micMs: info?.micMs ?? null }),
    level: rms => {
      if (!first) { first = true; say('audio', { rms: r4(rms) }) }
      if (!loud && rms >= LOUD_RMS) { loud = true; say('voice', { rms: r4(rms) }) }
    },
    gate: (open, rms) => say('gate', { open: !!open, rms: r4(rms) }),
    partial: raw => { const t = String(raw ?? ''); if (t === last) return; last = t; say('partial', { text: t }) },
    skip: text => say('skip', { text: String(text ?? '') }),
    result: (text, stats, kept) => say('result', {
      text: String(text ?? ''), kept: String(kept ?? ''), by: stats?.stopBy ?? null, firstPartialMs: stats?.firstPartialMs ?? null, audioStartMs: stats?.audioStartMs ?? null,
      gatedMs: stats?.gatedMs ?? null, voiceMs: stats?.voiceMs ?? null, lostVoiceMs: stats?.gatedVoiceMs ?? null, agcMax: stats?.agcMax ?? null, maxGapMs: stats?.maxGapMs ?? null,
      words: (stats?.words ?? []).map(w => `${w.word}:${typeof w.conf === 'number' ? Math.round(w.conf * 100) / 100 : '?'}`).join(' '),
    }),
  }
}
