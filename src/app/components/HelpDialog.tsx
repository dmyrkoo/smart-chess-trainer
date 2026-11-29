import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

export interface HelpDialogProps {
  open: boolean
  onClose: () => void
}

/**
 * Accessible Ukrainian help dialog.
 *
 * Uses the native <dialog> element so Escape, focus trapping and focus
 * restoration to the trigger come from the platform instead of custom code.
 */
export function HelpDialog({ open, onClose }: HelpDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const handleClose = () => onClose()
    dialog.addEventListener('close', handleClose)
    return () => dialog.removeEventListener('close', handleClose)
  }, [onClose])

  return (
    <dialog
      ref={dialogRef}
      className="help-dialog"
      aria-labelledby="help-dialog-title"
      onClick={(event) => {
        // A click whose target is the <dialog> itself lands on the backdrop.
        if (event.target === dialogRef.current) onClose()
      }}
    >
      <div className="help-dialog-body">
        <header className="help-dialog-header">
          <div>
            <span className="eyebrow">Smart Chess Trainer</span>
            <h2 id="help-dialog-title">Довідка</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Закрити довідку"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>

        <div className="help-dialog-content">
          <section>
            <h3>Як працює тренер</h3>
            <ol>
              <li>Імпортуйте партію у PGN або вставте FEN для аналізу позиції.</li>
              <li>Отримайте оцінку, найкращий хід і класифікацію помилок.</li>
              <li>Розв’язуйте згенеровані вправи за розкладом повторень.</li>
              <li>Тренер бачить точність, динаміку та прогрес учня за період.</li>
            </ol>
          </section>

          <section>
            <h3>Імпорт партій і книг</h3>
            <p>
              Підтримуються одиночні PGN, Multi-PGN книги та PGN-книги вправ.
              Для книги вправ кожен запис має містити <code>[SetUp "1"]</code>,{' '}
              <code>[FEN "…"]</code>, а основна лінія — ходи-розв’язки. Перший хід
              вважається відповіддю, яку перевіряє тренажер.
            </p>
            <p>
              Ліміт одного PGN — 10 МБ. Після імпорту аналіз виконується у фоні:
              у списку партій видно статус і кількість опрацьованих позицій.
            </p>
          </section>

          <section>
            <h3>Оцінка позицій</h3>
            <p>
              Використовується Lichess Cloud Evaluation, а якщо позиції немає в
              хмарному кеші — локальний Minimax Alpha-Beta. Джерело оцінки
              показано в картці результату FEN, зокрема для кешованих відповідей.
            </p>
          </section>

          <section>
            <h3>Вправи та повторення</h3>
            <p>
              Доступні два алгоритми: SM-2 (Anki-подібний) і Лейтнер із 5 рівнями.
              Після правильної відповіді можна оцінити легкість пригадування —
              це змінює дату наступного повторення.
            </p>
          </section>

          <section>
            <h3>Клавіатурні скорочення</h3>
            <ul className="help-shortcuts">
              <li><kbd>←</kbd> / <kbd>→</kbd> — попередній / наступний хід</li>
              <li><kbd>↑</kbd> / <kbd>↓</kbd> — на початок / в кінець партії</li>
              <li><kbd>Space</kbd> — автоплей</li>
              <li><kbd>Esc</kbd> — закрити діалог</li>
            </ul>
          </section>

          <section>
            <h3>Демо-доступ</h3>
            <p>
              У локальному середовищі можна увійти як гість, тренер або
              адміністратор через демо-сесію. Це дозволяє перевірити кабінет
              тренера без зовнішнього провайдера авторизації.
            </p>
          </section>
        </div>
      </div>
    </dialog>
  )
}
