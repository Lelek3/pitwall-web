import { CHART_MONTHS, type CostPerKm, isRunning, monthTotal, monthlyFixedCents, nextDate, sortedForList, summary, type CostPeriod } from '../calc/costs.ts'
import { litersPer100Km } from '../calc/consumption.ts'
import { yearMonth, type IsoDate } from '../calc/dates.ts'
import type { DueStatus } from '../calc/due.ts'
import * as fmt from '../calc/format.ts'
import type { VehicleOverview } from '../calc/overview.ts'
import type { Deadline, DocumentRow, Expense, FuelEntry, ServiceItem, ServiceRecord, Vehicle } from '../data.ts'
import { DEADLINE_TYPE, DOCUMENT_TYPE, EXPENSE_CATEGORY, EXPENSE_INTERVAL, FUEL_GRADE, FUEL_TYPE, costGroupLabel, label } from '../texts.ts'
import { h, icon } from './dom.ts'

/** Alles, was eine Seite für ein Fahrzeug braucht. */
export interface Ctx {
  vehicle: Vehicle
  fuel: FuelEntry[]
  serviceRecords: ServiceRecord[]
  expenses: Expense[]
  documents: DocumentRow[]
  ov: VehicleOverview<ServiceItem, Deadline>
  today: IsoDate
  /** Öffnet eine Datei aus dem privaten Speicher über einen kurzlebigen Link. */
  openFile: (path: string) => void
  costPeriod: CostPeriod
  setCostPeriod: (p: CostPeriod) => void
}

const dash = '–'

/** Status immer mit Symbol und Text, nie nur über die Farbe. */
export function badge(status: DueStatus): HTMLElement {
  const [cls, sym, text] = status === 'ok' ? ['ok', 'check', 'in Ordnung'] : status === 'soon' ? ['soon', 'clock', 'bald fällig'] : ['overdue', 'alert', 'überfällig']
  return h('span', { class: `badge ${cls}` }, icon(sym, 14), text)
}

function deadlineName(d: Deadline): string {
  return d.title?.trim() || label(DEADLINE_TYPE, d.type)
}

function daysText(days: number, due: IsoDate): string {
  if (days === 0) return 'heute fällig'
  if (days < 0) return `seit ${-days} ${-days === 1 ? 'Tag' : 'Tagen'} überfällig`
  if (days === 1) return 'morgen fällig'
  return `fällig am ${fmt.date(due)} · in ${days} Tagen`
}

function stat(caption: string, value: string): HTMLElement {
  return h('div', { class: 'stat' }, h('div', { class: 'stat-caption' }, caption), h('div', { class: 'stat-value num' }, value))
}

function section(title: string, ...children: (Node | null | false)[]): HTMLElement {
  return h('section', {}, h('h2', { class: 'section-title' }, title), ...children)
}

function empty(text: string): HTMLElement {
  return h('div', { class: 'card empty' }, text)
}

function fileButton(ctx: Ctx, path: string | null, text: string): HTMLElement | null {
  if (!path) return null
  return h('button', { class: 'file-link', type: 'button', onclick: () => ctx.openFile(path) }, icon('open', 16), text)
}

function row(sym: string, title: string, sub: string | (Node | string | null)[], end?: Node | string | null, extra?: Node | null): HTMLElement {
  return h('div', { class: 'row' },
    h('div', { class: 'row-icon' }, icon(sym)),
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, title), h('div', { class: 'row-sub num' }, sub), extra ?? null),
    end != null ? h('div', { class: 'row-end num' }, end) : null,
  )
}

function list(rows: HTMLElement[]): HTMLElement {
  return h('div', { class: 'card list' }, rows)
}

// Übersicht ------------------------------------------------------------------------------------------------------------

