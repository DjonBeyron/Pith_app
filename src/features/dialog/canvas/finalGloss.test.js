import { describe, it, expect } from 'vitest'
import { dialogToNodes } from './finalNodes.js'
import { nodesToDialog } from './finalNodesCompile.js'
import { MIKAFE_EASY as D } from '../engine/mikafeEasy.js'

describe('холст финала не теряет помощь сцены', () => {
  it('словарик (gloss) и переводы ответов (intent.ru) переживают холст → диалог', () => {
    const { nodes, zones } = dialogToNodes(D, 1)
    const back = nodesToDialog(D, 1, nodes, zones)
    expect(back.gloss).toEqual(D.gloss)
    const ru = d => d.turns.flatMap(t => t.intents.map(i => `${t.id}/${i.id}:${i.ru ?? ''}`))
    expect(ru(back)).toEqual(ru(D))
  })
})
