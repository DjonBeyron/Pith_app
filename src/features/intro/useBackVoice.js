import { useEffect } from 'react'
import { INTRO_TEXTS } from '../../shared/lib/intro/introTexts.js'
import { STORY_LINES_OF } from '../pitrace/intro/introStoryLines.js'
import { startVoicedStory } from '../learn/memoryStoryVoice.js'
import { loadStoryVoice } from './introStoryVoice.js'

// Голос окна «Игра не закончена» (IntroHost.jsx): пока окно открыто, Пит говорит его текст — реплики каталога голоса «Знакомство»
// (introStoryLines.js: intro_aborted_a → intro_later_back → intro_aborted_b). Не озвучено или звук не дали — окно молчит, текст на экране.
// Окно закрыли — звук останавливается. says — другие реплики каталога: так же говорит приглашение окна итога («Пойдём, покажу…», STORY_LINES_OF.resultGo).
export default function useBackVoice(open, { says = STORY_LINES_OF.aborted, load = loadStoryVoice, start = startVoicedStory } = {}) {
  useEffect(() => {
    if (!open) return undefined
    let live = true, player = null
    load([says]).then(voice => {
      if (live && voice[0]) player = start({ lines: [INTRO_TEXTS.aborted], voice, onLine: () => {}, onEnd: () => {} })
    })
    return () => { live = false; player?.stop() }
  }, [open, says, load, start])
}
