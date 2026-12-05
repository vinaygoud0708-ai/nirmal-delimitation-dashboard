import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Search, X } from 'lucide-react'
import type { Booth } from '../../types'
import type { CsvColumn } from '../../lib/csv'
import { downloadCsv } from '../../lib/csv'
import { acColors, acShortName, data } from '../../lib/data'
import { cx, formatNumber, todayStamp } from '../../lib/format'
import { Badge, CountBadge, InfoNote } from '../ui'

const PAGE_SIZE = 25

interface BoothTabProps {
  acFilter: string
}

export function BoothTab({ acFilter }: BoothTabProps) {
  const [query, setQuery] = useState('')
  const [mandalFilter, setMandalFilter] = useState('all')
  const [page, setPage] = useState(1)

  const boothMandals = useMemo(() => {
    const ids = new Set(data.booths.map((booth) => booth.mandalId))
    return data.mandals.filter((mandal) => ids.has(mandal.id))
  }, [])

  const mandalOptions = useMemo(
    () => boothMandals.filter((mandal) => acFilter === 'all' || mandal.acId === acFilter),
    [boothMandals, acFilter],
  )

  useEffect(() => {
    if (mandalFilter !== 'all' && !mandalOptions.some((mandal) => mandal.id === mandalFilter)) {
      setMandalFilter('all')
    }
  }, [mandalFilter, mandalOptions])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.booths.filter((booth) => {
      if (acFilter !== 'all' && booth.acId !== acFilter) return false
      if (mandalFilter !== 'all' && booth.mandalId !== mandalFilter) return false
      if (!q) return true
      return `${booth.partNo} ${booth.pollingStation} ${booth.mandalName} ${booth.villages.join(' ')}`
        .toLowerCase()
        .includes(q)
    })
  }, [acFilter, mandalFilter, query])

  useEffect(() => {
    setPage(1)
  }, [acFilter, mandalFilter, query])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const start = (safePage - 1) * PAGE_SIZE
  const pageRows = filtered.slice(start, start + PAGE_SIZE)
  const electors = filtered.reduce((total, booth) => total + booth.electors, 0)
  const coveredMandals = new Set(filtered.map((booth) => booth.mandalId)).size

  const columns: Array<CsvColumn<Booth>> = [
    { key: 'part_no', label: 'Part number', value: (booth) => booth.partNo },
    { key: 'polling_station', label: 'Polling station', value: (booth) => booth.pollingStation },
    { key: 'villages', label: 'Villages', value: (booth) => booth.villages.join('; ') },
    { key: 'mandal', label: 'Mandal', value: (booth) => booth.mandalName },
    { key: 'assembly_constituency', label: 'Assembly Constituency', value: (booth) => acShortName(booth.acId) },
    { key: 'electors', label: 'Electors', value: (booth) => booth.electors },
    { key: 'sc', label: 'SC', value: (booth) => booth.sc },
    { key: 'st', label: 'ST', value: (booth) => booth.st },
    { key: 'bc', label: 'BC', value: (booth) => booth.bc },
    { key: 'oc', label: 'OC', value: (booth) => booth.oc },
    { key: 'muslim', label: 'Muslim', value: (booth) => booth.muslim },
    { key: 'christian', label: 'Christian', value: (booth) => booth.christian },
    { key: 'hindu', label: 'Hindu (religion)', value: (booth) => booth.hindu },
    { key: 'source', label: 'Source type', value: (booth) => booth.boothType },
  ]

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-[16px] font-extrabold tracking-tight text-ink-900">Polling-station explorer</h3>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-4 text-ink-400">
            307 voter-roll parts from the Master workbook, covering the 8 Nirmal AC mandals. Electors are a 2024 roll extract;
            no booth-level Form 20 votes were supplied.
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadCsv(`nirmal-polling-stations-${todayStamp()}.csv`, filtered, columns)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-[10.5px] font-semibold text-ink-600 transition-colors hover:bg-ink-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export stations ({filtered.length})
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-ink-200/70 bg-white px-3 py-2.5 shadow-card">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">Stations</p>
          <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink-900">{formatNumber(filtered.length)}</p>
          <p className="text-[9.5px] text-ink-400">of 307 supplied</p>
        </div>
        <div className="rounded-xl border border-ink-200/70 bg-white px-3 py-2.5 shadow-card">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">Electors</p>
          <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink-900">{formatNumber(electors)}</p>
          <p className="text-[9.5px] text-ink-400">in filtered stations</p>
        </div>
        <div className="rounded-xl border border-ink-200/70 bg-white px-3 py-2.5 shadow-card">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">Mandals covered</p>
          <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink-900">{coveredMandals}</p>
          <p className="text-[9.5px] text-ink-400">8 of 19 district-wide</p>
        </div>
        <div className="rounded-xl border border-ink-200/70 bg-white px-3 py-2.5 shadow-card">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-ink-400">Average electors</p>
          <p className="mt-0.5 text-[17px] font-semibold tabular-nums text-ink-900">
            {filtered.length ? formatNumber(electors / filtered.length) : '—'}
          </p>
          <p className="text-[9.5px] text-ink-400">per station</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[210px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-300" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search part, station, village or mandal…"
            className="w-full rounded-lg border border-ink-200 bg-white py-1.5 pl-8 pr-7 text-[11px] text-ink-800 outline-none transition-colors placeholder:text-ink-300 focus:border-ink-400"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear station search"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-400 hover:text-ink-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <select
          value={mandalFilter}
          onChange={(event) => setMandalFilter(event.target.value)}
          aria-label="Filter by mandal"
          className="rounded-lg border border-ink-200 bg-white px-2 py-1.5 text-[10.5px] font-medium text-ink-600 outline-none focus:border-ink-400"
        >
          <option value="all">All covered mandals</option>
          {mandalOptions.map((mandal) => (
            <option key={mandal.id} value={mandal.id}>
              {mandal.name}
            </option>
          ))}
        </select>
        <Badge tone="outline">
          <CountBadge>{filtered.length}</CountBadge>
          rows
        </Badge>
      </div>

      <div className="overflow-hidden rounded-xl border border-ink-200/70">
        <div className="overflow-x-auto [scrollbar-width:thin]">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <thead className="bg-ink-50/95">
              <tr className="border-b border-ink-200">
                {['Part', 'Polling station', 'Village(s)', 'Mandal', 'AC', 'Electors', 'SC', 'ST', 'BC', 'OC', 'Muslim'].map(
                  (heading) => (
                    <th
                      key={heading}
                      className={cx(
                        'whitespace-nowrap px-2.5 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400',
                        ['Electors', 'SC', 'ST', 'BC', 'OC', 'Muslim'].includes(heading) && 'text-right',
                      )}
                    >
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-[11.5px] text-ink-400">
                    No polling stations match the current filters.
                  </td>
                </tr>
              ) : (
                pageRows.map((booth) => (
                  <tr key={booth.id} className="border-b border-ink-100 last:border-0 hover:bg-gold-500/[0.04]">
                    <td className="px-2.5 py-2 text-[10.5px] font-semibold tabular-nums text-ink-700">{booth.partNo}</td>
                    <td className="max-w-[260px] px-2.5 py-2 text-[10.5px] text-ink-700">
                      <span className="line-clamp-1">{booth.pollingStation}</span>
                      {booth.additionalStationNames.length > 0 ? (
                        <span className="text-[9px] text-ink-400">+{booth.additionalStationNames.length} more names</span>
                      ) : null}
                    </td>
                    <td className="max-w-[220px] px-2.5 py-2 text-[10px] text-ink-500">
                      <span className="line-clamp-1">{booth.villages.join(', ')}</span>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 text-[10.5px] text-ink-600">{booth.mandalName}</td>
                    <td className="whitespace-nowrap px-2.5 py-2 text-[10px]">
                      <span className="inline-flex items-center gap-1 text-ink-500">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[booth.acId] }} />
                        {acShortName(booth.acId)}
                      </span>
                    </td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] font-semibold tabular-nums text-ink-800">
                      {formatNumber(booth.electors)}
                    </td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">{formatNumber(booth.sc)}</td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">{formatNumber(booth.st)}</td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">{formatNumber(booth.bc)}</td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">{formatNumber(booth.oc)}</td>
                    <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">{formatNumber(booth.muslim)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 bg-ink-50/60 px-3 py-2">
          <p className="text-[10px] text-ink-400">
            Showing {filtered.length === 0 ? 0 : start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} of{' '}
            {formatNumber(filtered.length)} stations
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={safePage <= 1}
              className="inline-flex items-center gap-1 rounded-md border border-ink-200 bg-white px-2 py-1 text-[10px] font-semibold text-ink-600 disabled:opacity-40"
            >
              <ChevronLeft className="h-3 w-3" />
              Prev
            </button>
            <span className="px-1 text-[10px] tabular-nums text-ink-500">
              {safePage} / {pageCount}
            </span>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              disabled={safePage >= pageCount}
              className="inline-flex items-center gap-1 rounded-md border border-ink-200 bg-white px-2 py-1 text-[10px] font-semibold text-ink-600 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <InfoNote tone="blue">
          <strong className="font-semibold">Roll extract, not votes.</strong> Elector counts come from the Master voter-roll
          workbook. The Form 20 sheet in the Census workbook has no booth-level vote counts, so no vote columns are shown.
        </InfoNote>
        <InfoNote tone="amber">
          <strong className="font-semibold">Partial coverage.</strong> Stations are supplied for 8 Nirmal AC mandals only.
          Khanapur (ST) and Mudhole have no booth-level rows in the supplied workbook. The map and KPI totals do not infer
          missing booths.
        </InfoNote>
      </div>
    </div>
  )
}
