import { useMemo, useState } from 'react'
import { Database, Info, Sparkles, X } from 'lucide-react'
import type { BasemapMode, DataTabKey, FocusTarget, LayerKey, LayerVisibility, Mandal } from './types'
import { data } from './lib/data'
import { acById, mandalById } from './lib/data'
import { aggregateConstituency, aggregateDistrict, aggregateMandals } from './lib/aggregate'
import type { InspectorScope } from './components/Inspector'
import { downloadCsv } from './lib/csv'
import type { CsvColumn } from './lib/csv'
import { todayStamp } from './lib/format'
import { Header } from './components/Header'
import { KpiStrip } from './components/KpiStrip'
import { FilterPanel } from './components/FilterPanel'
import { MapView } from './components/MapView'
import { Inspector } from './components/Inspector'
import { DataTabs } from './components/DataTabs'
import { Badge } from './components/ui'

const initialLayers: LayerVisibility = {
  mandals: true,
  acBorders: true,
  districtBoundary: true,
  labels: true,
  forests: false,
  rivers: false,
}

const mandalExportColumns: Array<CsvColumn<Mandal>> = [
  { key: 'mandal', label: 'Mandal', value: (mandal) => mandal.name },
  { key: 'census_name', label: 'Census name', value: (mandal) => mandal.censusName },
  { key: 'assembly_constituency', label: 'Assembly Constituency', value: (mandal) => mandal.acName },
  { key: 'parliamentary_constituency', label: 'Parliamentary Constituency', value: (mandal) => mandal.pcName },
  { key: 'population_2011', label: 'Population 2011', value: (mandal) => mandal.population },
  { key: 'sc', label: 'SC population', value: (mandal) => mandal.sc },
  { key: 'sc_pct', label: 'SC %', value: (mandal) => mandal.scPct ?? '' },
  { key: 'st', label: 'ST population', value: (mandal) => mandal.st },
  { key: 'st_pct', label: 'ST %', value: (mandal) => mandal.stPct ?? '' },
  { key: 'sc_st', label: 'SC + ST population', value: (mandal) => mandal.scSt },
  { key: 'sc_male', label: 'SC male', value: (mandal) => mandal.scMale },
  { key: 'sc_female', label: 'SC female', value: (mandal) => mandal.scFemale },
  { key: 'st_male', label: 'ST male', value: (mandal) => mandal.stMale },
  { key: 'st_female', label: 'ST female', value: (mandal) => mandal.stFemale },
  { key: 'urban', label: 'Urban population', value: (mandal) => mandal.urban },
  { key: 'rural', label: 'Rural population', value: (mandal) => mandal.rural },
  { key: 'urban_pct', label: 'Urban %', value: (mandal) => mandal.urbanPct ?? '' },
  { key: 'muslim', label: 'Muslim population (modelled)', value: (mandal) => mandal.muslim ?? '' },
  { key: 'muslim_pct', label: 'Muslim % (modelled)', value: (mandal) => mandal.muslimPct ?? '' },
  { key: 'booth_electors', label: 'Polling-station electors', value: (mandal) => mandal.boothElectors ?? '' },
  { key: 'booth_count', label: 'Polling stations', value: (mandal) => mandal.boothCount },
  { key: 'booth_coverage', label: 'Booth coverage', value: (mandal) => mandal.boothCoverage },
  { key: 'population_share_pct', label: 'District population share %', value: (mandal) => mandal.populationSharePct ?? '' },
]

