// Слова из «Моей памяти», которые ещё не окрепли: им репетиция отдаёт второй приоритет выделения (после слов модуля; markPlan.js, владелец 2026-12-21).
// Окрепло — закреплено (settled_on) или шаг памяти ≥ KNOW_STEP (3, как во вкладке «Моя память»). rows — строки listWordMemory().
export const KNOW_STEP = 3
export const weakWordsOf = rows => [...new Set((rows ?? []).filter(r => r?.word && !r.settled_on && (r.step ?? 0) < KNOW_STEP).map(r => String(r.word).toLowerCase()))]
