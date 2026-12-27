import { report } from '../services/offline'
import { Component, type ReactNode } from 'react'
import { undoLatest } from '../services/store'

/** If a screen breaks, offer a way back instead of a blank page. The list is shared, so only the latest change can be taken back here. */
export class Safety extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  componentDidCatch(error: Error) { report(error) }
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <main className="broken">
        <img src="/icon.svg" alt="" width="64" height="64" />
        <h1>This screen stopped working</h1>
        <p>Today's changes are saved. Reload to carry on.</p>
        <button className="btn" onClick={() => location.reload()}>Reload</button>
        <button className="textbtn" onClick={() => { undoLatest(); location.reload() }}>Still broken? Undo the latest change</button>
      </main>
    )
  }
}