export default function App() {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [acFilter, setAcFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [layers, setLayers] = useState<LayerVisibility>(initialLayers)
  const [basemap, setBasemap] = useState<BasemapMode>('light')
  const [focus, setFocus] = useState<FocusTarget | null>(null)
  const [activeTab, setActiveTab] = useState<DataTabKey>('crosswalk')
  const [mapFullscreen, setMapFullscreen] = useState(false)

  const selectedMandals = useMemo(
    () => data.mandals.filter((mandal) => selectedIds.includes(mandal.id)),
    [selectedIds],
  )

  const acFilterObject = acFilter === 'all' ? null : (acById.get(acFilter) ?? null)

  const scope: InspectorScope = selectedMandals.length
    ? { kind: 'selection', mandals: selectedMandals }
    : acFilterObject
      ? { kind: 'ac', ac: acFilterObject }
      : { kind: 'district' }

  const aggregate = useMemo(() => {
    if (selectedMandals.length) return aggregateMandals(selectedMandals)
    if (acFilterObject) return aggregateConstituency(acFilterObject)
    return aggregateDistrict(data.district)
  }, [selectedMandals, acFilterObject])

  const kpiScope = useMemo(() => {
    if (selectedMandals.length) {
      return {
        label: `${selectedMandals.length} mandal${selectedMandals.length === 1 ? '' : 's'} selected`,
        kind: 'selection' as const,
        detail: 'Combined sandbox · 2011 Census · Form 20 shares shown per mandal',
      }
    }
    if (acFilterObject) {
      return {
        label: `${acFilterObject.name} AC`,
        kind: 'ac' as const,
        detail: `${acFilterObject.mandalCount} mandals · 2011 Census · official ECI 2023 result`,
      }
    }
    return {
      label: 'Nirmal district',
      kind: 'district' as const,
      detail: '19 mandals · 3 Assembly Constituencies · 2011 Census baseline',
    }
  }, [selectedMandals, acFilterObject])

  const filteredMandals = useMemo(() => {
    const query = search.trim().toLowerCase()
    return data.mandals.filter((mandal) => {
      if (acFilter !== 'all' && mandal.acId !== acFilter) return false
      if (!query) return true
      return `${mandal.name} ${mandal.censusName} ${mandal.acName} ${mandal.gisName}`.toLowerCase().includes(query)
    })
  }, [acFilter, search])

  function applyAcFilter(id: string) {
    setAcFilter(id)
    setSelectedIds([])
    setFocus({
      kind: id === 'all' ? 'district' : 'ac',
      id: id === 'all' ? undefined : id,
      nonce: Date.now(),
    })
  }

  function toggleMandal(id: string) {
    const mandal = mandalById.get(id)
    if (!mandal) return
    if (selectedIds.includes(id)) {
      setSelectedIds((current) => current.filter((value) => value !== id))
      return
    }
    if (acFilter !== 'all' && mandal.acId !== acFilter) {
      // Keep the AC filter, visible list and map selection in sync.
      setAcFilter(mandal.acId)
      setSelectedIds([id])
      return
    }
    setSelectedIds((current) => [...current, id])
  }

  function removeMandal(id: string) {
    setSelectedIds((current) => current.filter((value) => value !== id))
  }

  function selectMany(ids: string[]) {
    setSelectedIds((current) => Array.from(new Set([...current, ...ids])))
  }

  function clearSelection() {
    setSelectedIds([])
  }

  function focusMandal(id: string) {
    const mandal = mandalById.get(id)
    if (!mandal) return
    if (acFilter !== 'all' && mandal.acId !== acFilter) {
      setAcFilter(mandal.acId)
    }
    setFocus({ kind: 'mandal', id, nonce: Date.now() })
  }

  function focusAc(id: string) {
    setFocus({ kind: 'ac', id, nonce: Date.now() })
  }

  function openAudit() {
    setActiveTab('audit')
    window.requestAnimationFrame(() => {
      document.getElementById('data-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function exportMandalRows(rows: Mandal[], label: string) {
    if (!rows.length) return
    downloadCsv(`nirmal-${label}-${todayStamp()}.csv`, rows, mandalExportColumns)
  }

  function handleExportSelection() {
    if (selectedMandals.length) {
      exportMandalRows(selectedMandals, 'selected-mandals')
    } else {
      exportMandalRows(filteredMandals, 'filtered-mandals')
    }
  }

  return (
    <div className="min-h-screen bg-ink-50 text-ink-900">
      <Header onOpenAudit={openAudit} />

      <KpiStrip scope={kpiScope} aggregate={aggregate} />

      <div className="mx-auto mt-3 flex w-full max-w-[1800px] items-start gap-2 px-4 sm:px-6">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400" />
        <p className="text-[10.5px] leading-4 text-ink-400">
          <span className="font-semibold text-ink-600">Baseline disclosure:</span> all demographic figures are 2011 Census
          baseline values used for 2026 delimitation analysis — not 2026 projections. Form 20 absolute electors and votes are
          supplemented from official ECI 2023 results because the supplied workbook stores vote shares only.
        </p>
      </div>

      <main className="mx-auto w-full max-w-[1800px] px-4 pt-3 sm:px-6">
        <div className="grid gap-3 xl:h-[700px] xl:grid-cols-[300px_minmax(0,1fr)_374px]">
          <FilterPanel
            constituencies={data.constituencies}
            mandals={data.mandals}
            filteredMandals={filteredMandals}
            selectedIds={selectedIds}
            acFilter={acFilter}
            search={search}
            layers={layers}
            onAcFilter={applyAcFilter}
            onSearch={setSearch}
            onToggleMandal={toggleMandal}
            onSelectMany={selectMany}
            onClearSelection={clearSelection}
            onFocusMandal={focusMandal}
            onToggleLayer={(key: LayerKey, value: boolean) =>
              setLayers((current) => ({ ...current, [key]: value }))
            }
            onExport={handleExportSelection}
          />

          <div className="order-1 flex min-h-0 flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-white shadow-card xl:order-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <h2 className="text-[12px] font-bold uppercase tracking-[0.12em] text-ink-700">Spatial view</h2>
                <Badge tone="outline">
                  <Database className="h-3 w-3" />
                  WGS84 · 19 mandals
                </Badge>
              </div>
              <div className="flex items-center gap-1.5">
                {selectedIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="inline-flex items-center gap-1 rounded-md border border-gold-500/30 bg-gold-500/10 px-2 py-1 text-[10px] font-semibold text-[#7c5a12] hover:bg-gold-500/20"
                  >
                    <Sparkles className="h-3 w-3" />
                    {selectedIds.length} selected
                    <X className="h-3 w-3" />
                  </button>
                ) : (
                  <span className="hidden items-center gap-1 text-[10px] text-ink-400 sm:flex">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Click a mandal to build a sandbox
                  </span>
                )}
              </div>
            </div>
            <div className="min-h-[480px] flex-1">
              <MapView
                selectedIds={selectedIds}
                acFilter={acFilter}
                layers={layers}
                basemap={basemap}
                focus={focus}
                fullscreen={mapFullscreen}
                onToggleMandal={toggleMandal}
                onBasemapChange={setBasemap}
                onToggleFullscreen={() => setMapFullscreen((current) => !current)}
              />
            </div>
          </div>

          <Inspector
            scope={scope}
            aggregate={aggregate}
            onRemoveMandal={removeMandal}
            onClearSelection={clearSelection}
            onFocusMandal={focusMandal}
            onFocusAc={focusAc}
            onExportSelection={handleExportSelection}
            onOpenAudit={openAudit}
          />
        </div>

        <DataTabs activeTab={activeTab} onTabChange={setActiveTab} acFilter={acFilter} onAcFilter={applyAcFilter} />
      </main>

      <footer className="border-t border-ink-200/70 bg-white">
        <div className="mx-auto flex max-w-[1800px] flex-col gap-1.5 px-4 py-4 text-[10px] leading-4 text-ink-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            <span className="font-semibold text-ink-600">Sources:</span> Census of India 2011 (Nirmal mandal &amp; village totals),
            ECI Detailed Results 2023, CEO Telangana HoP-2024 final roll, Telangana district/mandal shapefiles. Basemaps: CARTO
            and Esri World Imagery — no API keys.
          </p>
          <p className="shrink-0">
            Generated {new Date(data.meta.generatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}{' '}
            · 2011 baseline / 2026 analysis
          </p>
        </div>
      </footer>
    </div>
  )
}
