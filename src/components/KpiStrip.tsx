import { BarChart3, Building2, Landmark, UserRoundCheck, Users, Vote } from 'lucide-react'
import type { Aggregate } from '../lib/aggregate'
import { formatNumber, formatPct } from '../lib/format'
import { MetricCard } from './ui'

export interface KpiScope {
  label: string
  kind: 'district' | 'ac' | 'selection' | 'villageSelection'
  detail: string
}

export function KpiStrip({ scope, aggregate }: { scope: KpiScope; aggregate: Aggregate }) {
  const electorUnavailable = aggregate.electors === null
  const unavailableLevel = aggregate.villageCount > 0 ? 'village' : 'mandal'
  return (
    <section aria-label="Key baseline indicators" className="mx-auto w-full max-w-[1800px] px-4 pt-4 sm:px-6">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-gold-500" />
          <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-400">
            Baseline at a glance
          </h2>
          <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-500">
            {scope.label}
          </span>
        </div>
        <p className="text-[10.5px] text-ink-400">{scope.detail}</p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        <MetricCard
          label="Total Population"
          value={formatNumber(aggregate.population)}
          sub={
            <>
              2011 Census baseline ·{' '}
              {aggregate.villageCount > 0
                ? `${formatNumber(aggregate.villageCount)} villages`
                : `${formatNumber(aggregate.mandalCount)} mandals`}
            </>
          }
          icon={<Users className="h-4 w-4" />}
          accent="slate"
        />
        <MetricCard
          label="SC Population"
          value={formatNumber(aggregate.sc)}
          sub={
            <>
              <span className="font-semibold text-ink-500">{formatPct(aggregate.scPct)}</span> of total population
            </>
          }
          icon={<UserRoundCheck className="h-4 w-4" />}
          accent="blue"
        />
        <MetricCard
          label="ST Population"
          value={formatNumber(aggregate.st)}
          sub={
            <>
              <span className="font-semibold text-ink-500">{formatPct(aggregate.stPct)}</span> of total population
            </>
          }
          icon={<Landmark className="h-4 w-4" />}
          accent="teal"
        />
        <MetricCard
          label="Form 20 Total Electors"
          value={electorUnavailable ? '—' : formatNumber(aggregate.electors)}
          sub={
            electorUnavailable
              ? `Not published at ${unavailableLevel} level`
              : '2023 Assembly · official ECI total'
          }
          icon={<Vote className="h-4 w-4" />}
          accent="violet"
          unavailable={electorUnavailable}
        />
        <MetricCard
          label="Votes Polled"
          value={aggregate.votesPolled === null ? '—' : formatNumber(aggregate.votesPolled)}
          sub={
            aggregate.votesPolled === null ? (
              `Not published at ${unavailableLevel} level`
            ) : (
              <>
                <span className="font-semibold text-ink-500">{formatPct(aggregate.turnoutPct)}</span> turnout · 2023
              </>
            )
          }
          icon={<BarChart3 className="h-4 w-4" />}
          accent="gold"
          unavailable={aggregate.votesPolled === null}
        />
        <MetricCard
          label="Urban Share"
          value={formatPct(aggregate.urbanPct, 1)}
          sub={<>{formatNumber(aggregate.urban)} urban · {formatPct(aggregate.ruralPct, 1)} rural</>}
          icon={<Building2 className="h-4 w-4" />}
          accent="amber"
        />
      </div>
    </section>
  )
}
