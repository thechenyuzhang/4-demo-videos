import { useEffect, useState } from 'react'

/** Current time in ms, refreshed every `interval` ms (for elapsed / countdown labels). */
export function useNow(interval = 15000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), interval)
    return () => clearInterval(t)
  }, [interval])
  return now
}
