import { ArrowUpRight, Building2, Download, Info, Landmark, Layers3, MapPin, Users, X } from 'lucide-react'
import type { Aggregate } from '../lib/aggregate'
import type { Constituency, Mandal, Village } from '../types'
import { acById, acColors, acShortName, data, mandalById, partyColors } from '../lib/data'
import { formatNumber, formatPct, pctOf } from '../lib/format'
import { Badge, InfoNote, PartyBadge, PartyLegend, ProportionBar, SectionLabel, ShareBar, Stat, StatusPill } from './ui'
import { ProbableConstituency } from './ProbableConstituency'

export type InspectorScope =
  | { kind: 'district' }
  | { kind: 'ac'; ac: Constituency }
  | { kind: 'selection'; mandals: Mandal[] }
  | { kind: 'villageSelection'; villages: Village[] }

interface InspectorProps {
  scope: InspectorScope
  aggregate: Aggregate
  onRemoveMandal: (id: string) => void
  onRemoveVillage: (id: string) => void
  onClearSelection: () => void
  onFocusMandal: (id: string) => void
  onFocusVillage: (id: string) => void
  onFocusAc: (id: string) => void
  onExportSelection: () => void
  onOpenAudit: () => void
}

function CompositionRow({
  label,
  value,
  total,
  color,
}: {
  label: string
  value: number
  total: number
  color: string
}) {
  const share = pctOf(value, total)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="font-semibold text-ink-700">{label}</span>
        <span className="tabular-nums text-ink-500">
          {formatNumber(value)} <span className="text-ink-400">· {formatPct(share, 1)}</span>
        </span>
      </div>
      <ProportionBar value={share} color={color} height="h-1.5" />
    </div>
  )
}

