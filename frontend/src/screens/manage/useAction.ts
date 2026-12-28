import { useState } from 'react'

/** Runs one server action at a time and keeps its error for display. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true)
    setError(null)
    try {
      await action()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не получилось. Попробуйте ещё раз.')
      return false
    } finally {
      setBusy(false)
    }
  }

  return { busy, error, run }
}
