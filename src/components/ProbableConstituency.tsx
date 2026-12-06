import { Compass, Info } from 'lucide-react'
import type { Aggregate } from '../lib/aggregate'
import { acColors, data } from '../lib/data'
import { formatNumber, formatPct } from '../lib/format'
import { Badge, SectionLabel } from './ui'

export interface ProbableUnit {
  id: string
  name: string
  acId: string
  population: number
}

interface ProbableConstituencyProps {
  units: ProbableUnit[]
  aggregate: Aggregate
  unitNoun: 'mandal' | 'village'
}

function ShareRing({
  label,
  value,
  pct,
  color,
}: {
  label: string
  value: number | null
  pct: number | null
  color: string
}) {
  const radius = 15
  const circumference = 2 * Math.PI * radius
  const share = Math.max(0, Math.min(100, pct ?? 0))
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="relative h-[52px] w-[52px]">
        <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90">
          <circle cx="20" cy="20" r={radius} fill="none" stroke="#e8edf3" strokeWidth="4.5" />
          <circle
            cx="20"
            cy="20"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={`${(share / 100) * circumference} ${circumference}`}
            className="transition-[stroke-dasharray] duration-500"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold tabular-nums text-ink-800">
          {formatPct(pct, 1)}
        </span>
      </div>
      <span className="text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400">{label}</span>
      <span className="text-[9px] tabular-nums text-ink-400">
        {value === null ? 'n/a' : formatNumber(value)}
      </span>
    </div>
  )
}

export function ProbableConstituency({ units, aggregate, unitNoun }: ProbableConstituencyProps) {
  if (!units.length) return null

  const acIds = Array.from(new Set(units.map((unit) => unit.acId)))
  const largest = [...units].sort((a, b) => b.population - a.population)[0]
  const urbanPct = aggregate.urbanPct ?? 0
  const character =
    urbanPct >= 55 ? 'Urban-majority' : urbanPct >= 25 ? 'Mixed urban–rural' : 'Rural-majority'
  const reserved = acIds.includes('khanapur-st') ? 'ST-reserved AC linkage' : 'General AC linkage'
  const nounPlural = unitNoun === 'mandal' ? 'mandals' : 'villages'

  return (
    <div className="overflow-hidden rounded-xl border border-ink-200/80 shadow-card">
      <div className="bg-ink-900 px-3 py-2.5 text-white">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.18em] text-white/50">
              <Compass className="h-3 w-3" />
              Probable constituency
            </p>
            <p className="mt-0.5 truncate font-display text-[15px] font-extrabold leading-5 tracking-tight">
              {largest.name}
              {units.length > 1 ? ` + ${units.length - 1} ${unitNoun}${units.length === 2 ? '' : 's'}` : ''}
            </p>
            <p className="mt-0.5 text-[9.5px] text-white/60">
              {character} · {units.length} {nounPlural} · {acIds.length} AC{acIds.length === 1 ? '' : 's'}
            </p>
          </div>
          <Badge tone="gold" className="shrink-0">
            Sandbox
          </Badge>
        </div>

        <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-white/15">
          {units.map((unit) => {
            const width = aggregate.population ? (unit.population / aggregate.population) * 100 : 0
            return (
              <div
                key={unit.id}
                title={`${unit.name}: ${formatNumber(unit.population)}`}
                style={{ width: `${width}%`, backgroundColor: acColors[unit.acId] }}
                className="h-full border-r border-ink-900/30 last:border-r-0"
              />
            )
          })}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
          {units.slice(0, 6).map((unit) => (
            <span key={unit.id} className="inline-flex items-center gap-1 text-[8.5px] text-white/60">
              <span className="h-1 w-1 rounded-full" style={{ backgroundColor: acColors[unit.acId] }} />
              {unit.name}
            </span>
          ))}
          {units.length > 6 ? <span className="text-[8.5px] text-white/50">+{units.length - 6} more</span> : null}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1 px-2 py-2.5">
        <ShareRing label="SC" value={aggregate.sc} pct={aggregate.scPct} color="#2563eb" />
        <ShareRing label="ST" value={aggregate.st} pct={aggregate.stPct} color="#0f766e" />
        <ShareRing label="Urban" value={aggregate.urban} pct={aggregate.urbanPct} color="#d97706" />
        <ShareRing label="Muslim" value={aggregate.muslim} pct={aggregate.muslimPct} color="#be123c" />
      </div>

      <div className="border-t border-ink-100 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <SectionLabel>Representative profile</SectionLabel>
          <span className="text-[9px] font-semibold uppercase tracking-wide text-ink-300">{reserved}</span>
        </div>
        <p className="mt-1 text-[10px] leading-4 text-ink-500">
          {formatNumber(aggregate.population)} people ·{' '}
          {formatPct((aggregate.population / data.district.population) * 100, 1)} of Nirmal district.{' '}
          {formatPct(aggregate.urbanPct, 1)} urban, {formatPct(aggregate.scPct, 1)} SC,{' '}
          {formatPct(aggregate.stPct, 1)} ST, {formatPct(aggregate.muslimPct, 1)} Muslim.
        </p>
        <p className="mt-1 flex items-start gap-1 text-[9px] leading-3.5 text-ink-400">
          <Info className="mt-0.5 h-2.5 w-2.5 shrink-0" />
          Probable profile only — 2011 Census baseline, not a 2026 projection or an official constituency.{' '}
          {unitNoun === 'village'
            ? 'Muslim values are modelled at mandal level and unavailable for individual villages; district total is exact.'
            : 'Muslim values are modelled from pre-split Census mandals; district total is exact.'}
        </p>
      </div>
    </div>
  )
}
