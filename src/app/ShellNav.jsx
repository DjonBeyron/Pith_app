import PersonaLogButton from '../features/admin/persona/PersonaLogButton.jsx'
import { useEffect, useRef, useState } from 'react'
import { Video, UserRound, Trophy, Brain, Flame } from 'lucide-react'
import { requestLessonsHome } from '../shared/lib/lessonsHomeEvent.js'
import { requestLearnHome } from '../shared/lib/learnHomeEvent.js'
import { requestProfileHome } from '../shared/lib/profileHomeEvent.js'
import { learnTap, profileTap } from './navTap.js'
import ProfileAdminIcon from './ProfileAdminIcon.jsx'
import MemoryTabHello from '../features/learn/MemoryTabHello.jsx'

// Нижняя панель оболочки: Уроки / Память / Профиль / Рейтинг. Кнопки «Админ» нет: у админа одиночное нажатие на «Профиль» открывает «Админ», двойное — профиль
// (у него иконка профиля половинчатая: человек + шестерёнка; в «режиме пользователя» — с жёлтой точкой, `shellV2NavBtnUserMode`).
// «Память» зовёт, когда есть что повторить сегодня или новое слово из урока
// (learnDot): иконка залита цветом, светится и мягко пульсирует — без числа,
// число давило бы долгом (PROJECT.md → «Вкладки»). Когда всё повторено (learnSleeping) — мозг спит:
// из-за значка выплывают три мелких «Z». Активная супергонка (raceFlame) — над кубком «Рейтинга» мерцает
// огонёк с искрами (nav-race.css). «Профиль» с неполученной ежедневной наградой (rewardsDot) — золотится, дышит и
// мерцает двумя звёздочками (nav-rewards.css). Вынесено из ShellV2.jsx
// У нового пользователя без слов «Памяти» на панели нет (memoryTab === 'hidden'); с первым словом она появляется и
// мерцает (`blink`, memory-tab.css), пока на неё не нажмут (onMemoryTap), затем обычная (features/learn/memoryTab.js)
// Знакомство (features/intro): после первой игры «Память» появляется с «пружинкой» (memoryPop, intro.css), а пока Пит во вкладке
// рассказывает — панель не нажимается (navLocked)

// Силуэт мозга под контуром иконки Brain (lucide) — заливка «есть что повторить»
const BRAIN_FILL = 'M12 4.2c-1-1.4-3.6-1.6-5 .1-1.8.1-3.2 1.6-3 3.4-1.6 1-2 3.2-.9 4.7-1 1.6-.4 3.8 1.3 4.6.3 2 2.3 3.3 4.2 2.9 1 1 2.6 1.2 3.4.2.8 1 2.4.8 3.4-.2 1.9.4 3.9-.9 4.2-2.9 1.7-.8 2.3-3 1.3-4.6 1.1-1.5.7-3.7-.9-4.7.2-1.8-1.2-3.3-3-3.4-1.4-1.7-4-1.5-5-.1z'
const FADE_MS = 900 // сколько мозг плавно гаснет после того, как повторять стало нечего

// Подсветка мозга не выключается рывком: когда флаг сменился с «есть что повторить» на «нет», ещё FADE_MS держим вид
// «подсвечен» с классом затухания (цвет, свечение и заливка плавно уходят — learn.css), и только потом переключаемся
function useFadeOut(on) {
  const [seen, setSeen] = useState(on)
  const [fading, setFading] = useState(false)
  if (seen !== on) { setSeen(on); setFading(!on) } // смена флага — состояние от предыдущего рендера (без эффекта)
  useEffect(() => {
    if (!fading) return undefined
    const t = setTimeout(() => setFading(false), FADE_MS)
    return () => clearTimeout(t)
  }, [fading])
  return fading
}

