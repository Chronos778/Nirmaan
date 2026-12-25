// Central sheet dispatcher mapping each active Sheet union variant to its focused dialog module.
import * as ops from './ops'
import { CashAlert, CashSteps } from './Money'
import { PhotoSheet } from './SitePhotos'
import { SpotSheet } from './SiteMap'
import { TodoSheet } from './Today'
import { useApp, type Sheet } from './shared'
import { Place } from './sheets/site'
import { AddDate, Buy, Late, Need, Progress, Start, StockSheet, Stop } from './sheets/site-forms'
import { Attendance, Hire, Person, Who } from './sheets/people'
import { Bill, Expense, Payment } from './sheets/money'
import { DataSheet, Preview, Report, SummarySheet } from './sheets/report'

export function SheetBody({ sheet }: { sheet: Sheet }) {
  const { state } = useApp()
  const about = sheet.kind === 'photos' ? sheet.of : sheet
  const place = 'site' in about ? about.site : 'place' in about ? about.place : undefined
  const worker = 'worker' in about ? about.worker : sheet.kind === 'person' ? sheet.id : undefined
  if ((place && place !== 'camp' && !ops.site(state, place)) || (worker !== undefined && !ops.person(state, worker))) {
    return <><h2>No longer here</h2><p className="soft">Someone took this off the list.</p></>
  }
  switch (sheet.kind) {
    case 'place': return <Place key={sheet.place} place={sheet.place} />
    case 'person': return <Person key={sheet.id} id={sheet.id} />
    case 'attendance': return <Attendance key={sheet.site} site={sheet.site} />
    case 'who': return <Who />
    case 'stock': return <StockSheet site={sheet.site} item={sheet.item} />
    case 'progress': return <Progress site={sheet.site} />
    case 'expense': return <Expense site={sheet.site} />
    case 'need': return <Need site={sheet.site} />
    case 'late': return <Late />
    case 'payment': return <Payment id={sheet.id} />
    case 'bill': return <Bill />
    case 'buy': return <Buy site={sheet.site} item={sheet.item} />
    case 'stop': return <Stop site={sheet.site} />
    case 'start': return <Start />
    case 'spot': return <SpotSheet key={sheet.site} site={sheet.site} />
    case 'hire': return <Hire />
    case 'todo': return <TodoSheet />
    case 'photos': return <PhotoSheet key={JSON.stringify(sheet.of)} of={sheet.of} />
    case 'date': return <AddDate date={sheet.date} />
    case 'report': return <Report />
    case 'data': return <DataSheet />
    case 'summary': return <SummarySheet />
    case 'preview': return <Preview title={sheet.title} next={sheet.next} cta={sheet.cta} />
    case 'cash': return <><h2>Cash coming up</h2><CashAlert /><CashSteps /></>
  }
}
