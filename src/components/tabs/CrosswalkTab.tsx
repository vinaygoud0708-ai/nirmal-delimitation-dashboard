import { useState } from 'react'
import { Download, Search, SlidersHorizontal, X } from 'lucide-react'
import type { CsvColumn } from '../../lib/csv'
import { downloadCsv } from '../../lib/csv'
import type { Form20Unit } from '../../types'
import { acColors, acShortName, data, mandalById, partyColors } from '../../lib/data'
import { cx, formatNumber, formatPct, formatShare, formatSignedPct, todayStamp } from '../../lib/format'
import { Badge, CountBadge, InfoNote, PartyBadge, StatusPill } from '../ui'

type StatusFilter = 'all' | 'current' | 'flagged'

interface CrosswalkTabProps {
  acFilter: string
  onAcFilter: (id: string) => void
}

function statusMatches(status: StatusFilter, unit: Form20Unit): boolean {
  if (status === 'all') return true
  if (status === 'current') return unit.status === 'current'
  return unit.status !== 'current'
}

function ShareCells({ unit, year }: { unit: Form20Unit; year: 'election2023' | 'election2024' }) {
  const shares = unit[year]
  return (
    <>
      {(['BRS', 'INC', 'BJP', 'Others'] as const).map((party) => (
        <td key={party} className="whitespace-nowrap px-2 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: partyColors[party] }} />
            {formatShare(shares[party])}
          </span>
        </td>
      ))}
    </>
  )
}

