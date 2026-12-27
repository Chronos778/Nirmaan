// Central sheet dispatcher mapping each active Sheet union variant to its focused dialog module.
import { say } from '../services/words'
import { ContactForm, MaterialForm } from '../sheets/book'
import { Contacts } from '../pages/Contacts'
import { EditSite, EditWorker } from '../sheets/admin'
import * as ops from '../domain/ops'
import { CashAlert, CashSteps } from '../pages/Money'
import { PhotoSheet } from '../components/SitePhotos'
import { SpotSheet } from '../maps/SiteMap'
import { NoSites } from '../pages/Sites'
import { AccountSheet, TeamSheet } from '../pages/Team'
import { TodoSheet } from '../pages/Today'
import { useApp, useSites, type Sheet } from './shared'
import { Place } from '../sheets/site'
import { AddDate, Buy, Late, Need, Progress, Start, StockSheet, Stop, Work } from '../sheets/site-forms'
import { Attendance, Hire, Person, Who } from '../sheets/people'
import { ImportWorkers } from '../sheets/import'
import { Assistant } from '../sheets/assistant'
import { Register } from '../sheets/register'
import { BankSheet, Bill, Expense, Payment, RatesSheet } from '../sheets/money'
import { CallsSheet } from '../sheets/CallsSheet'
import { WhatsAppSheet } from '../sheets/WhatsAppSheet'
import { DataSheet, Preview, Report, SummarySheet } from '../sheets/report'

export function SheetBody({ sheet }: { sheet: Sheet }) {
  const { state } = useApp()
  const sites = useSites()
  const about = sheet.kind === 'photos' ? sheet.of : sheet
  const place = 'site' in about ? about.site : 'place' in about ? about.place : undefined
  const worker = 'worker' in about ? about.worker : sheet.kind === 'person' ? sheet.id : undefined
  if ((place && place !== 'camp' && !ops.sites(state).some((s) => s.id === place))
    || (worker !== undefined && !ops.everyone(state).some((w) => w.id === worker))
    || (sheet.kind === 'stock' && !ops.stockAt(state, sheet.site, sheet.item))) {
    return <><h2>No longer here</h2><p className="soft">Someone took this off the list.</p></>
  }
  if (!sites.length && ['need', 'late', 'buy', 'stop', 'expense', 'who'].includes(sheet.kind)) return <NoSites />
  switch (sheet.kind) {
    case 'place': return <Place key={sheet.place} place={sheet.place} />
    case 'person': return <Person key={sheet.id} id={sheet.id} />
    case 'attendance': return <Attendance key={sheet.site} site={sheet.site} from={sheet.heard} />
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
    case 'start': return <Start key={JSON.stringify(sheet.draft)} name={sheet.name} draft={sheet.draft} />
    case 'assistant': return <Assistant />
    case 'spot': return <SpotSheet key={sheet.site} site={sheet.site} />
    case 'import': return <ImportWorkers />
    case 'register': return <Register />
    case 'hire': return <Hire trade={sheet.trade} site={sheet.site} />
    case 'todo': return <TodoSheet />
    case 'photos': return <PhotoSheet key={JSON.stringify(sheet.of)} of={sheet.of} />
    case 'date': return <AddDate date={sheet.date} />
    case 'report': return <Report />
    case 'data': return <DataSheet />
    case 'work': return <Work site={sheet.site} />
    case 'bank': return <BankSheet />
    case 'rates': return <RatesSheet />
    case 'team': return <TeamSheet />
    case 'contacts': return <><h2>{say('Contacts', 'संपर्क', 'संपर्क')}</h2><Contacts start={sheet.tab} /></>
    case 'contact': return <ContactForm key={sheet.id ?? 'new'} id={sheet.id} as={sheet.as} item={sheet.item} />
    case 'material': return <MaterialForm key={sheet.id ?? 'new'} id={sheet.id} />
    case 'editsite': return <EditSite key={sheet.site} site={sheet.site} />
    case 'editworker': return <EditWorker key={sheet.worker} id={sheet.worker} />
    case 'account': return <AccountSheet />
    case 'summary': return <SummarySheet />
    case 'whatsapp': return <WhatsAppSheet />
    case 'calls': return <CallsSheet />
    case 'preview': return <Preview title={sheet.title} next={sheet.next} cta={sheet.cta} />
    case 'cash': return <><h2>Cash coming up</h2><CashAlert /><CashSteps /></>
  }
}
