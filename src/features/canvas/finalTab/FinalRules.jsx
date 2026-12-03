import { useState } from 'react'
import { FINAL_RULES, FINAL_RULES_VERSION, finalRulesText } from '../../dialog/rules/finalRules.js'

// Режим «Правила» вкладки «Финал»: свод правил урока-финала (dialog/rules/finalRules.js) — по ним пишется и проверяется финал. Только чтение: правило меняется по замечанию
// владельца («📤 Замечание» в шапке вкладки → GitHub), а не правкой здесь. «Скопировать» отдаёт весь свод одним текстом.
export default function FinalRules() {
  const [copied, setCopied] = useState(false)
  const copy = async () => { try { await navigator.clipboard.writeText(finalRulesText()); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* буфер недоступен */ } }
  return (
    <div className="ftRules" data-testid="final-rules">
      <p className="ftRulesHead">Правила урока-финала · свод v{FINAL_RULES_VERSION} <button type="button" className="ftBtn" onClick={copy}>{copied ? '✓ Скопировано' : 'Скопировать'}</button></p>
      <p className="ftRulesNote">Не согласны с правилом или не хватает своего — нажмите «📤 Замечание» наверху и напишите словами. По замечаниям свод правится, и следующие финалы пишутся уже по нему.</p>
      {FINAL_RULES.map((g, gi) => (
        <section key={g.group}>
          <h4>{g.group}</h4>
          <ol start={FINAL_RULES.slice(0, gi).reduce((n, p) => n + p.rules.length, 0) + 1}>{g.rules.map(([t, x]) => <li key={t}><b>{t}.</b> {x}</li>)}</ol>
        </section>
      ))}
    </div>
  )
}
