import { CommitField } from './FinalFields.jsx'
import { setScene, setName, setText } from '../../dialog/canvas/finalPlaceEdit.js'
import { PLACES } from '../../dialog/places/placeRegistry.js'
import { NPCS } from '../../dialog/npcs/npcRegistry.js'
import { PICKUPS } from '../../dialog/pickups/pickupRegistry.js'
import { npcNames, placeNames, pickupOf } from '../../dialog/data/dialogNames.js'

// Панель «Сцена»: место, собеседник, предмет в конце (списки из реестров), формы названий и тексты Пита — всё без кода. Пустое поле — значение по умолчанию (серым в поле).
const NPC_FIELDS = [['name', 'Имя собеседника'], ['to', '«к кому» (к Мии)'], ['dat', '«кому» (скажи это Мии)'], ['acc', '«кого» (не расслышал Мию)'], ['gen', '«чьё» (слово Мии)'], ['with', '«с кем» (с Мией)']]
const PLACE_FIELDS = [['title', 'Название места'], ['to', '«куда» (в кафе)'], ['at', '«где» (в кафе)'], ['acc', '«звёзды за …»'], ['sign', 'Надпись на вывеске']]
const TEXT_FIELDS = [['task', 'Текст задания в чате перед сценой'], ['rehearse', 'Приглашение на репетицию (в кружке)'], ['ask', 'Вопрос «репетиция или сразу туда»'], ['again2', 'Напоминание на втором визите'], ['again3', 'Напоминание на третьем визите'], ['starsMissed', 'Звёзды: «задание не до конца»'], ['starsExtra', 'Звёзды: «есть лишнее»']]

function Select({ label, value, list, onChange, testId }) {
  return (
    <label className="fcField"><span>{label}</span>
      <select value={value ?? ''} onChange={e => onChange(e.target.value)} data-testid={testId}>
        {!list.some(x => x.id === value) && <option value={value ?? ''}>{value ? `неизвестно: ${value}` : 'не выбрано'}</option>}
        {list.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
      </select>
    </label>
  )
}

export default function FinalPlaceForm({ dialog, onChange }) {
  const own = dialog.scene?.names ?? {}
  const bare = { ...dialog, scene: { ...dialog.scene, names: undefined } }
  const defaults = { npc: npcNames(bare), place: placeNames(bare) }
  const names = (group, fields) => fields.map(([k, label]) => (
    <CommitField key={`${group}.${k}`} label={label} value={own[group]?.[k] ?? ''} placeholder={defaults[group][k]} onCommit={v => onChange(setName(dialog, group, k, v))} />
  ))
  return (
    <div className="fcForm" data-testid="final-place-form">
      <h4>Место и собеседник</h4>
      <Select label="Место" value={dialog.scene?.place} list={PLACES} onChange={v => onChange(setScene(dialog, 'place', v))} testId="final-place" />
      <Select label="Собеседник" value={dialog.scene?.npc} list={NPCS} onChange={v => onChange(setScene(dialog, 'npc', v))} testId="final-npc" />
      <Select label="Предмет в конце" value={pickupOf(dialog)} list={PICKUPS} onChange={v => onChange(setScene(dialog, 'pickup', v))} testId="final-pickup" />
      <p className="fcHint">Сменили собеседника — реплики нужно озвучить заново (его голосом).</p>
      <details><summary>Формы имени и названия</summary>{names('npc', NPC_FIELDS)}{names('place', PLACE_FIELDS)}</details>
      <details>
        <summary>Тексты Пита</summary>
        <CommitField label="Кружок-вступление (по реплике на строку, минимум две)" area value={(dialog.texts?.hello ?? []).join('\n')} onCommit={v => onChange(setText(dialog, 'hello', v))} />
        {TEXT_FIELDS.map(([k, label]) => <CommitField key={k} label={label} value={dialog.texts?.[k] ?? ''} onCommit={v => onChange(setText(dialog, k, v))} />)}
      </details>
    </div>
  )
}
