// «Данные шага» для хука useSayPhrase (микрофон, Vosk / системное распознавание) из хода диалога. Отличие от «Сказать фразу»: здесь НЕ проверяют, верно ли
// сказано, — только узнают, ЧТО сказано (heard); верно или нет решает режиссёр диалога (engine/dialogDirector.js). Поэтому проверка (judge) засчитывает любую
// непустую речь, а тишина остаётся «неудачей» и приходит как пустой heard. Закрытый словарь Vosk — из engine/dialogGrammar.js; ход с открытым шаблоном
// (`**` без заполнителей) идёт на системное распознавание (open: true, словаря нет — так же делает голосовое задание сцены).
// Чистые функции, без React.
import { turnGrammar } from '../engine/dialogGrammar.js'

// Паузы остановки записи для коротких реплик диалога (по умолчанию «Сказать фразу» ждёт 2,5 с: рассчитано на медленную речь с паузами). По логу с iPhone (v3.3.409)
// после речи итог приходил за 2,5–3 с, поэтому паузы были 1,3 с / 0,45 с. Просьба владельца 2026-12-13: «говорю долго или замолчал подумать — таймер обрубает», поэтому:
//  • текст не менялся 2,5 с — стоп (было 1,3 с: пауза «подумать» не обрывает); фраза из словаря услышана целиком — 0,8 с (было 0,45 с);
//  • «так и не заговорили» — 15 с (было 8 с, SAY_SILENCE_MS у «Сказать фразы»); потолок записи 90 с вместо 20 с (SAY_MAX_MS): он лишь страхует от вечной записи, а пока ученик не заговорил, раньше сработает таймер тишины.
// Системное распознавание: тишина (speechController, LISTEN_SILENCE_MS) — те же 15 с через silenceMs; конец речи по паузе там решает сам браузер.
export const DIALOG_AUTOSTOP_MS = 2500
export const DIALOG_FULL_MS = 800
export const DIALOG_SILENCE_MS = 15000
export const DIALOG_MAX_MS = 90000

const clean = list => (Array.isArray(list) ? list : []).map(h => String(h ?? '').replace(/\[unk\]/gi, ' ').replace(/\s+/g, ' ').trim())

/** Вердикт в форме judgeRun (его читают sayFlow / sayReply / диагностика): passed — что-то услышано */
export function dialogVerdict(hyps) {
  const heard = clean(hyps)[0] ?? ''
  const ok = heard !== ''
  return {
    passed: ok, ratio: ok ? 1 : 0, ratioPct: ok ? 100 : 0, matched: [], missed: [], items: [], extra: [],
    heard, text: heard, index: ok ? 0 : -1, consensus: false, engineFixed: [], best: null,
  }
}

/** Данные для useSayPhrase на один ход диалога */
export function dialogSayData(turn) {
  const { grammar, open } = turnGrammar(turn)
  const closed = !open && grammar.length > 0
  return {
    phrase: closed ? grammar[0] : '', grammar: closed ? grammar : [], open: !closed, pattern: '', translation: '', keywords: [],
    threshold: 70, passRatio: 0.7, lang: 'en-US', listenAudio: false, strict: false, voiceReply: false, hintsOn: false,
    hintSilence: '', hintMismatch: '', hintPartial: '', judge: dialogVerdict, autoStopMs: DIALOG_AUTOSTOP_MS, completeMs: DIALOG_FULL_MS,
    silenceMs: DIALOG_SILENCE_MS, maxMs: DIALOG_MAX_MS,
  }
}
