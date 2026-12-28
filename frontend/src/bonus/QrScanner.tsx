import { useEffect, useRef, useState } from 'react'

const SCAN_INTERVAL_MS = 150
/** Enough for a QR held in front of the camera; larger frames only slow decoding down. */
const MAX_FRAME_SIZE = 640

function cameraErrorMessage(error: unknown) {
  if (error instanceof DOMException && error.name === 'NotAllowedError') {
    return 'Нет доступа к камере. Разрешите его в настройках браузера или введите номер карты.'
  }
  return 'Камера недоступна. Введите номер карты под QR-кодом.'
}

/** Live camera view that reports the first QR code it reads. */
export function QrScanner({ onScan, className }: { onScan: (value: string) => void; className?: string | undefined }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const onScanRef = useRef(onScan)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    let timeoutId = 0

    async function start() {
      try {
        const [{ default: jsQR }, media] = await Promise.all([
          import('jsqr'),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }),
        ])
        stream = media
        const video = videoRef.current
        if (stopped || !video) {
          stop()
          return
        }
        video.srcObject = media
        await video.play()

        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d', { willReadFrequently: true })!
        const tick = () => {
          if (stopped) return
          if (video.videoWidth > 0) {
            const scale = Math.min(1, MAX_FRAME_SIZE / Math.max(video.videoWidth, video.videoHeight))
            canvas.width = Math.round(video.videoWidth * scale)
            canvas.height = Math.round(video.videoHeight * scale)
            context.drawImage(video, 0, 0, canvas.width, canvas.height)
            const frame = context.getImageData(0, 0, canvas.width, canvas.height)
            const code = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' })
            if (code?.data) {
              stop()
              onScanRef.current(code.data)
              return
            }
          }
          timeoutId = window.setTimeout(tick, SCAN_INTERVAL_MS)
        }
        tick()
      } catch (cameraError) {
        if (!stopped) setError(cameraErrorMessage(cameraError))
        stop()
      }
    }

    function stop() {
      stopped = true
      window.clearTimeout(timeoutId)
      stream?.getTracks().forEach((track) => track.stop())
    }

    void start()
    return stop
  }, [])

  if (error) return <p role="alert">{error}</p>
  return <video ref={videoRef} className={className} muted playsInline aria-label="Камера для сканирования QR-кода" />
}