export function home(ctx: Ctx): HTMLElement {
  const { ov, vehicle } = ctx
  const urgent = ov.plan.filter((r) => r.due && r.due.status !== 'ok').slice(0, 3)
  const next = ov.deadlines.slice(0, 3)
  const month = yearMonth(ctx.today)
  return h('div', { class: 'page' },
    h('div', { class: 'hero' },
      h('div', { class: 'hero-caption' }, label(FUEL_TYPE, vehicle.fuelType)),
      h('div', { class: 'hero-stats' },
        stat('km-Stand', ov.currentKm != null ? fmt.number(ov.currentKm) : dash),
        stat('Ø-Verbrauch', ov.avgConsumption != null ? fmt.number(ov.avgConsumption, 1) : dash),
        stat('Kosten pro km', ov.perKm.totalCents != null ? fmt.euros(ov.perKm.totalCents) : dash),
      ),
      ov.avgConsumption != null ? h('div', { class: 'hero-note' }, 'Ø-Verbrauch in L/100 km, voll bis voll') : null,
    ),
    h('div', { class: 'tiles' },
      h('div', { class: 'card tile' }, h('div', { class: 'tile-icon' }, icon('euro')),
        h('div', { class: 'tile-value num' }, fmt.euros(monthTotal(ov.costItems, month), false)),
        h('div', { class: 'tile-caption' }, `Kosten ${fmt.monthYear(month).split(' ')[0]}`)),
      h('div', { class: 'card tile' }, h('div', { class: 'tile-icon' }, icon('fuel')),
        h('div', { class: 'tile-value num' }, ov.avgPriceTenthCents != null ? fmt.pricePerLiter(ov.avgPriceTenthCents) : dash),
        h('div', { class: 'tile-caption' }, 'Ø-Preis pro Liter')),
    ),
    section('Termine', next.length
      ? list(next.map((r) => row('calendar', deadlineName(r.deadline), daysText(r.days, r.deadline.dueDate), null, badge(r.status))))
      : empty('Keine Fristen eingetragen.')),
    section('Wartung', urgent.length
      ? list(urgent.map((r) => row('wrench', r.item.name, serviceDueText(r.due!, ctx.today), null, badge(r.due!.status))))
      : empty('Keine Wartung bald fällig.')),
  )
}

// Tankbuch -------------------------------------------------------------------------------------------------------------

export function fuel(ctx: Ctx): HTMLElement {
  const { ov } = ctx
  const bySegment = new Map(ov.segments.map((s) => [s.endEntryId, s]))
  const sorted = [...ctx.fuel].sort((a, b) => b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm)
  return h('div', { class: 'page' },
    h('div', { class: 'hero' },
      h('div', { class: 'hero-stats' },
        stat('Ø-Verbrauch', ov.avgConsumption != null ? fmt.number(ov.avgConsumption, 1) : dash),
        stat('Ø-Preis', ov.avgPriceTenthCents != null ? fmt.pricePerLiter(ov.avgPriceTenthCents) : dash),
        stat('Gesamt', fmt.euros(ov.fuelTotalCents, false)),
      ),
      h('div', { class: 'hero-note' }, ov.avgConsumption != null ? 'Ø-Verbrauch in L/100 km, voll bis voll' : 'Den Verbrauch gibt es ab der zweiten Volltankung.'),
    ),
    sorted.length
      ? list(sorted.map((f) => {
          const seg = bySegment.get(f.id)
          const sub = [
            `${fmt.km(f.odometerKm)} · ${fmt.liters(f.liters)} · ${fmt.pricePerLiter(f.pricePerLiterTenthCents)}`,
            ` · ${label(FUEL_GRADE, f.grade)}`,
            f.isFullTank ? '' : ' · Teilbetankung',
          ].join('')
          const extra = h('div', { class: 'row-extra' },
            seg ? h('span', { class: 'chip num' }, fmt.consumption(litersPer100Km(seg))) : null,
            f.station ? h('span', { class: 'muted' }, f.station) : null,
            fileButton(ctx, f.receiptPhotoUri, 'Beleg'),
          )
          return row('fuel', fmt.date(f.date), sub, fmt.euros(f.totalPriceCents), extra.childElementCount ? extra : null)
        }))
      : empty('Noch keine Tankungen. Eintragen geht in der App.'),
  )
}

// Kosten ---------------------------------------------------------------------------------------------------------------

