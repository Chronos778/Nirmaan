/** A recording as base64 WAV, mono 16 kHz. Browsers record in different formats and the listener takes this one. */
export async function wav(clip: Blob): Promise<string> {
  const RATE = 16_000
  const audio = new AudioContext()
  const heard = await audio.decodeAudioData(await clip.arrayBuffer()).finally(() => audio.close())
  const mix = new OfflineAudioContext(1, Math.ceil(heard.duration * RATE), RATE)
  const from = mix.createBufferSource()
  from.buffer = heard
  from.connect(mix.destination)
  from.start()
  const samples = (await mix.startRendering()).getChannelData(0)

  const bytes = new Uint8Array(44 + samples.length * 2), view = new DataView(bytes.buffer)
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i) }
  text(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  text(36, 'data'); view.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true))

  let out = ''
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(out)
}
