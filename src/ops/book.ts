// What the company adds itself: its own materials, and the people it buys from and hires.
import { CONTACTS, ITEMS, MATERIALS, nameMaterial, type Contact, type Item, type Material } from '../data'
import { add, newId, once, type State } from './core'

/** The latest word on each entry wins. One marked removed is left out. */
const latest = <T extends { id: string; removed?: boolean }>(list: T[]) => [...new Map(list.map((x) => [x.id, x])).values()].filter((x) => !x.removed)

export const materials: (state: State) => readonly Material[] = once((state) => latest([...MATERIALS, ...state.flatMap((a) => a.material ?? [])]))
/** Cement, steel and blocks, then the company's own. */
export const items: (state: State) => readonly Item[] = once((state) => [...ITEMS, ...materials(state).map((m) => m.id)])
export const contacts: (state: State) => readonly Contact[] = once((state) =>
  [...latest([...CONTACTS, ...state.flatMap((a) => a.contact ?? [])])].sort((a, b) => a.name.localeCompare(b.name)))
export const suppliersOf = (state: State, item: Item) => contacts(state).filter((c) => c.kind === 'supplier' && c.items?.includes(item))

export function withMaterial(state: State, m: Omit<Material, 'id'> & { id?: string }): State {
  const material = { ...m, id: m.id ?? `m${newId()}` }
  nameMaterial(material)
  return add(state, m.removed ? `${m.name} removed from materials` : `Material ${m.name} saved`, { material })
}
/** A new material and who sells it, saved as one change so neither can go missing. */
export function withSupplied(state: State, m: Omit<Material, 'id'>, seller: Omit<Contact, 'id' | 'items' | 'kind'>): State {
  const next = withMaterial(state, m), made = next.at(-1)!
  const known = contacts(state).find((c) => c.kind === 'supplier' && c.phone === seller.phone)
  const items = [...(known?.items ?? []), made.material!.id]
  const contact: Contact = known ? { ...known, items } : { ...seller, id: `c${newId()}`, kind: 'supplier', items }
  return [...state, { ...made, contact }]
}
/** A supplier who also sells something not on the list yet. One change, like the above. */
export function withSupplierOfNew(state: State, c: Omit<Contact, 'id'> & { id?: string }, m: Omit<Material, 'id'>): State {
  const made = withMaterial(state, m).at(-1)!
  const contact: Contact = { ...c, id: c.id ?? `c${newId()}`, items: [...(c.items ?? []), made.material!.id] }
  return [...state, { ...made, label: `Contact ${c.name} saved`, contact }]
}
export function withContact(state: State, c: Omit<Contact, 'id'> & { id?: string }): State {
  const contact = { ...c, id: c.id ?? `c${newId()}` }
  return add(state, c.removed ? `${c.name} removed from contacts` : `Contact ${c.name} saved`, { contact })
}
