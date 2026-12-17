import { Cpu } from 'lucide-react'

export function LocalEngineToggle({ enabled, onChange }: { enabled: boolean; onChange: (next: boolean) => void }) {
  return (
    <label className="local-engine-toggle">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(e) => onChange(e.target.checked)}
        data-testid="local-engine-toggle"
      />
      <Cpu className="w-4 h-4" aria-hidden="true" />
      <span>Локальний рушій (Stockfish у браузері)</span>
    </label>
  )
}
