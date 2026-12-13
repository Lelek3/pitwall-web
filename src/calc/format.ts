import type { IsoDate, YearMonth } from './dates.ts'

/** Zahlen im deutschen Format, schmales geschütztes Leerzeichen (U+202F) vor der Einheit, wie GermanFormat in der App. */
export const UNIT_SPACE = ' '

const formats = new Map<number, Intl.NumberFormat>()

export function number(value: number, fractionDigits = 0): string {
  let f = formats.get(fractionDigits)
  if (!f) {
    f = new Intl.NumberFormat('de-DE', { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits })
    formats.set(fractionDigits, f)
  }
  return f.format(value)
}

export const km = (value: number): string => `${number(value)}${UNIT_SPACE}km`

export const liters = (value: number): string => `${number(value, 2)}${UNIT_SPACE}L`

export const consumption = (lPer100: number): string => `${number(lPer100, 1)}${UNIT_SPACE}L/100${UNIT_SPACE}km`

export const euros = (cents: number, showCents = true): string => `${number(cents / 100, showCents ? 2 : 0)}${UNIT_SPACE}€`

/** Literpreis in Zehntelcent: 1729 → „1,729 €“. */
export const pricePerLiter = (tenthCents: number): string => `${number(tenthCents / 1000, 3)}${UNIT_SPACE}€`

/** "2026-12-13" → "13.12.2026" */
export function date(value: IsoDate): string {
  const [y, m, d] = value.split('-')
  return `${d}.${m}.${y}`
}

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

/** Startpunkt: am Monatsersten nur Monat/Jahr („09/2024“), sonst das volle Datum (wie in der App). */
export function sinceDate(value: IsoDate): string {
  const [y, m, d] = value.split('-')
  return d === '01' ? `${m}/${y}` : `${d}.${m}.${y}`
}

/** "2027-01" → "Januar 2027" */
export function monthYear(value: YearMonth): string {
  const [y, m] = value.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

/** "2026-10" → "Okt" */
export function monthShort(value: YearMonth): string {
  return MONTHS_SHORT[Number(value.split('-')[1]) - 1]
}

/** Wie java.time (SHORT_STANDALONE, Deutsch). */
const MONTHS_SHORT = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sept', 'Okt', 'Nov', 'Dez']

/** Zeitpunkt in Millisekunden → "13.12.2026, 13:00" (Zeitzone des Browsers). */
export function dateTime(ms: number): string {
  const t = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(t.getDate())}.${p(t.getMonth() + 1)}.${t.getFullYear()}, ${p(t.getHours())}:${p(t.getMinutes())}`
}
