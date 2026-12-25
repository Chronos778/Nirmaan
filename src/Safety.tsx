import { Component, type ReactNode } from 'react'
import { clearCustomDataset, HAS_CUSTOM_DATA } from './data'
import { shareRecords, undoLatest } from './store'

/** If a screen breaks, offer a way back instead of a blank page. The list is shared, so only the latest change can be taken back here. */
export class Safety extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <main className="broken">
        <img src="/icon.svg" alt="" width="64" height="64" />
        <h1>This screen stopped working</h1>
        <p>Today's changes are saved. Reload to carry on.</p>
        <button className="btn" onClick={() => location.reload()}>Reload</button>
        <button className="textbtn" onClick={() => { undoLatest(); location.reload() }}>Still broken? Undo the latest change</button>
        {HAS_CUSTOM_DATA && <button className="textbtn" onClick={() => void shareRecords(null).then((ok) => { if (!ok) { clearCustomDataset(); location.reload() } })}>Remove the imported data for everyone and go back to the sample</button>}
      </main>
    )
  }
}
