import { useMemo } from 'react'
import { encode } from 'uqr'

export function QrCode({ value, label, className }: { value: string; label: string; className?: string | undefined }) {
  const { size, path } = useMemo(() => {
    const qr = encode(value, { ecc: 'M', border: 4 })
    const cells = qr.data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
    return { size: qr.size, path: cells.join('') }
  }, [value])

  // Always black on white: scanners do not read light codes on a dark theme.
  return (
    <svg className={className} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  )
}