export function costs(ctx: Ctx): HTMLElement {
  const s = summary(ctx.ov.costItems, ctx.costPeriod, ctx.today)
  const max = Math.max(1, ...s.months.map((m) => m.cents))
  const fixed = monthlyFixedCents(ctx.expenses, ctx.today)
  const toggle = h('div', { class: 'segmented', role: 'tablist' },
    (['last12', 'all'] as CostPeriod[]).map((p) =>
      h('button', { type: 'button', role: 'tab', 'aria-selected': String(p === ctx.costPeriod), class: p === ctx.costPeriod ? 'active' : '', onclick: () => ctx.setCostPeriod(p) },
        p === 'last12' ? `Letzte ${CHART_MONTHS} Monate` : 'Gesamt')),
  )
  return h('div', { class: 'page' },
    h('div', { class: 'hero' },
      h('div', { class: 'hero-stats' },
        stat('Gesamt', fmt.euros(s.totalCents, false)),
        stat('Pro Monat', s.perMonthCents != null ? fmt.euros(s.perMonthCents, false) : dash),
        stat('Pro km', ctx.ov.perKm.totalCents != null ? fmt.euros(ctx.ov.perKm.totalCents) : dash),
      ),
      h('div', { class: 'hero-note' }, perKmLines(ctx.ov.perKm).map((t) => h('div', {}, t)),
        fixed > 0 ? h('div', {}, `Laufende Fixkosten: ${fmt.euros(fixed)} pro Monat`) : null),
    ),
    toggle,
    s.months.length
      ? h('div', { class: 'card chart', role: 'img', 'aria-label': 'Kosten der letzten Monate' },
          s.months.map((m) => h('div', { class: 'bar-col', title: `${fmt.monthYear(m.month)}: ${fmt.euros(m.cents)}` },
            h('div', { class: 'bar-value num' }, m.cents > 0 ? fmt.number(m.cents / 100) : ''),
            h('div', { class: 'bar-track' }, h('div', { class: 'bar', style: `height:${Math.round((m.cents / max) * 100)}%` })),
            h('div', { class: 'bar-label' }, fmt.monthShort(m.month)))))
      : null,
    section('Nach Kategorie', s.byGroup.length
      ? list(s.byGroup.map((g) => h('div', { class: 'row compact' },
          h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, costGroupLabel(g.group)),
            h('div', { class: 'share' }, h('div', { class: 'share-bar', style: `width:${Math.round((g.cents / Math.max(1, s.totalCents)) * 100)}%` }))),
          h('div', { class: 'row-end num' }, fmt.euros(g.cents)))))
      : empty('Keine Kosten im Zeitraum.')),
    section('Ausgaben', ctx.expenses.length
      ? list(sortedForList(ctx.expenses, ctx.today).map((e) => {
          const nd = nextDate(e, ctx.today)
          const sub = [
            label(EXPENSE_INTERVAL, e.interval),
            e.interval === 'NONE' ? fmt.date(e.date) : `seit ${fmt.date(e.date)}`,
            e.endDate ? `bis ${fmt.date(e.endDate)}` : null,
            nd ? `nächste Zahlung ${fmt.date(nd)}` : null,
            e.interval !== 'NONE' && !isRunning(e, ctx.today) ? 'beendet' : null,
          ].filter(Boolean).join(' · ')
          return row('euro', label(EXPENSE_CATEGORY, e.category) + (e.note ? ` – ${e.note}` : ''), sub, fmt.euros(e.amountCents))
        }))
      : empty('Noch keine Ausgaben. Tankungen und Werkstattbesuche zählen automatisch mit.')),
  )
}

/** Aufteilung von „pro km“ wie in der App. */
function perKmLines(p: CostPerKm): string[] {
  const fuel = p.fuelCents != null
    ? `Sprit: ${fmt.euros(p.fuelCents)}/km, aus dem Tankbuch`
    : 'Sprit: erscheint nach zwei Volltankungen mit mindestens 100\u202Fkm dazwischen.'
  const other = p.otherCents != null && p.since != null && p.distanceKm != null
    ? `Sonstiges: ${fmt.euros(p.otherCents)}/km seit ${p.sinceIsPurchase ? 'dem Kauf ' : ''}${fmt.sinceDate(p.since)} (${fmt.km(p.distanceKm)})`
    : 'Sonstiges: erscheint, sobald 100\u202Fkm seit dem ersten km-Stand bekannt sind. Tipp: Kaufdatum und km beim Kauf in der App eintragen.'
  return [fuel, other]
}

