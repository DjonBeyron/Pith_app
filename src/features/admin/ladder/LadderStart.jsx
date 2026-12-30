// Начало: своей лесенки ещё нет. Главный путь — готовый набор; два других — второстепенные, у каждого строка «что это».
export default function LadderStart({ canAuto, onPreset, onAuto, onEmpty }) {
  return (
    <div className="ldStart" data-testid="ladder-start">
      <div className="ldStartMain">
        <button type="button" className="primaryBtn ldMain" onClick={onPreset} data-testid="ladder-use-preset">Взять готовый набор (8 слов)</button>
        <p className="ldStepText">Подобранные слова от простых к трудным — останется озвучить и сохранить.</p>
      </div>
      <div className="ldStartAlt">
        <button type="button" className="aeRefresh ldAlt" onClick={onAuto} disabled={!canAuto} data-testid="ladder-use-auto">Взять автоподбор за основу</button>
        <p className="ldStepNote">{canAuto ? 'Те слова из твоих фраз, что игра сейчас берёт сама, — их можно поправить.' : 'Пока недоступно: в опубликованных фразах меньше шести годных слов.'}</p>
      </div>
      <div className="ldStartAlt">
        <button type="button" className="aeRefresh ldAlt" onClick={onEmpty} data-testid="ladder-start-empty">Собрать с пустого списка</button>
        <p className="ldStepNote">Вписать все слова самому, по одному.</p>
      </div>
    </div>
  )
}
