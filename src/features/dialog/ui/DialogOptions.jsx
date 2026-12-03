import { memo } from 'react'

// Варианты ответа после заминки (engine/dialogNudge.js): появляются по бокам от микрофона — высота панели не меняется, сцена не прыгает. Английская фраза и перевод под ней;
// это не кнопки — фразу нужно СКАЗАТЬ (или набрать в режиме «текстом», там варианты встают строкой над полем ввода). options — { lead, items: [{ text, ru }] } или null.
const cap = s => s.charAt(0).toUpperCase() + s.slice(1)

function DialogOptions({ options }) {
  if (!options?.items?.length) return null
  return (
    <div className="dlgOpts" data-count={options.items.length} data-testid="dialog-options" role="note" aria-label={`${options.lead}: ${options.items.map(i => i.text).join(' или ')}`}>
      {options.items.map((it, i) => (
        <p key={it.text} className={`dlgOpt dlgOpt--${i ? 'r' : 'l'}`}>
          <span className="dlgOptLead">{i ? 'или' : options.lead}</span>
          <b>{cap(it.text)}</b>
          {it.ru && <span className="dlgOptRu">{it.ru}</span>}
        </p>
      ))}
    </div>
  )
}

export default memo(DialogOptions)