// Wartung --------------------------------------------------------------------------------------------------------------

function serviceDueText(due: NonNullable<VehicleOverview<ServiceItem, Deadline>['plan'][number]['due']>, today: IsoDate): string {
  const parts: string[] = []
  if (due.dueDate) parts.push(due.dueDate < today ? `seit ${fmt.date(due.dueDate)} fällig` : `bis ${fmt.date(due.dueDate)}`)
  if (due.remainingKm != null) parts.push(due.remainingKm < 0 ? `${fmt.km(-due.remainingKm)} drüber` : `noch ${fmt.km(due.remainingKm)}`)
  return parts.filter(Boolean).join(' · ')
}

function intervalText(item: ServiceItem): string {
  const parts: string[] = []
  if (item.intervalKm != null) parts.push(`alle ${fmt.km(item.intervalKm)}`)
  if (item.intervalMonths != null) parts.push(`alle ${item.intervalMonths} Monate`)
  return parts.join(' oder ')
}

export function service(ctx: Ctx): HTMLElement {
  const records = [...ctx.serviceRecords].sort((a, b) => b.date.localeCompare(a.date))
  return h('div', { class: 'page' },
    section('Wartungsplan', ctx.ov.plan.length
      ? list(ctx.ov.plan.map((r) => row('wrench', r.item.name,
          [r.due ? serviceDueText(r.due, ctx.today) : 'Noch kein letzter Termin', intervalText(r.item) ? ` · ${intervalText(r.item)}` : ''],
          null, r.due ? badge(r.due.status) : null)))
      : empty('Kein Wartungsplan angelegt.')),
    section('Werkstattbesuche', records.length
      ? list(records.map((r) => row('wrench', r.workshop?.trim() || 'Werkstattbesuch',
          [fmt.date(r.date), r.odometerKm != null ? ` · ${fmt.km(r.odometerKm)}` : ''],
          r.costCents > 0 ? fmt.euros(r.costCents) : null,
          (r.positions || r.invoiceUri)
            ? h('div', { class: 'row-extra' }, r.positions ? h('span', { class: 'muted pre' }, r.positions) : null, fileButton(ctx, r.invoiceUri, 'Rechnung'))
            : null)))
      : empty('Noch keine Werkstattbesuche.')),
  )
}

// Fristen --------------------------------------------------------------------------------------------------------------

export function deadlines(ctx: Ctx): HTMLElement {
  return h('div', { class: 'page' },
    ctx.ov.deadlines.length
      ? list(ctx.ov.deadlines.map((r) => row('calendar', deadlineName(r.deadline), daysText(r.days, r.deadline.dueDate), fmt.date(r.deadline.dueDate), badge(r.status))))
      : empty('Keine Fristen eingetragen.'),
  )
}

// Dokumente ------------------------------------------------------------------------------------------------------------

export function documents(ctx: Ctx): HTMLElement {
  const docs = [...ctx.documents].sort((a, b) => a.type.localeCompare(b.type) || b.createdAt - a.createdAt)
  const invoices = ctx.serviceRecords.filter((r) => r.invoiceUri).sort((a, b) => b.date.localeCompare(a.date))
  const kind = (path: string) => (path.toLowerCase().endsWith('.pdf') ? 'PDF' : 'Foto')
  return h('div', { class: 'page' },
    section('Dokumente', docs.length
      ? list(docs.map((d) => row('file', d.title?.trim() || label(DOCUMENT_TYPE, d.type),
          `${label(DOCUMENT_TYPE, d.type)} · ${kind(d.fileUri)} · hinzugefügt am ${fmt.date(new Date(d.createdAt).toISOString().slice(0, 10))}`,
          null, fileButton(ctx, d.fileUri, 'Öffnen'))))
      : empty('Noch keine Dokumente.')),
    invoices.length
      ? section('Rechnungen', list(invoices.map((r) => row('file', 'Werkstattrechnung',
          `${kind(r.invoiceUri!)} · Werkstattbesuch am ${fmt.date(r.date)}`, null, fileButton(ctx, r.invoiceUri, 'Öffnen')))))
      : null,
  )
}
