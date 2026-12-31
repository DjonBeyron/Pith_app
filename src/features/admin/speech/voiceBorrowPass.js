// Озвучка вкладки «Голос» с «займом кредитов» (просьба владельца 2026-12-31): после прогона упавшее из-за кредитов делится по
// аккаунтам — чей аккаунт пуст, видно по тексту ошибки («…ElevenLabs Мии» — shared/lib/ttsError.js) — и по каждому задаётся свой
// вопрос «занять у другого?» (shared/lib/ttsBorrowAsk.js); повторяется только упавшее. Чистая функция без интерфейса.
// pass(rows) → Promise<{ id строки: текст ошибки }>; borrow — retryOnBorrow. → итоговые ошибки.
export async function voiceWithBorrow(rows, pass, borrow) {
  let failed = await pass(rows)
  for (const own of ['pit', 'mia']) {
    const mine = Object.fromEntries(Object.entries(failed).filter(([id, e]) => id !== '_all' && /Мии/.test(String(e)) === (own === 'mia')))
    if (!Object.keys(mine).length) continue
    const after = await borrow(mine, ids => pass(rows.filter(r => ids.includes(r.id))), { own })
    failed = { ...Object.fromEntries(Object.entries(failed).filter(([id]) => !(id in mine))), ...after }
  }
  return failed
}
