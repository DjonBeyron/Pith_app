// «Пропуск» звука (playSound(name, where, { gate })): звук, который не успел зазвучать за maxLateMs или уже не нужен (cancel), глушится, а не раздаётся вдогонку.
// Для звука точек «печатает» в чате финала: на iPhone без AudioContext холодный <audio> стартует через 0,7–4 с — после прихода сообщения. Без gate playSound работает как раньше.
const owner = new WeakMap() // <audio> → чей пропуск запустил его последним: старый пропуск не ставит на паузу новый запуск того же элемента

export function soundGate(maxLateMs = Infinity, now = () => performance.now()) {
  const asked = now()
  let dead = false, el = null, rec = null, source = null
  const stop = () => {
    if (rec) rec.итог = dead ? 'отменён: уже не нужен' : 'отменён: опоздал'
    if (el && owner.get(el) === gate) { try { el.pause(); el.currentTime = 0 } catch { /* элемент мёртв */ } }
    try { source?.stop() } catch { /* уже отыграл */ }
  }
  const gate = {
    stale: () => dead || now() - asked > maxLateMs,
    element(audio, trace = null) { el = audio; rec = trace; owner.set(audio, gate) },
    source(node) { source = node },
    /** Звук только что зазвучал: опоздал или отменён — остановить; true — пусть играет */
    started() { if (!gate.stale()) return true; stop(); return false },
    cancel() { if (dead) return; dead = true; if (el && !el.paused && !el.ended) stop(); else try { source?.stop() } catch { /* уже отыграл */ } },
  }
  return gate
}
