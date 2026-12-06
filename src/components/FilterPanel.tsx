import { Check, Crosshair, Download, Filter, MapPin, RotateCcw, Search, Trees, X } from 'lucide-react'
import type { Constituency, LayerKey, LayerVisibility, Mandal, Village } from '../types'
import { acColors, acShortName, layerLabels } from '../lib/data'
import { formatNumber } from '../lib/format'
import { Badge, CountBadge, SectionLabel, Switch } from './ui'

export type SelectionMode = 'mandal' | 'village'

interface FilterPanelProps {
  constituencies: Constituency[]
  mandals: Mandal[]
  filteredMandals: Mandal[]
  selectedIds: string[]
  villages: Village[]
  filteredVillages: Village[]
  selectedVillageIds: string[]
  selectionMode: SelectionMode
  acFilter: string
  search: string
  layers: LayerVisibility
  onAcFilter: (id: string) => void
  onSearch: (value: string) => void
  onSelectionMode: (mode: SelectionMode) => void
  onToggleMandal: (id: string) => void
  onToggleVillage: (id: string) => void
  onSelectMany: (ids: string[]) => void
  onSelectManyVillages: (ids: string[]) => void
  onClearSelection: () => void
  onFocusMandal: (id: string) => void
  onFocusVillage: (id: string) => void
  onToggleLayer: (key: LayerKey, value: boolean) => void
  onExport: () => void
}

function boundaryBadge(village: Village) {
  if (village.geometryStatus === 'matched') return null
  if (village.geometryStatus === 'alias') {
    return <Badge tone="amber">Name variant</Badge>
  }
  if (village.geometryStatus === 'urban-no-polygon') {
    return <Badge tone="slate">Urban town</Badge>
  }
  return <Badge tone="red">No polygon</Badge>
}

