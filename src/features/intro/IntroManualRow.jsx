import { readIntro } from '../../shared/lib/intro/introState.js'
import { requestIntro } from './introEvents.js'

// Ручной запуск знакомства — строка в настройках (шестерёнка профиля, есть и у гостя). Нужна тем, кто отказался от
// приглашений Пита (после двух повторов он больше не зовёт сам), действующим ученикам и админу для проверки.
// Пройденное знакомство (или сыгранная игра, ждущая рассказа) строку убирает. Сам запуск — оболочка (useIntroFlow).
export default function IntroManualRow() {
  const step = readIntro().step
  if (step === 'played' || step === 'done') return null
  return (
    <section className="settingsSection" data-testid="intro-manual">
      <h2 className="settingsSectionTitle">Знакомство</h2>
      <p className="settingsSectionNote">Короткая игра «Встряхни память»: Пит называет слова, а ты переводишь. По ней подбирается уровень.</p>
      <button className="settingsInstallBtn" onClick={requestIntro} data-testid="intro-manual-btn">Сыграть с Питом</button>
    </section>
  )
}
