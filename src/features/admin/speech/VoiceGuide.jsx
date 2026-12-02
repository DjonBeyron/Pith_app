import PolishSettings from './PolishSettings.jsx'
import usePolishOpen from './usePolishOpen.js'
import { VOICE_GUIDE, VOICE_GUIDE_TUNE } from './voiceGuideText.js'

// Админ → «Голос»: памятка «Голоса Пита и Мии — запись, обучение, настройки, проверка» (текст — voiceGuideText.js). Свёрнута по умолчанию; читать перед озвучиванием.
const ID = 'voice-guide'

export default function VoiceGuide() {
  const { isOpen, toggle } = usePolishOpen()
  return (
    <section className="aspBlock rhpBlock" data-testid="voice-guide">
      <PolishSettings title="📖 Голоса Пита и Мии: как записать, обучить и озвучивать" open={isOpen(ID)} onToggle={() => toggle(ID)} summary="Пит — спокойный учитель, Мия — пафосная; прочитать перед озвучиванием" testid="voice-guide-body">
        {VOICE_GUIDE.map(s => (
          <div key={s.id} data-testid={`voice-guide-${s.id}`}>
            <h4 className="aspH">{s.title}</h4>
            <ul className="rhpHint">{s.items.map(t => <li key={t}>{t}</li>)}</ul>
          </div>
        ))}
        <p className="rhpHint">{VOICE_GUIDE_TUNE}</p>
      </PolishSettings>
    </section>
  )
}
