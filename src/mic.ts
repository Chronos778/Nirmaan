import { useEffect, useRef, useState } from 'react'
import { wav } from './wav'

/** One press starts, the next stops, and the recording is handed over as WAV. It stops by itself after 30 seconds. */
export function useMic(done: (audio: string) => Promise<void>, failed: (why: 'mic' | 'clip') => void) {
  const [step, setStep] = useState<'idle' | 'starting' | 'listening' | 'reading'>('idle')
  const recorder = useRef<MediaRecorder | null>(null)
  const gone = useRef(false)
  // Closing the sheet lets go of the microphone.
  useEffect(() => {
    gone.current = false
    return () => { gone.current = true; recorder.current?.stream.getTracks().forEach((t) => t.stop()) }
  }, [])

  const stop = () => { if (recorder.current?.state === 'recording') { setStep('reading'); recorder.current.stop() } }
  async function start() {
    setStep('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (gone.current) return stream.getTracks().forEach((t) => t.stop())
      const rec = new MediaRecorder(stream), parts: Blob[] = []
      const tooLong = setTimeout(stop, 30_000)
      rec.ondataavailable = (e) => parts.push(e.data)
      rec.onstop = async () => {
        clearTimeout(tooLong)
        stream.getTracks().forEach((t) => t.stop())
        if (gone.current) return
        try { await done(await wav(new Blob(parts, { type: rec.mimeType }))) } catch { failed('clip') }
        if (!gone.current) setStep('idle')
      }
      recorder.current = rec
      rec.start()
      setStep('listening')
    } catch {
      setStep('idle')
      failed('mic')
    }
  }
  return { step, gone, toggle: () => (step === 'listening' ? stop() : void start()) }
}
