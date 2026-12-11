// «Дальше само» после установки программы на ПК (владелец 2026-12-11): вкладка запоминает, что владелец начал установку движка, и, как только пускатель ответил,
// сама шлёт «установить», а после установки — «запустить». План лежит в localStorage, чтобы пережить перезагрузку страницы; nextAuto — чистое решение «что сделать сейчас».
const KEY = 'pithy_ltt_auto_v1'

export function autoPlan() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null } }
export function setAutoPlan(plan) { try { if (plan) localStorage.setItem(KEY, JSON.stringify(plan)); else localStorage.removeItem(KEY) } catch { /* приватный режим */ } }

/** plan: { eng: 'qwen' | 'moss', stage: 'install' | 'start' } · st — ответ пускателя → { cmd: 'install' | 'start' | null, plan: новый план или null, home? } */
export function nextAuto(plan, st) {
  if (!plan || !st) return { cmd: null, plan }
  const moss = plan.eng === 'moss'
  const s = moss ? st.moss : st
  if (!s) return { cmd: null, plan }
  if (s.job?.state === 'run' || s.training) return { cmd: null, plan }
  if (s.job?.state === 'fail') return { cmd: null, plan: null } // установка упала — дальше решает человек (журнал, лог)
  if (plan.stage === 'install') return s.installed ? { cmd: null, plan: { ...plan, stage: 'start' } } : { cmd: 'install', plan: { ...plan, stage: 'start' }, ...(moss ? { home: s.home || s.suggest } : {}) }
  if (!s.installed) return { cmd: null, plan: null }
  return s.server === 'off' ? { cmd: 'start', plan: null } : { cmd: null, plan: null }
}

/** Устарела установка MOSS (в новой версии программы другой набор пакетов) → её надо повторить самой вкладке */
export const mossStale = st => !!(st?.moss?.stale && st.moss.home && st.moss.job?.state !== 'run' && st.moss.job?.state !== 'fail' && !st.moss.training)
