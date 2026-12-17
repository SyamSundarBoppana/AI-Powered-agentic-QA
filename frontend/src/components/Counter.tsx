import { useEffect, useRef, useState } from 'react'
import { animate, useReducedMotion } from 'framer-motion'

const fmt = new Intl.NumberFormat('en-US')

/** Number that ticks up to its new value. Shows "—" when the value is unknown. */
export function Counter({ value, className }: { value: number | undefined; className?: string }) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(value ?? 0)
  const prev = useRef(value ?? 0)

  useEffect(() => {
    if (value == null) return
    if (reduce) {
      prev.current = value
      return
    }
    const controls = animate(prev.current, value, {
      duration: Math.min(1.2, 0.35 + Math.abs(value - prev.current) / 20_000),
      ease: 'easeOut',
      onUpdate: (v) => setShown(Math.round(v)),
    })
    prev.current = value
    return () => controls.stop()
  }, [value, reduce])

  return (
    <span className={className}>
      {value == null ? '—' : fmt.format(reduce ? value : shown)}
    </span>
  )
}
