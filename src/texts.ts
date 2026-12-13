/** Deutsche Bezeichnungen, gleichlautend mit strings.xml der App. */

export const FUEL_TYPE: Record<string, string> = {
  PETROL: 'Benzin', DIESEL: 'Diesel', LPG: 'Autogas', CNG: 'Erdgas', ELECTRIC: 'Elektro',
  HYBRID_PETROL: 'Hybrid Benzin', HYBRID_DIESEL: 'Hybrid Diesel',
}

export const FUEL_GRADE: Record<string, string> = {
  SUPER_E5: 'Super', SUPER_E10: 'E10', SUPER_PLUS: 'Super Plus', DIESEL: 'Diesel', LPG: 'LPG', CNG: 'CNG', OTHER: 'Sonstige',
}

export const DEADLINE_TYPE: Record<string, string> = {
  HU: 'Hauptuntersuchung', INSURANCE: 'Versicherung', TAX: 'Kfz-Steuer', TIRE_CHANGE: 'Reifenwechsel',
  WARRANTY: 'Garantie', OTHER: 'Termin',
}

export const EXPENSE_CATEGORY: Record<string, string> = {
  INSURANCE: 'Versicherung', TAX: 'Steuer', PARKING: 'Parken', WASH: 'Wäsche', TOLL: 'Maut, Vignette', TIRES: 'Reifen',
  ACCESSORIES: 'Zubehör', FINANCING: 'Finanzierung, Leasing', OTHER: 'Sonstiges',
}

export const EXPENSE_INTERVAL: Record<string, string> = {
  NONE: 'Einmalig', MONTHLY: 'Monatlich', QUARTERLY: 'Vierteljährlich', HALF_YEARLY: 'Halbjährlich', YEARLY: 'Jährlich',
}

export const DOCUMENT_TYPE: Record<string, string> = {
  REGISTRATION: 'Fahrzeugschein', INSURANCE_POLICY: 'Versicherungspolice', HU_REPORT: 'HU-Bericht', INVOICE: 'Rechnung',
  RECEIPT: 'Beleg', WARRANTY: 'Garantie', OTHER: 'Sonstiges',
}

export const costGroupLabel = (group: string): string =>
  group === 'fuel' ? 'Sprit' : group === 'service' ? 'Werkstatt' : (EXPENSE_CATEGORY[group] ?? group)

export const label = (map: Record<string, string>, key: string | null | undefined): string => (key ? (map[key] ?? key) : '')
