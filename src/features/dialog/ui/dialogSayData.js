// «Данные шага» для хука useSayPhrase (микрофон, Vosk / системное распознавание) из хода диалога. Отличие от «Сказать фразу»: здесь НЕ проверяют, верно ли
// сказано, — только узнают, ЧТО сказано (heard); верно или нет решает режиссёр диалога (engine/dialogDirector.js). Поэтому проверка (judge) засчитывает любую
// непустую речь, а тишина остаётся «неудачей» и приходит как пустой heard. Закрытый словарь Vosk — из engine/dialogGrammar.js; ход с открытым шаблоном
// (`**` без заполнителей) идёт на системное распознавание (open: true, словаря нет — так же делает голосовое задание сцены).
// Чистые функции, без React.
import { turnGrammar } from '../engine/dialogGrammar.js'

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
    hintSilence: '', hintMismatch: '', hintPartial: '', judge: dialogVerdict,
  }
}
