// Say who came, instead of tapping each person. It only fills in the ticks: the person still presses Send.
import { useState } from 'react'
import type { SiteId } from '../domain/data'
import { Problem, server } from '../services/cloud'
import { readHeard, type Heard } from '../voice/heard'
import { useLang } from '../services/i18n'
import { Icon } from '../components/Icon'
import { useMic } from '../voice/mic'
import * as ops from '../domain/ops'
import { useApp, useSites } from '../app/shared'
import { say } from '../services/words'
import './money.css'

/** What to say when the listener could not be reached or could not help. */
export function listenTrouble(e: unknown) {
  const code = e instanceof Problem ? e.code : e === 'mic' ? 'mic' : ''
  return code === 'mic' ? say('The microphone is not allowed. Allow it for this site, or do it by hand.', 'माइक वापरण्याची परवानगी नाही. परवानगी द्या किंवा हाताने करा.', 'माइक की अनुमति नहीं है। अनुमति दें या हाथ से करें।')
    : code === 'offline' ? say('No connection. Do it by hand instead.', 'नेटवर्क नाही. हाताने करा.', 'नेटवर्क नहीं है। हाथ से करें।')
      : code === 'busy' ? say('Busy just now. Wait a minute and try again.', 'सध्या गर्दी आहे. थोड्या वेळाने प्रयत्न करा.', 'अभी व्यस्त है। थोड़ी देर बाद कोशिश करें।')
        : say("That couldn't be understood. Try again.", 'समजले नाही. पुन्हा प्रयत्न करा.', 'समझ नहीं आया। फिर कोशिश करें।')
}

/** `site` is the one on screen, meant when the speaker names none. */
export function SayAttendance({ site, heard }: { site?: SiteId; heard: (h: Heard) => void }) {
  useLang()
  const { state } = useApp()
  const sites = useSites()
  const [trouble, setTrouble] = useState('')
  const { step, gone, toggle } = useMic(async (audio) => {
    const list = sites.map((s) => ({ id: s.id, name: s.name, marathi: s.marathi, crew: ops.everyone(state).filter((w) => ops.whereIs(state, w) === s.id).map((w) => ({ id: w.id, name: w.name })) }))
    try {
      const got = readHeard(await server('hear-attendance', { audio, sites: list }), list, site)
      if (gone.current) return
      if (got === 'no_site') setTrouble(say('Say which site too.', 'कोणती साइट तेही सांगा.', 'कौन सी साइट, यह भी बताएँ।'))
      else if (got === 'nothing') setTrouble(say("I didn't catch who came. Say it again, or tap the names.", 'कोण आले ते समजले नाही. पुन्हा सांगा किंवा नावांवर दाबा.', 'कौन आया, समझ नहीं आया। फिर बोलें या नामों पर दबाएँ।'))
      else heard(got)
    } catch (e) {
      if (!gone.current) setTrouble(listenTrouble(e))
    }
  }, (why) => setTrouble(listenTrouble(why === 'mic' ? 'mic' : null)))

  return (
    <>
      <button type="button" className="scan say" disabled={step === 'starting' || step === 'reading'} onClick={() => { setTrouble(''); toggle() }}>
        <Icon name="mic" />
        {step === 'listening' ? say('Listening… tap when done', 'ऐकत आहे… झाल्यावर दाबा', 'सुन रहे हैं… हो जाए तो दबाएँ')
          : step === 'reading' ? say('Understanding…', 'समजून घेत आहे…', 'समझ रहे हैं…')
            : say('Say who is here', 'कोण आले ते सांगा', 'कौन आया, बोलें')}
      </button>
      <p className={trouble ? 'scannote bad' : 'scannote'} role="status">{trouble}</p>
    </>
  )
}
