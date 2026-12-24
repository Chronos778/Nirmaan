import { Component, type ReactNode } from 'react'
import { setState } from './store'

/** If a screen breaks, offer a way back instead of a blank page. Today's changes are kept unless cleared here. */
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
        <button className="textbtn" onClick={() => { setState([]); location.reload() }}>Still broken? Clear today's changes</button>
      </main>
    )
  }
}
