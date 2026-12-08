// «▶ слушать» в блоках озвучки «Репетиции заказа» (DrillVoiceRow.jsx, DrillLinesRow.jsx): сыграть запись по адресу; звука нет — кнопка просто молчит
export const playUrl = url => { try { new Audio(url).play().catch(() => {}) } catch { /* нет Audio (тест) */ } }