export default function ShellNav({ tab, setTab, memoryTab = 'normal', onMemoryTap, memoryHello = false, memoryPop = false, navLocked = false, learnDot, learnSleeping = false, raceFlame = false, rewardsDot = false, isRealAdmin, userMode }) {
  const cls = (id, extra = '') => `shellV2NavBtn${tab === id ? ' shellV2NavBtnActive' : ''}${extra}`
  const dueFading = useFadeOut(!!learnDot) // повторить стало нечего — мозг ещё мягко гаснет
  const due = learnDot || dueFading
  const lastProfileTap = useRef(null) // время прошлого нажатия на «Профиль» — для двойного нажатия админа
  return (
    <>
    {/* Строка «Здесь твои слова не потеряются» — вне <nav>: у панели will-change: transform, position: fixed внутри неё считался бы от панели */}
    <MemoryTabHello show={memoryHello} />
    {/* «📤 лог» админа, пока он смотрит приложение как ученик (userMode здесь — «режим пользователя» ИЛИ «я новенький») */}
    <PersonaLogButton isRealAdmin={isRealAdmin} userMode={userMode} tab={tab} />
    <nav className={navLocked ? 'shellV2Nav shellV2Nav--locked' : 'shellV2Nav'} aria-disabled={navLocked || undefined}>
      <button
        className={cls('feed')} data-nav="feed"
        // Уже на «Уроках» — повторное нажатие = «назад» из схемы модуля
        onClick={() => { if (tab === 'feed') requestLessonsHome(); setTab('feed') }}>
        <Video />
        Уроки
      </button>
      {/* data-nav — цель полёта нового слова из итога урока (memoryFresh.js) */}
      {memoryTab !== 'hidden' && (
      <button className={cls('learn', due ? ` shellV2NavBtnDue${dueFading ? ' shellV2NavBtnDueOut' : ''}` : learnSleeping ? ' shellV2NavBtn--sleep' : '') + (memoryTab === 'blink' ? ' shellV2NavBtn--blink' : '') + (memoryPop ? ' shellV2NavBtn--pop' : '')} data-nav="learn"
        // Уже в «Памяти» — повторное нажатие = «назад» из списка слов на главный экран
        onClick={() => learnTap(tab, { setTab, requestHome: requestLearnHome, onMemoryTap })}>
        {/* Всё повторено — мозг спит: три мелких «Z» выплывают из-за значка (маска по силуэту мозга, learn-sleep.css) */}
        {learnSleeping && !due ? (
          <span className="shellV2NavBrain">
            <span className="shellV2NavZzz zMask" aria-hidden="true"><i>Z</i><i>Z</i><i>Z</i></span>
            <Brain />
          </span>
        ) : (
          <Brain>{due && <path className="shellV2NavBrainFill" d={BRAIN_FILL} />}</Brain>
        )}
        Память
      </button>
      )}
      <button className={cls('profile', isRealAdmin && userMode ? ' shellV2NavBtnUserMode' : '')}
        // Уже в «Профиле» — повторное нажатие = «назад» из подэкрана (достижения, настройки, схема модуля); у админа одиночное нажатие — «Админ», два подряд — профиль
        onClick={() => { lastProfileTap.current = profileTap(tab, { setTab, requestHome: requestProfileHome, isRealAdmin, lastTapAt: lastProfileTap.current }) }}>
        {rewardsDot ? (
          <span className="shellV2NavProfile">
            <span className="shellV2NavSpark" aria-hidden="true"><i /><i /></span>
            {isRealAdmin ? <ProfileAdminIcon /> : <UserRound />}
          </span>
        ) : isRealAdmin ? <ProfileAdminIcon /> : <UserRound />}
        Профиль
      </button>
      <button className={cls('rating')} onClick={() => setTab('rating')}>
        {raceFlame ? (
          <span className="shellV2NavCup">
            <span className="shellV2NavFlame" aria-hidden="true"><Flame /><i /><i /></span>
            <Trophy />
          </span>
        ) : <Trophy />}
        Рейтинг
      </button>
    </nav>
    </>
  )
}