export function FilterPanel({
  constituencies,
  mandals,
  filteredMandals,
  selectedIds,
  villages,
  filteredVillages,
  selectedVillageIds,
  selectionMode,
  acFilter,
  search,
  layers,
  onAcFilter,
  onSearch,
  onSelectionMode,
  onToggleMandal,
  onToggleVillage,
  onSelectMany,
  onSelectManyVillages,
  onClearSelection,
  onFocusMandal,
  onFocusVillage,
  onToggleLayer,
  onExport,
}: FilterPanelProps) {
  const isVillageMode = selectionMode === 'village'
  const allVisibleSelected =
    filteredMandals.length > 0 && filteredMandals.every((mandal) => selectedIds.includes(mandal.id))
  const selectableVillages = filteredVillages.filter(
    (village) => village.geometryStatus === 'matched' || village.geometryStatus === 'alias',
  )
  const allVisibleVillagesSelected =
    selectableVillages.length > 0 &&
    selectableVillages.every((village) => selectedVillageIds.includes(village.id))
  const selectedCount = isVillageMode ? selectedVillageIds.length : selectedIds.length

  return (
    <aside className="order-2 flex min-h-0 flex-col gap-3 xl:order-1">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-white shadow-card">
        <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-ink-400" />
            <h2 className="text-[12px] font-bold uppercase tracking-[0.12em] text-ink-700">Scope &amp; filters</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              onSearch('')
              onClearSelection()
            }}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10.5px] font-semibold text-ink-400 transition-colors hover:bg-ink-50 hover:text-ink-700"
          >
            <RotateCcw className="h-3 w-3" />
            Reset selection
          </button>
        </div>

        <div className="space-y-3 border-b border-ink-100 px-4 py-3">
          <div className="flex items-center justify-between">
            <SectionLabel>Assembly Constituency</SectionLabel>
            <CountBadge>{constituencies.length}</CountBadge>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onAcFilter('all')}
              className={
                acFilter === 'all'
                  ? 'flex items-center justify-between rounded-lg border border-ink-800 bg-ink-900 px-2.5 py-2 text-left text-[11px] font-semibold text-white shadow-sm'
                  : 'flex items-center justify-between rounded-lg border border-ink-200 bg-white px-2.5 py-2 text-left text-[11px] font-semibold text-ink-600 transition-colors hover:border-ink-300 hover:bg-ink-50'
              }
            >
              <span>All constituencies</span>
              <span className={acFilter === 'all' ? 'text-white/55' : 'text-ink-400'}>{mandals.length}</span>
            </button>
            {constituencies.map((ac) => {
              const count = mandals.filter((mandal) => mandal.acId === ac.id).length
              const active = acFilter === ac.id
              return (
                <button
                  key={ac.id}
                  type="button"
                  onClick={() => onAcFilter(ac.id)}
                  className={
                    active
                      ? 'flex items-center justify-between rounded-lg border border-ink-800 bg-ink-900 px-2.5 py-2 text-left text-[11px] font-semibold text-white shadow-sm'
                      : 'flex items-center justify-between rounded-lg border border-ink-200 bg-white px-2.5 py-2 text-left text-[11px] font-semibold text-ink-600 transition-colors hover:border-ink-300 hover:bg-ink-50'
                  }
                  title={ac.name}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: acColors[ac.id] }} />
                    <span className="truncate">{acShortName(ac.id)}</span>
                  </span>
                  <span className={active ? 'text-white/55' : 'text-ink-400'}>{count}</span>
                </button>
              )
            })}
          </div>
          {acFilter !== 'all' ? (
            <p className="text-[10.5px] leading-4 text-ink-400">
              Map, KPIs, inspector and tables are scoped to{' '}
              <span className="font-semibold text-ink-600">{constituencies.find((ac) => ac.id === acFilter)?.name}</span>.
            </p>
          ) : null}
        </div>

        <div className="border-b border-ink-100 px-4 py-3">
          <SectionLabel>Selection granularity</SectionLabel>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onSelectionMode('mandal')}
              className={
                selectionMode === 'mandal'
                  ? 'flex items-center justify-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900 px-2 py-1.5 text-[10.5px] font-semibold text-white'
                  : 'flex items-center justify-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2 py-1.5 text-[10.5px] font-semibold text-ink-500 hover:bg-ink-50'
              }
            >
              <MapPin className="h-3 w-3" />
              Mandal
            </button>
            <button
              type="button"
              onClick={() => onSelectionMode('village')}
              className={
                selectionMode === 'village'
                  ? 'flex items-center justify-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900 px-2 py-1.5 text-[10.5px] font-semibold text-white'
                  : 'flex items-center justify-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2 py-1.5 text-[10.5px] font-semibold text-ink-500 hover:bg-ink-50'
              }
            >
              <Trees className="h-3 w-3" />
              Village
            </button>
          </div>
          <p className="mt-1.5 text-[10px] leading-4 text-ink-400">
            {isVillageMode
              ? 'Click village polygons on the map or pick them below. Form 20 and Muslim figures stay at parent-mandal level.'
              : 'Click mandals on the map or pick them below to build a combined sandbox.'}
          </p>
        </div>

        <div className="border-b border-ink-100 px-4 py-3">
          <SectionLabel>Map layers</SectionLabel>
          <div className="mt-1 divide-y divide-ink-100/80">
            {layerLabels.map((layer) => (
              <Switch
                key={layer.key}
                label={layer.label}
                note={layer.note}
                checked={layers[layer.key]}
                disabled={layer.disabled}
                onChange={(value) => onToggleLayer(layer.key, value)}
              />
            ))}
          </div>
          <p className="mt-2 text-[10px] leading-4 text-ink-400">
            Forest and river switches are shown disabled because no natural-boundary vector file was supplied.
          </p>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between px-4 pt-3">
            <div className="flex items-center gap-2">
              <SectionLabel>{isVillageMode ? 'Villages' : 'Mandals'}</SectionLabel>
              <CountBadge>{isVillageMode ? filteredVillages.length : filteredMandals.length}</CountBadge>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  isVillageMode
                    ? onSelectManyVillages(selectableVillages.map((village) => village.id))
                    : onSelectMany(filteredMandals.map((mandal) => mandal.id))
                }
                className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-ink-500 transition-colors hover:bg-ink-50 hover:text-ink-800"
              >
                {isVillageMode
                  ? allVisibleVillagesSelected
                    ? 'All selected'
                    : 'Select visible'
                  : allVisibleSelected
                    ? 'All selected'
                    : 'Select visible'}
              </button>
              {selectedCount > 0 ? (
                <button
                  type="button"
                  onClick={onClearSelection}
                  className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-rose-600 transition-colors hover:bg-rose-50"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          <div className="px-4 pb-2 pt-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-300" />
              <input
                type="search"
                value={search}
                onChange={(event) => onSearch(event.target.value)}
                placeholder={isVillageMode ? `Search ${villages.length} villages…` : 'Search 19 mandals…'}
                aria-label={isVillageMode ? 'Search villages' : 'Search mandals'}
                className="w-full rounded-lg border border-ink-200 bg-ink-50/60 py-1.5 pl-8 pr-7 text-[11.5px] text-ink-800 outline-none transition-colors placeholder:text-ink-300 focus:border-ink-400 focus:bg-white"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => onSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-400 hover:text-ink-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="max-h-[340px] min-h-0 flex-1 overflow-y-auto px-2 pb-2 [scrollbar-width:thin] xl:max-h-none">
            {isVillageMode ? (
              filteredVillages.length === 0 ? (
                <div className="mx-2 mt-2 rounded-xl border border-dashed border-ink-200 bg-ink-50/50 px-3 py-6 text-center">
                  <p className="text-[11.5px] font-semibold text-ink-500">No villages match this filter</p>
                  <button
                    type="button"
                    onClick={() => onSearch('')}
                    className="mt-2 text-[10.5px] font-semibold text-ink-700 underline decoration-ink-300 underline-offset-2"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <ul className="space-y-0.5">
                  {filteredVillages.map((village) => {
                    const selected = selectedVillageIds.includes(village.id)
                    const selectable =
                      village.geometryStatus === 'matched' || village.geometryStatus === 'alias'
                    return (
                      <li key={village.id}>
                        <div
                          className={
                            selected
                              ? 'group flex items-center gap-2 rounded-lg border border-gold-500/40 bg-gold-500/10 px-2 py-1.5'
                              : selectable
                                ? 'group flex items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 transition-colors hover:bg-ink-50'
                                : 'group flex items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 opacity-60'
                          }
                        >
                          <label
                            className={
                              selectable
                                ? 'flex min-w-0 flex-1 cursor-pointer items-center gap-2.5'
                                : 'flex min-w-0 flex-1 cursor-not-allowed items-center gap-2.5'
                            }
                          >
                            <input
                              type="checkbox"
                              checked={selected}
                              disabled={!selectable}
                              onChange={() => onToggleVillage(village.id)}
                              className="sr-only"
                            />
                            <span
                              aria-hidden="true"
                              className={
                                selected
                                  ? 'flex h-4 w-4 shrink-0 items-center justify-center rounded border border-gold-500 bg-gold-500 text-white'
                                  : 'flex h-4 w-4 shrink-0 items-center justify-center rounded border border-ink-300 bg-white text-transparent transition-colors group-hover:border-ink-400'
                              }
                            >
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                <span className="truncate text-[11.5px] font-semibold text-ink-800">{village.name}</span>
                                {boundaryBadge(village)}
                              </span>
                              <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-400">
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: acColors[village.acId] }}
                                />
                                <span className="truncate">{village.mandalName}</span>
                                <span className="text-ink-300">·</span>
                                <span className="tabular-nums">{formatNumber(village.population)}</span>
                              </span>
                            </span>
                          </label>
                          {village.bbox ? (
                            <button
                              type="button"
                              onClick={() => onFocusVillage(village.id)}
                              aria-label={`Zoom to ${village.name}`}
                              title={`Zoom to ${village.name}`}
                              className="rounded p-1 text-ink-300 opacity-0 transition-all hover:bg-white hover:text-ink-700 focus:opacity-100 group-hover:opacity-100"
                            >
                              <Crosshair className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )
            ) : filteredMandals.length === 0 ? (
              <div className="mx-2 mt-2 rounded-xl border border-dashed border-ink-200 bg-ink-50/50 px-3 py-6 text-center">
                <p className="text-[11.5px] font-semibold text-ink-500">No mandals match this filter</p>
                <button
                  type="button"
                  onClick={() => onSearch('')}
                  className="mt-2 text-[10.5px] font-semibold text-ink-700 underline decoration-ink-300 underline-offset-2"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <ul className="space-y-0.5">
                {filteredMandals.map((mandal) => {
                  const selected = selectedIds.includes(mandal.id)
                  return (
                    <li key={mandal.id}>
                      <div
                        className={
                          selected
                            ? 'group flex items-center gap-2 rounded-lg border border-gold-500/40 bg-gold-500/10 px-2 py-1.5'
                            : 'group flex items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 transition-colors hover:bg-ink-50'
                        }
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => onToggleMandal(mandal.id)}
                            className="sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={
                              selected
                                ? 'flex h-4 w-4 shrink-0 items-center justify-center rounded border border-gold-500 bg-gold-500 text-white'
                                : 'flex h-4 w-4 shrink-0 items-center justify-center rounded border border-ink-300 bg-white text-transparent transition-colors group-hover:border-ink-400'
                            }
                          >
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[11.5px] font-semibold text-ink-800">{mandal.name}</span>
                              {mandal.boothCoverage === 'full' ? (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                                  title="Polling-station roll extract available"
                                />
                              ) : null}
                            </span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-400">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: acColors[mandal.acId] }}
                              />
                              {acShortName(mandal.acId)}
                              <span className="text-ink-300">·</span>
                              <span className="tabular-nums">{formatNumber(mandal.population)}</span>
                            </span>
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => onFocusMandal(mandal.id)}
                          aria-label={`Zoom to ${mandal.name}`}
                          title={`Zoom to ${mandal.name}`}
                          className="rounded p-1 text-ink-300 opacity-0 transition-all hover:bg-white hover:text-ink-700 focus:opacity-100 group-hover:opacity-100"
                        >
                          <Crosshair className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-ink-100 bg-ink-50/40 px-4 py-3">
            <button
              type="button"
              onClick={onExport}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={
                isVillageMode
                  ? selectedVillageIds.length === 0 && filteredVillages.length === 0
                  : selectedIds.length === 0 && filteredMandals.length === 0
              }
            >
              <Download className="h-3.5 w-3.5" />
              {isVillageMode
                ? selectedVillageIds.length > 0
                  ? `Export ${selectedVillageIds.length} selected village${selectedVillageIds.length === 1 ? '' : 's'}`
                  : `Export ${filteredVillages.length} filtered village${filteredVillages.length === 1 ? '' : 's'}`
                : selectedIds.length > 0
                  ? `Export ${selectedIds.length} selected mandal${selectedIds.length === 1 ? '' : 's'}`
                  : `Export ${filteredMandals.length} filtered mandal${filteredMandals.length === 1 ? '' : 's'}`}
            </button>
            <div className="mt-2 flex items-center justify-between text-[10px] text-ink-400">
              <span>{selectedCount} selected on map</span>
              <Badge tone="outline">CSV · raw values</Badge>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}
