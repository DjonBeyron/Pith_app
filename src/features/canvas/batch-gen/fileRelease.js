// Когда можно удалять прежний файл озвучки при «⟳ Переозвучить всё».
// Файл общий, если на него ссылается ещё какая-то нода (в том числе вне плана): тогда его нельзя удалять, пока ссылка жива.
// Работаем по снимку нод ДО запуска (getNodes() внутри цикла отстаёт от patchNodeTypeData до следующего рендера).
const refsIn = (node, id) => { try { return JSON.stringify(node.typeData ?? {}).includes(`"${id}"`) } catch { return false } }

// releaser(nodes, items) → release(item): id старого файла, который теперь можно убрать (на него больше нет ссылок), либо null
export function makeReleaser(nodes, items) {
  const holders = new Map() // fileId → Set(nodeId, кто на него ссылается)
  for (const it of items) {
    const id = it.replace ? it.oldFileId : null
    if (!id || holders.has(id)) continue
    holders.set(id, new Set(nodes.filter(n => refsIn(n, id)).map(n => n.id)))
  }
  return (item, newFileId) => {
    const id = item.replace ? item.oldFileId : null
    const set = id && holders.get(id)
    if (!set || id === newFileId) return null
    set.delete(item.nodeId)
    if (set.size) return null
    holders.delete(id)
    return id
  }
}
