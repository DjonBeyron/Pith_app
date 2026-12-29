import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { wordKey } from './wordKey.js'
import { ruKey } from '../../../features/pitrace/plan/racePlanReady.js'
import { postKey } from '../../../features/posts/postModel.js'
import { ownVoice } from '../../../features/admin/ladder/ladderOwn.js'

// Сторож (просьба владельца 2026-12-29): озвученные слова — ОДНА общая библиотека word_audio на всё приложение.
// Слово, озвученное в любом месте (уроки, сцены, «Встряхни память», лесенка первой игры, посты), находится всеми остальными,
// потому что ключ считает одна функция: wordKey — английское слово или фраза, ruKey — перевод голосом Пита.
describe('общая библиотека озвучки: одинаковые ключи во всех частях приложения', () => {
  it('английское слово: лесенка и пост дают тот же ключ, что и общий wordKey (регистр и знаки по краям не важны)', () => {
    for (const text of ['Water', ' water. ', 'WATER!']) {
      expect(postKey(text)).toBe('water')
      expect(ownVoice({ word: wordKey(text), translation: 'вода' }, new Map()).word.key).toBe('water')
    }
  })
  it('фраза без знаков внутри — обычный общий ключ; свой ключ say: у поста только для фраз со знаками внутри', () => {
    expect(postKey("I'm so bored today.")).toBe(wordKey("I'm so bored today."))
    expect(postKey("Come on, let's go!")).toBe("say:come on let's go")
    expect(wordKey("Come on, let's go!")).toBe(null) // остальное приложение такие фразы целиком не озвучивает — дубля нет
  })
  it('перевод голосом Пита: лесенка берёт тот же ключ ru:…, что и игра', () => {
    expect(ownVoice({ word: 'water', translation: 'Вода' }, new Map()).ru.key).toBe(ruKey('вода'))
    expect(ruKey(' Вода. ')).toBe('ru:вода')
  })
  it('новые места пишут озвучку только общим путём (generateWordAudio) и своих таблиц не заводят', () => {
    for (const f of ['src/features/admin/ladder/useLadderVoice.js', 'src/features/admin/posts/usePostVoice.js']) {
      const src = readFileSync(f, 'utf8')
      expect(src).toContain('wordAudio/wordAudioGenerate.js')
      expect(src).not.toMatch(/\.from\(['"`]/)
    }
  })
})
