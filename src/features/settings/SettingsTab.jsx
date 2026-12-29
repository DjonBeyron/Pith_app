import { useState } from 'react'
import { soundUrl } from '../../shared/lib/sounds.js'
import PushToggle from '../profile/PushToggle.jsx'
import InstallSlides from '../../shared/ui/InstallSlides.jsx'
import MemorySettings from '../learn/MemorySettings.jsx'
import IntroManualRow from '../intro/IntroManualRow.jsx'

// Настройки — единственная шестерёнка приложения (в профиле и у гостя).
// learnView / onLearnChanged — раздел «Повторение» (MemorySettings)
export default function SettingsTab({ learnView = null, onLearnChanged = () => {}, isGuest = false }) {
  // Та же инструкция, что при первом запуске (InstallPrompt.jsx), но
  // открывается вручную в любой момент — без ограничений «раз за всё время»
  const [showInstall, setShowInstall] = useState(false)

  return (
    <div className="settingsTab">
      {showInstall && <InstallSlides onClose={() => setShowInstall(false)} />}

      <section className="settingsSection">
        <h2 className="settingsSectionTitle">Приложение</h2>
        <button className="settingsInstallBtn" onClick={() => setShowInstall(true)}>
          Как установить на телефон
        </button>
      </section>

      <MemorySettings view={learnView} isGuest={isGuest} onChanged={onLearnChanged} />

      <IntroManualRow />

      <section className="settingsSection">
        <h2 className="settingsSectionTitle">Уведомления</h2>
        <PushToggle />
      </section>

      <section className="settingsSection">
        <h2 className="settingsSectionTitle">Аудио</h2>
        <p className="settingsSectionNote">
          Звуки интерфейса хранятся в папке <code>public/sounds/</code>.
          Чтобы заменить звук — положи файл с тем же именем и задеплой.
        </p>

        <div className="settingsSoundList">
          <SoundRow label="Входящее сообщение"  file="message-in.mp3" />
          <SoundRow label="Верный ответ"         file="answer-correct.mp3" />
          <SoundRow label="Неверный ответ"       file="answer-wrong.mp3" />
          <SoundRow label="Закрепить сообщение"  file="pin-message.mp3" />
          <SoundRow label="Учитель печатает"     file="typing-1.mp3" />
          <SoundRow label="Начисление XP"        file="xp-gain.mp3" />
          <SoundRow label="Новый уровень"        file="level-up.mp3" />
          <SoundRow label="Окно закрытого урока" file="lesson-locked.mp3" />
        </div>
      </section>
    </div>
  )
}

function SoundRow({ label, file }) {
  const src = soundUrl(file.replace(/\.mp3$/, ''))

  function handlePlay() {
    const audio = new Audio(src)
    audio.play().catch(() => {})
  }

  return (
    <div className="settingsSoundRow">
      <span className="settingsSoundLabel">{label}</span>
      <code className="settingsSoundFile">{file}</code>
      <button className="settingsSoundPlay" onClick={handlePlay} title="Прослушать">▶</button>
    </div>
  )
}
