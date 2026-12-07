import '../../../styles/progress-line.css'

const gb = n => (n / 1e9).toFixed(2)

// Ход скачивания модели при первом запуске: пускатель считает, сколько байт файлов модели уже на диске (d.have) и сколько их всего на Hugging Face (d.total; null — размер узнать не удалось).
// Скорость (d.speed, байт/с) пускатель считает по разнице за последние секунды. Всё скачано, а сервер ещё «запускается» — модель грузится в видеокарту.
export default function LocalTtsDownloadBar({ d }) {
  const done = d.total && d.have >= d.total * 0.999
  return (
    <div className="prgLine" data-testid="ltt-dl-bar">
      {d.total ? <div className="prgBar"><span style={{ width: `${Math.min(100, (d.have / d.total) * 100)}%` }} /></div> : null}
      <p className="prgText">{done ? 'Модель скачана — загружаю в видеокарту…' : `Скачиваю модель: ${gb(d.have)} ГБ${d.total ? ` из ${gb(d.total)} ГБ` : ''}${d.speed > 0 ? ` · ${(d.speed / 1e6).toFixed(1)} МБ/с` : ''}`}</p>
    </div>
  )
}