export function Inspector({
  scope,
  aggregate,
  onRemoveMandal,
  onRemoveVillage,
  onClearSelection,
  onFocusMandal,
  onFocusVillage,
  onFocusAc,
  onExportSelection,
  onOpenAudit,
}: InspectorProps) {
  const isDistrict = scope.kind === 'district'
  const isAc = scope.kind === 'ac'
  const isVillageSelection = scope.kind === 'villageSelection'
  const selection = scope.kind === 'selection' ? scope.mandals : []
  const villageSelection = scope.kind === 'villageSelection' ? scope.villages : []
  const singleMandal = selection.length === 1 ? selection[0] : null
  const singleVillage = villageSelection.length === 1 ? villageSelection[0] : null
  const ac = isAc
    ? scope.ac
    : singleMandal
      ? acById.get(singleMandal.acId)
      : singleVillage
        ? acById.get(singleVillage.acId)
        : null

  const title = isDistrict
    ? 'Nirmal District'
    : isAc
      ? scope.ac.name
      : isVillageSelection
        ? singleVillage
          ? singleVillage.name
          : `${villageSelection.length} villages selected`
        : singleMandal
          ? singleMandal.name
          : `${selection.length} mandals selected`
  const eyebrow = isDistrict
    ? 'District overview'
    : isAc
      ? 'Assembly Constituency'
      : isVillageSelection
        ? singleVillage
          ? 'Village profile'
          : 'Multi-village sandbox'
        : singleMandal
          ? 'Mandal profile'
          : 'Multi-mandal sandbox'
  const scopeBadge = isDistrict ? 'District' : isAc ? 'AC' : isVillageSelection ? (singleVillage ? 'Village' : 'Villages') : singleMandal ? 'Mandal' : 'Combined'

  const townMandal: Record<string, string> = {
    'Nirmal (M)': 'nirmal',
    'Bhainsa (M)': 'bhainsa',
    'Thimmapur (CT)': 'khanapur',
  }

  const activeTowns = isDistrict
    ? data.urbanTowns
    : isAc
      ? data.urbanTowns.filter((town) => town.assemblyConstituency === scope.ac.name)
      : isVillageSelection
        ? []
        : data.urbanTowns.filter((town) => selection.some((mandal) => mandal.id === townMandal[town.town]))

  const villageMandals = Array.from(
    new Map(
      villageSelection
        .map((village) => [village.mandalId, mandalById.get(village.mandalId)] as const)
        .filter((entry): entry is readonly [string, Mandal] => Boolean(entry[1])),
    ).values(),
  )
  const form20Mandals = isVillageSelection ? villageMandals : selection
  const form20Units = singleMandal ? singleMandal.form20 : []
  const officialResult = ac?.election2023 ?? null
  const selectionForm20 = form20Mandals.flatMap((mandal) =>
    mandal.form20.map((unit) => ({ mandal, unit })),
  )
  const scopeAcIds = Array.from(
    new Set(isVillageSelection ? villageSelection.map((village) => village.acId) : selection.map((mandal) => mandal.acId)),
  )
  const splitAcMandals = Array.from(
    new Set(
      villageSelection
        .filter((village) => mandalById.get(village.mandalId)?.acId !== village.acId)
        .map((village) => village.mandalName),
    ),
  )

  return (
    <aside className="order-3 flex min-h-0 flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-white shadow-card">
      <div className="flex items-start justify-between gap-2 border-b border-ink-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <Info className="h-3.5 w-3.5 text-ink-400" />
          <h2 className="text-[12px] font-bold uppercase tracking-[0.12em] text-ink-700">Inspector</h2>
        </div>
        <Badge tone={isDistrict ? 'slate' : isAc ? 'blue' : 'gold'}>{scopeBadge}</Badge>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
        <div className="border-b border-ink-100 px-4 py-3">
          <SectionLabel>{eyebrow}</SectionLabel>
          <div className="mt-1 flex items-start justify-between gap-2">
            <h3 className="font-display text-[20px] font-extrabold leading-6 tracking-tight text-ink-900">{title}</h3>
            {isAc ? (
              <button
                type="button"
                onClick={() => onFocusAc(scope.ac.id)}
                className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-ink-200 px-1.5 py-1 text-[10px] font-semibold text-ink-500 hover:bg-ink-50"
              >
                <ArrowUpRight className="h-3 w-3" />
                Locate
              </button>
            ) : singleMandal ? (
              <button
                type="button"
                onClick={() => onFocusMandal(singleMandal.id)}
                className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-ink-200 px-1.5 py-1 text-[10px] font-semibold text-ink-500 hover:bg-ink-50"
              >
                <ArrowUpRight className="h-3 w-3" />
                Locate
              </button>
            ) : singleVillage ? (
              <button
                type="button"
                onClick={() => onFocusVillage(singleVillage.id)}
                className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-ink-200 px-1.5 py-1 text-[10px] font-semibold text-ink-500 hover:bg-ink-50"
              >
                <ArrowUpRight className="h-3 w-3" />
                Locate
              </button>
            ) : !isDistrict ? (
              <button
                type="button"
                onClick={onClearSelection}
                className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-ink-200 px-1.5 py-1 text-[10px] font-semibold text-ink-500 hover:bg-ink-50"
              >
                <X className="h-3 w-3" />
                Clear
              </button>
            ) : null}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-ink-400">
            {isDistrict ? (
              <>
                <span>Telangana, India</span>
                <span className="text-ink-300">·</span>
                <span>Adilabad Parliamentary Constituency</span>
              </>
            ) : isAc ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[scope.ac.id] }} />
                  {acShortName(scope.ac.id)} AC
                </span>
                <span className="text-ink-300">·</span>
                <span>Adilabad PC</span>
                <span className="text-ink-300">·</span>
                <span>{scope.ac.mandalCount} mandals</span>
              </>
            ) : isVillageSelection ? (
              <>
                <span>{singleVillage ? singleVillage.mandalName : `${new Set(villageSelection.map((village) => village.mandalId)).size} mandals`}</span>
                <span className="text-ink-300">·</span>
                <span>
                  {singleVillage
                    ? singleVillage.acName
                    : `${new Set(villageSelection.map((village) => village.acId)).size} ACs`}
                </span>
                <span className="text-ink-300">·</span>
                <span>2011 Census</span>
              </>
            ) : (
              <>
                <span>{singleMandal ? singleMandal.acName : 'Multiple constituencies'}</span>
                <span className="text-ink-300">·</span>
                <span>{singleMandal ? 'Adilabad PC' : `${new Set(selection.map((mandal) => mandal.acId)).size} ACs`}</span>
                <span className="text-ink-300">·</span>
                <span>2011 Census</span>
              </>
            )}
          </p>
          {isVillageSelection ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {villageSelection.map((village) => (
                <span
                  key={village.id}
                  className="inline-flex items-center gap-1 rounded-md border border-gold-500/30 bg-gold-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-ink-700"
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[village.acId] }} />
                  {village.name}
                  <button
                    type="button"
                    aria-label={`Remove ${village.name}`}
                    onClick={() => onRemoveVillage(village.id)}
                    className="rounded p-0.5 text-ink-400 hover:bg-white hover:text-rose-600"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
          ) : !isDistrict && !isAc ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {selection.map((mandal) => (
                <span
                  key={mandal.id}
                  className="inline-flex items-center gap-1 rounded-md border border-gold-500/30 bg-gold-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-ink-700"
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[mandal.acId] }} />
                  {mandal.name}
                  <button
                    type="button"
                    aria-label={`Remove ${mandal.name}`}
                    onClick={() => onRemoveMandal(mandal.id)}
                    className="rounded p-0.5 text-ink-400 hover:bg-white hover:text-rose-600"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-4 px-4 py-3">
          {scope.kind === 'selection' ? (
            <ProbableConstituency units={selection} aggregate={aggregate} unitNoun="mandal" />
          ) : scope.kind === 'villageSelection' ? (
            <ProbableConstituency units={villageSelection} aggregate={aggregate} unitNoun="village" />
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <Stat label="Population" value={formatNumber(aggregate.population)} sub="2011 Census baseline" />
            <Stat label="Urban / rural" value={formatPct(aggregate.urbanPct, 1)} sub={`${formatNumber(aggregate.urban)} urban`} />
            <Stat label="SC population" value={formatNumber(aggregate.sc)} sub={formatPct(aggregate.scPct)} />
            <Stat label="ST population" value={formatNumber(aggregate.st)} sub={formatPct(aggregate.stPct)} />
            <Stat label="SC + ST" value={formatNumber(aggregate.scSt)} sub={formatPct(aggregate.scStPct)} />
            <Stat
              label={isVillageSelection ? 'Villages' : 'Mandals'}
              value={formatNumber(isVillageSelection ? aggregate.villageCount : aggregate.mandalCount)}
              sub={
                isVillageSelection
                  ? `${aggregate.mandalCount} parent mandals`
                  : isDistrict
                    ? '3 Assembly Constituencies'
                    : 'in current scope'
              }
            />
          </div>

          <div className="space-y-2">
            <SectionLabel>Population composition</SectionLabel>
            <CompositionRow label="Scheduled Castes" value={aggregate.sc} total={aggregate.population} color="#2563eb" />
            <CompositionRow label="Scheduled Tribes" value={aggregate.st} total={aggregate.population} color="#0f766e" />
            <CompositionRow label="Urban population" value={aggregate.urban} total={aggregate.population} color="#d97706" />
            {aggregate.muslim !== null ? (
              <CompositionRow label="Muslim population" value={aggregate.muslim} total={aggregate.population} color="#be123c" />
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Stat
              label="SC male / female"
              value={`${formatNumber(aggregate.scMale)} / ${formatNumber(aggregate.scFemale)}`}
              sub="From village rows"
              className="col-span-2 sm:col-span-1"
            />
            <Stat
              label="ST male / female"
              value={`${formatNumber(aggregate.stMale)} / ${formatNumber(aggregate.stFemale)}`}
              sub="From village rows"
              className="col-span-2 sm:col-span-1"
            />
            {aggregate.male !== null && aggregate.female !== null ? (
              <Stat
                label="Total male / female"
                value={`${formatNumber(aggregate.male)} / ${formatNumber(aggregate.female)}`}
                sub="District supplement · Census 2011"
                className="col-span-2"
              />
            ) : null}
          </div>

          <div className="rounded-xl border border-ink-100 bg-ink-50/60 px-3 py-2.5">
            <div className="flex items-center justify-between">
              <SectionLabel>Delimitation context</SectionLabel>
              <Landmark className="h-3.5 w-3.5 text-ink-300" />
            </div>
            {isDistrict ? (
              <div className="mt-1.5 space-y-1.5">
                <div className="flex items-baseline justify-between text-[11px]">
                  <span className="text-ink-500">Average population per AC</span>
                  <span className="font-semibold tabular-nums text-ink-800">{formatNumber(data.district.averageAcPopulation)}</span>
                </div>
                {data.constituencies.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="flex min-w-0 items-center gap-1.5 text-ink-500">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[item.id] }} />
                      <span className="truncate">{item.shortName}</span>
                    </span>
                    <span
                      className={
                        Math.abs(item.deviationFromAveragePct) > 10
                          ? 'font-semibold tabular-nums text-amber-700'
                          : 'tabular-nums text-ink-500'
                      }
                    >
                      {item.deviationFromAveragePct > 0 ? '+' : ''}
                      {formatPct(item.deviationFromAveragePct, 1)}
                    </span>
                  </div>
                ))}
              </div>
            ) : isAc ? (
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[9.5px] uppercase tracking-wide text-ink-400">Deviation from district avg.</p>
                  <p className="text-[13px] font-semibold tabular-nums text-ink-800">
                    {scope.ac.deviationFromAveragePct > 0 ? '+' : ''}
                    {formatPct(scope.ac.deviationFromAveragePct, 1)}
                  </p>
                </div>
                <div>
                  <p className="text-[9.5px] uppercase tracking-wide text-ink-400">Seat equivalent</p>
                  <p className="text-[13px] font-semibold tabular-nums text-ink-800">{scope.ac.seatEquivalent.toFixed(3)}</p>
                </div>
                <div className="col-span-2 text-[10px] leading-4 text-ink-400">
                  {formatPct(scope.ac.populationSharePct, 1)} of district population · {scope.ac.mandalCount} mandals
                </div>
              </div>
            ) : (
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[9.5px] uppercase tracking-wide text-ink-400">District population share</p>
                  <p className="text-[13px] font-semibold tabular-nums text-ink-800">
                    {formatPct(pctOf(aggregate.population, data.district.population), 2)}
                  </p>
                </div>
                <div>
                  <p className="text-[9.5px] uppercase tracking-wide text-ink-400">ACs represented</p>
                  <p className="text-[13px] font-semibold tabular-nums text-ink-800">
                    {new Set(selection.map((mandal) => mandal.acId)).size}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-ink-100 px-3 py-2.5">
            <div className="flex items-center justify-between">
              <SectionLabel>Polling-station roll extract</SectionLabel>
              <Users className="h-3.5 w-3.5 text-ink-300" />
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <div>
                <p className="text-[9.5px] uppercase tracking-wide text-ink-400">Electors in extract</p>
                <p className="text-[13px] font-semibold tabular-nums text-ink-800">
                  {aggregate.boothElectors === null ? '—' : formatNumber(aggregate.boothElectors)}
                </p>
              </div>
              <div>
                <p className="text-[9.5px] uppercase tracking-wide text-ink-400">Polling stations</p>
                <p className="text-[13px] font-semibold tabular-nums text-ink-800">{formatNumber(aggregate.boothCount)}</p>
              </div>
            </div>
            <p className="mt-1.5 text-[10px] leading-4 text-ink-400">
              {aggregate.boothElectors === null
                ? 'No polling-station voter-roll extract was supplied for this scope.'
                : `Coverage: ${aggregate.boothCoveredMandals} of ${aggregate.mandalCount} mandals. This is a 2024 roll extract, not a Form 20 vote count.`}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <SectionLabel>Form 20 election summary</SectionLabel>
              <Badge tone="outline">2023</Badge>
            </div>

            {isDistrict ? (
              <div className="mt-1.5 space-y-1.5">
                {data.constituencies.map((item) => (
                  <div key={item.id} className="rounded-lg border border-ink-100 px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-800">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: acColors[item.id] }} />
                        {item.name}
                      </span>
                      <PartyBadge party={item.election2023.winner.party} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-ink-400">
                      <span>{formatNumber(item.electors2023)} electors · {formatPct(item.turnoutPct2023)} turnout</span>
                      <span className="truncate pl-2 text-ink-500">{item.election2023.winner.candidate}</span>
                    </div>
                  </div>
                ))}
                <InfoNote className="mt-1">
                  Official ECI 2023 AC totals are used because the supplied workbook stores vote shares only.
                </InfoNote>
              </div>
            ) : isAc ? (
              <div className="mt-1.5 space-y-2">
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="rounded-lg bg-ink-50 px-2 py-1.5">
                    <p className="text-[9px] uppercase tracking-wide text-ink-400">Electors</p>
                    <p className="text-[12px] font-semibold tabular-nums text-ink-800">{formatNumber(scope.ac.electors2023)}</p>
                  </div>
                  <div className="rounded-lg bg-ink-50 px-2 py-1.5">
                    <p className="text-[9px] uppercase tracking-wide text-ink-400">Votes polled</p>
                    <p className="text-[12px] font-semibold tabular-nums text-ink-800">{formatNumber(scope.ac.votesPolled2023)}</p>
                  </div>
                  <div className="rounded-lg bg-ink-50 px-2 py-1.5">
                    <p className="text-[9px] uppercase tracking-wide text-ink-400">Turnout</p>
                    <p className="text-[12px] font-semibold tabular-nums text-ink-800">{formatPct(scope.ac.turnoutPct2023)}</p>
                  </div>
                </div>
                <div className="rounded-lg border border-ink-100 px-2.5 py-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[9px] uppercase tracking-wide text-ink-400">Winner</p>
                      <p className="text-[11px] font-semibold text-ink-800">{scope.ac.election2023.winner.candidate}</p>
                    </div>
                    <div className="text-right">
                      <PartyBadge party={scope.ac.election2023.winner.party} />
                      <p className="mt-1 text-[10px] tabular-nums text-ink-500">
                        {formatNumber(scope.ac.election2023.winner.votes)} · {formatPct(scope.ac.election2023.winner.votePct)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-1.5 border-t border-ink-100 pt-1.5">
                    <p className="text-[9px] uppercase tracking-wide text-ink-400">Runner-up</p>
                    <p className="text-[10.5px] text-ink-600">
                      {scope.ac.election2023.runnerUp.candidate} · {scope.ac.election2023.runnerUp.party} ·{' '}
                      {formatNumber(scope.ac.election2023.runnerUp.votes)}
                    </p>
                  </div>
                </div>
                <div className="space-y-1">
                  {(['BRS', 'INC', 'BJP', 'Others'] as const).map((party) => {
                    const votes = scope.ac.election2023.parties[party]
                    const share = pctOf(votes, scope.ac.election2023.votesPolled)
                    return (
                      <div key={party} className="flex items-center gap-2 text-[10px]">
                        <span className="w-1.5 shrink-0"><span className="block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: partyColors[party] }} /></span>
                        <span className="w-9 font-medium text-ink-600">{party}</span>
                        <div className="flex-1">
                          <ProportionBar value={share} color={partyColors[party]} height="h-1" />
                        </div>
                        <span className="w-14 text-right tabular-nums text-ink-500">{formatNumber(votes)}</span>
                      </div>
                    )
                  })}
                </div>
                <div className="rounded-lg border border-sky-100 bg-sky-50/60 px-2.5 py-1.5 text-[10px] leading-4 text-sky-900">
                  2024 final roll: {formatNumber(scope.ac.electors2024.totalElectors)} electors across{' '}
                  {formatNumber(scope.ac.electors2024.pollingStations)} polling stations.
                </div>
              </div>
            ) : singleMandal ? (
              <div className="mt-1.5 space-y-2">
                {form20Units.length === 0 ? (
                  <InfoNote tone="amber">No Form 20 row matches this mandal.</InfoNote>
                ) : (
                  form20Units.map((unit) => (
                    <div key={unit.id} className="rounded-lg border border-ink-100 px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-semibold text-ink-700">{unit.form20Name}</span>
                        <StatusPill status={unit.status} />
                      </div>
                      <p className="mt-0.5 text-[9.5px] leading-4 text-ink-400">{unit.note}</p>
                      <div className="mt-1.5 space-y-1.5">
                        <div>
                          <div className="flex items-center justify-between text-[9px] uppercase tracking-wide text-ink-400">
                            <span>2023 shares</span>
                            <span>2024 shares</span>
                          </div>
                          <ShareBar shares={unit.election2023} />
                        </div>
                        <PartyLegend shares={unit.election2023} />
                        <div>
                          <p className="mb-0.5 text-[9px] uppercase tracking-wide text-ink-400">2024 workbook shares</p>
                          <ShareBar shares={unit.election2024} />
                          <PartyLegend shares={unit.election2024} className="mt-1" />
                        </div>
                      </div>
                    </div>
                  ))
                )}
                {officialResult ? (
                  <div className="rounded-lg border border-ink-100 px-2.5 py-2">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-ink-400">Parent AC official result</p>
                    <p className="mt-0.5 text-[10.5px] text-ink-600">
                      {ac?.name} · {formatNumber(officialResult.electors)} electors · {formatPct(officialResult.turnoutPct)} turnout
                    </p>
                    <p className="mt-0.5 text-[10px] text-ink-400">
                      Winner: {officialResult.winner.candidate} ({officialResult.winner.party})
                    </p>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mt-1.5 space-y-2">
                {isVillageSelection ? (
                  <InfoNote tone="blue">
                    Village selection: Form 20 is published at mandal level only. The rows below are the parent-mandal
                    shares for the selected villages; no village-level votes are invented.
                  </InfoNote>
                ) : null}
                {isVillageSelection && splitAcMandals.length ? (
                  <InfoNote tone="amber">
                    {splitAcMandals.join(', ')} mandal spans more than one Assembly Constituency. Village rows keep
                    their own AC assignment; the Form 20 rows below follow the parent mandal&apos;s published AC block.
                  </InfoNote>
                ) : null}
                <InfoNote tone="amber">
                  Each row below is the Form 20 workbook share for that mandal. Shares are shown separately because
                  absolute mandal-level votes are not published; a combined share would be an invalid weighted average.
                </InfoNote>
                {selectionForm20.length === 0 ? (
                  <InfoNote tone="amber">No Form 20 rows match the selected mandals.</InfoNote>
                ) : (
                  selectionForm20.map(({ mandal, unit }) => (
                    <div key={`${mandal.id}-${unit.id}`} className="rounded-lg border border-ink-100 px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-semibold text-ink-700">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: acColors[mandal.acId] }} />
                          <span className="truncate">{mandal.name}</span>
                        </span>
                        <StatusPill status={unit.status} />
                      </div>
                      <p className="mt-0.5 text-[9.5px] leading-4 text-ink-400">
                        {unit.form20Name} · {unit.acName}
                      </p>
                      <div className="mt-1.5 space-y-1">
                        <div className="flex items-center justify-between text-[9px] uppercase tracking-wide text-ink-400">
                          <span>2023 shares</span>
                          <span className="normal-case tracking-normal text-ink-400">2024 workbook</span>
                        </div>
                        <ShareBar shares={unit.election2023} />
                        <ShareBar shares={unit.election2024} />
                        <PartyLegend shares={unit.election2023} className="text-[10px]" />
                      </div>
                    </div>
                  ))
                )}
                <div className="rounded-lg border border-ink-100 px-2.5 py-2">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-ink-400">Parent AC official totals</p>
                  <div className="mt-1 space-y-1">
                    {scopeAcIds.map((acId) => {
                      const parent = acById.get(acId)
                      if (!parent) return null
                      return (
                        <div key={acId} className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="flex min-w-0 items-center gap-1.5 text-ink-600">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: acColors[acId] }} />
                            <span className="truncate">{parent.name}</span>
                          </span>
                          <span className="shrink-0 tabular-nums text-ink-400">
                            {formatNumber(parent.electors2023)} electors · {formatPct(parent.turnoutPct2023)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {activeTowns.length > 0 ? (
            <div>
              <SectionLabel>Urban towns in scope</SectionLabel>
              <div className="mt-1 space-y-1">
                {activeTowns.map((town) => (
                  <div key={town.town} className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="flex items-center gap-1.5 text-ink-600">
                      <Building2 className="h-3 w-3 text-ink-300" />
                      {town.town}
                    </span>
                    <span className="tabular-nums text-ink-500">{formatNumber(town.population)}</span>
                  </div>
                ))}
                <p className="text-[9.5px] leading-4 text-ink-400">
                  Urban towns are reference records only; their population is already represented in the village totals and is
                  not added again.
                </p>
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border border-dashed border-ink-200 px-3 py-2.5">
            <div className="flex items-center gap-1.5">
              <Layers3 className="h-3.5 w-3.5 text-ink-300" />
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-400">Natural coverage</p>
            </div>
            <p className="mt-1 text-[10px] leading-4 text-ink-400">
              Forest and river vector geometry was not supplied, so spatial overlap is unavailable. Nothing has been estimated
              or drawn.
            </p>
          </div>

          <div className="space-y-2 border-t border-ink-100 pt-3">
            {scope.kind === 'selection' ? (
              <button
                type="button"
                onClick={onExportSelection}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-ink-200 bg-white px-3 py-2 text-[11px] font-semibold text-ink-700 transition-colors hover:bg-ink-50"
              >
                <Download className="h-3.5 w-3.5" />
                {isVillageSelection ? 'Export selected villages' : 'Export selected mandals'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAudit}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-ink-200 bg-white px-3 py-2 text-[11px] font-semibold text-ink-700 transition-colors hover:bg-ink-50"
              >
                <MapPin className="h-3.5 w-3.5" />
                Open reconciliation log
              </button>
            )}
            <p className="text-center text-[9.5px] leading-4 text-ink-400">
              2011 Census baseline for 2026 delimitation analysis. No 2026 projections; modelled and supplemented
              values are labelled.
            </p>
          </div>
        </div>
      </div>
    </aside>
  )
}
