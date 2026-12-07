// Итог последней игры «Встряхнём память» — для экрана, который запустил игру без карточки (bare): «Репетиция заказа» финала-диалога (dialog/drill).
// Директор гонки (useRaceActs) кладёт сюда reportRace на экране итога; экран забирает один раз (take). Игру бросили до итога — здесь пусто.
let last = null
export const saveRaceResult = (plan, res) => { last = { seed: plan?.seed ?? null, res } }
export const takeRaceResult = () => { const r = last; last = null; return r }
