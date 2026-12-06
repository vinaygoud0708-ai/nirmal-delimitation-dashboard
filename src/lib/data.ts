import type { FeatureCollection } from '../types'
import rawData from '../data/nirmal-data.json'
import rawReport from '../data/reconciliation-report.json'
import rawMandalsGeo from '../data/geo/mandals.geojson?raw'
import rawVillagesGeo from '../data/geo/villages.geojson?raw'
import rawConstituenciesGeo from '../data/geo/constituencies.geojson?raw'
import rawDistrictGeo from '../data/geo/district.geojson?raw'
import rawForestsGeo from '../data/geo/forests.geojson?raw'
import rawRiversGeo from '../data/geo/rivers.geojson?raw'
import type { Constituency, Mandal, NirmalData, ReconciliationReport, Village } from '../types'

export const data = rawData as unknown as NirmalData
export const report = rawReport as unknown as ReconciliationReport

export const mandalsGeo = JSON.parse(rawMandalsGeo) as FeatureCollection
export const villagesGeo = JSON.parse(rawVillagesGeo) as FeatureCollection
export const constituenciesGeo = JSON.parse(rawConstituenciesGeo) as FeatureCollection
export const districtGeo = JSON.parse(rawDistrictGeo) as FeatureCollection
export const forestsGeo = JSON.parse(rawForestsGeo) as FeatureCollection
export const riversGeo = JSON.parse(rawRiversGeo) as FeatureCollection

export const mandalById = new Map<string, Mandal>(data.mandals.map((mandal) => [mandal.id, mandal]))
export const villageById = new Map<string, Village>(data.villages.map((village) => [village.id, village]))
export const acById = new Map<string, Constituency>(
  data.constituencies.map((constituency) => [constituency.id, constituency]),
)

export const acColors: Record<string, string> = {
  'khanapur-st': '#2563eb',
  nirmal: '#0f766e',
  mudhole: '#b45309',
}

export const acTints: Record<string, string> = {
  'khanapur-st': '#93c5fd',
  nirmal: '#5eead4',
  mudhole: '#fcd34d',
}

export const acShortNames: Record<string, string> = {
  'khanapur-st': 'Khanapur',
  nirmal: 'Nirmal',
  mudhole: 'Mudhole',
}

export const partyColors: Record<'BRS' | 'INC' | 'BJP' | 'Others', string> = {
  BRS: '#d81b60',
  INC: '#0284c7',
  BJP: '#f97316',
  Others: '#64748b',
}

export function mandalName(id: string | null | undefined): string {
  if (!id) return '—'
  return mandalById.get(id)?.name ?? id
}

export function acName(id: string | null | undefined): string {
  if (!id) return '—'
  return acById.get(id)?.name ?? id
}

export function acShortName(id: string | null | undefined): string {
  if (!id) return '—'
  return acShortNames[id] ?? acName(id)
}

export const districtBounds = data.district.bbox

export function mandalBounds(id: string): [number, number, number, number] | null {
  return mandalById.get(id)?.bbox ?? null
}

export function acBounds(id: string): [number, number, number, number] | null {
  return acById.get(id)?.bbox ?? null
}

export const layerLabels: Array<{ key: 'mandals' | 'villages' | 'acBorders' | 'districtBoundary' | 'labels' | 'forests' | 'rivers'; label: string; disabled?: boolean; note?: string }> = [
  { key: 'mandals', label: 'Mandal fills & borders' },
  { key: 'villages', label: 'Village boundaries' },
  { key: 'acBorders', label: 'Assembly Constituency borders' },
  { key: 'districtBoundary', label: 'District outer boundary' },
  { key: 'labels', label: 'Map labels' },
  {
    key: 'forests',
    label: 'Forest cover',
    disabled: true,
    note: 'No forest vector layer was supplied',
  },
  {
    key: 'rivers',
    label: 'Rivers & waterbodies',
    disabled: true,
    note: 'No river vector layer was supplied',
  },
]
