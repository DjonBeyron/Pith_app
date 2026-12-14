import ProgressLine from '../../../shared/ui/ProgressLine.jsx'
import LocalTtsDownloadBar from './LocalTtsDownloadBar.jsx'

// Честный ход запуска сервера озвучки (Квин и MOSS): этапы сообщает сам сервер строками «@этап N/M …», пускатель отдаёт их в boot = { step, total, text, sec, got }.
// Полоса — по счёту этапов (сделанные), рядом — какой этап идёт и сколько он уже длится; got — сколько скачано за этап (модели таймингов в первый запуск). Процентов внутри этапа не выдумываем.
export default function LocalTtsBoot({ boot, seconds = 0 }) {
  if (!boot) return <p className="aspHint" role="status" data-testid="ltt-boot">Запуск: процесс стартует… {seconds} с</p>
  return (
    <div data-testid="ltt-boot">
      <ProgressLine done={boot.step - 1} total={boot.total} text={boot.text} stepSec={boot.sec} unit="этапов запуска" eta={false} />
      {boot.got > 0 && <LocalTtsDownloadBar d={{ have: boot.got, total: null, speed: 0, label: 'Скачано за этот этап' }} />}
    </div>
  )
}