export function CrosswalkTab({ acFilter, onAcFilter }: CrosswalkTabProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')

  const scoped = data.form20.filter((unit) => acFilter === 'all' || unit.acId === acFilter)
  const filtered = scoped.filter((unit) => {
    if (!statusMatches(statusFilter, unit)) return false
    if (!query.trim()) return true
    const haystack = `${unit.form20Name} ${unit.acName} ${unit.mandalId ? (mandalById.get(unit.mandalId)?.name ?? '') : ''} ${unit.note}`.toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  })

  const currentCount = data.form20.filter((unit) => unit.status === 'current').length
  const flaggedCount = data.form20.filter((unit) => unit.status !== 'current').length

  const columns: Array<CsvColumn<Form20Unit>> = [
    { key: 'assembly_constituency', label: 'Assembly Constituency', value: (unit) => unit.acName },
    { key: 'form20_unit', label: 'Form 20 unit', value: (unit) => unit.form20Name },
    {
      key: 'canonical_mandal',
      label: 'Canonical mandal',
      value: (unit) => (unit.mandalId ? (mandalById.get(unit.mandalId)?.name ?? unit.mandalId) : ''),
    },
    { key: 'status', label: 'Status', value: (unit) => unit.status },
    { key: 'actual_district', label: 'Actual district', value: (unit) => unit.actualDistrict ?? '' },
    {
      key: 'population_2011',
      label: 'Population 2011',
      value: (unit) => mandalById.get(unit.mandalId ?? '')?.population ?? '',
    },
    {
      key: 'sc_pct_2011',
      label: 'SC % 2011',
      value: (unit) => mandalById.get(unit.mandalId ?? '')?.scPct ?? '',
    },
    {
      key: 'st_pct_2011',
      label: 'ST % 2011',
      value: (unit) => mandalById.get(unit.mandalId ?? '')?.stPct ?? '',
    },
    { key: 'brs_2023_share', label: 'BRS 2023 share (0-1)', value: (unit) => unit.election2023.BRS },
    { key: 'inc_2023_share', label: 'INC 2023 share (0-1)', value: (unit) => unit.election2023.INC },
    { key: 'bjp_2023_share', label: 'BJP 2023 share (0-1)', value: (unit) => unit.election2023.BJP },
    { key: 'others_2023_share', label: 'Others 2023 share (0-1)', value: (unit) => unit.election2023.Others },
    { key: 'brs_2024_share', label: 'BRS 2024 share (0-1)', value: (unit) => unit.election2024.BRS },
    { key: 'inc_2024_share', label: 'INC 2024 share (0-1)', value: (unit) => unit.election2024.INC },
    { key: 'bjp_2024_share', label: 'BJP 2024 share (0-1)', value: (unit) => unit.election2024.BJP },
    { key: 'others_2024_share', label: 'Others 2024 share (0-1)', value: (unit) => unit.election2024.Others },
    { key: 'note', label: 'Audit note', value: (unit) => unit.note },
  ]

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-[16px] font-extrabold tracking-tight text-ink-900">
            Constituency → mandal crosswalk
          </h3>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-4 text-ink-400">
            Every Form 20 row is retained. Cross-district units stay visible but are excluded from Nirmal population and AC
            aggregates; the Narsapur_G overlap is flagged, never forced into a single bucket.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsv(`nirmal-form20-crosswalk-${todayStamp()}.csv`, filtered, columns)
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-[10.5px] font-semibold text-ink-600 transition-colors hover:bg-ink-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export crosswalk ({filtered.length})
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {data.constituencies.map((ac) => {
          const active = acFilter === ac.id
          const members = data.mandals.filter((mandal) => mandal.acId === ac.id)
          return (
            <button
              key={ac.id}
              type="button"
              onClick={() => onAcFilter(active ? 'all' : ac.id)}
              className={cx(
                'group rounded-xl border p-3 text-left transition-all',
                active
                  ? 'border-ink-800 bg-ink-900 text-white shadow-lift'
                  : 'border-ink-200/70 bg-white text-ink-800 shadow-card hover:-translate-y-0.5 hover:shadow-lift',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: active ? '#f2d27a' : acColors[ac.id] }} />
                  {ac.name}
                </span>
                {active ? <Badge tone="gold">Filtered</Badge> : <PartyBadge party={ac.election2023.winner.party} />}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <p className={active ? 'text-white/45' : 'text-ink-400'}>2011 population</p>
                  <p className="text-[13px] font-semibold tabular-nums">{formatNumber(ac.population)}</p>
                </div>
                <div>
                  <p className={active ? 'text-white/45' : 'text-ink-400'}>2023 electors</p>
                  <p className="text-[13px] font-semibold tabular-nums">{formatNumber(ac.electors2023)}</p>
                </div>
                <div>
                  <p className={active ? 'text-white/45' : 'text-ink-400'}>Turnout</p>
                  <p className="text-[12px] font-semibold tabular-nums">{formatPct(ac.turnoutPct2023)}</p>
                </div>
                <div>
                  <p className={active ? 'text-white/45' : 'text-ink-400'}>Deviation</p>
                  <p className={cx('text-[12px] font-semibold tabular-nums', !active && Math.abs(ac.deviationFromAveragePct) > 10 && 'text-amber-700')}>
                    {formatSignedPct(ac.deviationFromAveragePct, 1)}
                  </p>
                </div>
              </div>
              <p className={cx('mt-2 text-[9.5px]', active ? 'text-white/45' : 'text-ink-400')}>
                {members.length} mandals · winner {ac.election2023.winner.candidate}
              </p>
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-ink-200 bg-ink-50/60 p-0.5">
          {(
            [
              ['all', 'All rows', data.form20.length],
              ['current', 'Current Nirmal', currentCount],
              ['flagged', 'Flagged', flaggedCount],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors',
                statusFilter === key ? 'bg-white text-ink-800 shadow-sm' : 'text-ink-500 hover:text-ink-800',
              )}
            >
              {label}
              <CountBadge>{count}</CountBadge>
            </button>
          ))}
        </div>
        <div className="relative min-w-[190px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-300" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search unit, mandal or note…"
            className="w-full rounded-lg border border-ink-200 bg-white py-1.5 pl-8 pr-7 text-[11px] text-ink-800 outline-none transition-colors placeholder:text-ink-300 focus:border-ink-400"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear crosswalk search"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-400 hover:text-ink-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <Badge tone="outline">
          <SlidersHorizontal className="h-3 w-3" />
          {filtered.length} of {scoped.length} rows
        </Badge>
      </div>

      <div className="overflow-hidden rounded-xl border border-ink-200/70">
        <div className="max-h-[430px] overflow-auto [scrollbar-width:thin]">
          <table className="min-w-[1180px] w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-ink-50/95 backdrop-blur">
              <tr className="border-b border-ink-200">
                <th rowSpan={2} className="px-2.5 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400">AC</th>
                <th rowSpan={2} className="px-2.5 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400">Form 20 unit</th>
                <th rowSpan={2} className="px-2.5 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400">Canonical mandal</th>
                <th rowSpan={2} className="px-2.5 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400">Status</th>
                <th rowSpan={2} className="px-2.5 py-2 text-right text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400">Pop. 2011</th>
                <th rowSpan={2} className="px-2.5 py-2 text-right text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400">SC %</th>
                <th rowSpan={2} className="px-2.5 py-2 text-right text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400">ST %</th>
                <th colSpan={4} className="border-l border-ink-200 px-2.5 py-1.5 text-center text-[9px] font-bold uppercase tracking-[0.1em] text-ink-500">
                  2023 shares
                </th>
                <th colSpan={4} className="border-l border-ink-200 px-2.5 py-1.5 text-center text-[9px] font-bold uppercase tracking-[0.1em] text-ink-500">
                  2024 workbook shares
                </th>
              </tr>
              <tr className="border-b border-ink-200 text-[8.5px] font-bold uppercase tracking-wide text-ink-400">
                {(['BRS', 'INC', 'BJP', 'Others'] as const).map((party) => (
                  <th key={`23-${party}`} className="border-l border-ink-100 px-2 py-1 text-right" style={{ color: partyColors[party] }}>
                    {party}
                  </th>
                ))}
                {(['BRS', 'INC', 'BJP', 'Others'] as const).map((party) => (
                  <th key={`24-${party}`} className="border-l border-ink-100 px-2 py-1 text-right" style={{ color: partyColors[party] }}>
                    {party}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={15} className="px-4 py-10 text-center text-[11.5px] text-ink-400">
                    No Form 20 rows match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((unit) => {
                  const mandal = unit.mandalId ? mandalById.get(unit.mandalId) : undefined
                  return (
                    <tr key={unit.id} className="border-b border-ink-100 last:border-0 hover:bg-gold-500/[0.04]">
                      <td className="whitespace-nowrap px-2.5 py-2 text-[10.5px] font-medium text-ink-600">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[unit.acId] }} />
                          {acShortName(unit.acId)}
                        </span>
                      </td>
                      <td className="px-2.5 py-2">
                        <p className="text-[10.5px] font-semibold text-ink-800">{unit.form20Name}</p>
                        {unit.actualDistrict && unit.status === 'cross_district' ? (
                          <p className="text-[9px] text-violet-600">Actually in {unit.actualDistrict}</p>
                        ) : null}
                        {unit.status === 'overlap' ? (
                          <p className="text-[9px] text-amber-700">Also listed in Nirmal AC block</p>
                        ) : null}
                      </td>
                      <td className="px-2.5 py-2 text-[10.5px] text-ink-600">
                        {mandal ? mandal.name : <span className="text-ink-300">Not in Nirmal master</span>}
                      </td>
                      <td className="px-2.5 py-2">
                        <StatusPill status={unit.status} />
                      </td>
                      <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
                        {mandal ? formatNumber(mandal.population) : '—'}
                      </td>
                      <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
                        {mandal ? formatPct(mandal.scPct) : '—'}
                      </td>
                      <td className="px-2.5 py-2 text-right text-[10.5px] tabular-nums text-ink-600">
                        {mandal ? formatPct(mandal.stPct) : '—'}
                      </td>
                      <ShareCells unit={unit} year="election2023" />
                      <ShareCells unit={unit} year="election2024" />
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <InfoNote tone="blue">
          <strong className="font-semibold">Cross-district units.</strong> Inderavelly, Jannaram, Sirikonda and Utnur are part of
          the Khanapur (ST) Form 20 block but sit outside Nirmal district. Their shares are kept for the crosswalk and excluded
          from population/AC totals.
        </InfoNote>
        <InfoNote tone="amber">
          <strong className="font-semibold">Narsapur_G overlap.</strong> The unit appears in both the Mudhole and Nirmal blocks.
          Both rows are retained and flagged; no synthetic split population is created.
        </InfoNote>
      </div>
    </div>
  )
}
