import type { ReactNode } from 'react'
import type { Form20Shares, PartyKey } from '../types'
import { cx, formatShare } from '../lib/format'
import { partyColors } from '../lib/data'

type Tone = 'slate' | 'gold' | 'green' | 'amber' | 'red' | 'blue' | 'teal' | 'violet' | 'outline'

const toneClasses: Record<Tone, string> = {
  slate: 'bg-ink-100 text-ink-600 ring-ink-200',
  gold: 'bg-gold-500/10 text-[#8a6415] ring-gold-500/30',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  teal: 'bg-teal-50 text-teal-700 ring-teal-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  outline: 'bg-transparent text-ink-500 ring-ink-200',
}

export function Badge({
  tone = 'slate',
  className,
  children,
}: {
  tone?: Tone
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ring-1 ring-inset',
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, { tone: Tone; label: string }> = {
    pass: { tone: 'green', label: 'Pass' },
    warn: { tone: 'amber', label: 'Warning' },
    fail: { tone: 'red', label: 'Fail' },
    current: { tone: 'blue', label: 'Current mandal' },
    cross_district: { tone: 'violet', label: 'Cross-district' },
    overlap: { tone: 'amber', label: 'Overlap' },
    unmatched: { tone: 'red', label: 'Unmatched' },
    available: { tone: 'green', label: 'Available' },
    supplemented: { tone: 'violet', label: 'Supplemented' },
    'supplemented-official': { tone: 'violet', label: 'Official supplement' },
    modelled: { tone: 'gold', label: 'Modelled' },
    partial: { tone: 'amber', label: 'Partial' },
    unavailable: { tone: 'red', label: 'Unavailable' },
    info: { tone: 'blue', label: 'Note' },
    warning: { tone: 'amber', label: 'Warning' },
  }
  const entry = map[status] ?? { tone: 'slate' as Tone, label: status }
  return <Badge tone={entry.tone}>{entry.label}</Badge>
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cx('text-[10px] font-bold uppercase tracking-[0.16em] text-ink-300', className)}>
      {children}
    </p>
  )
}

export function Stat({
  label,
  value,
  sub,
  className,
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('rounded-xl border border-ink-100 bg-ink-50/60 px-3 py-2.5', className)}>
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-300">{label}</p>
      <p className="mt-1 text-[17px] font-semibold leading-6 text-ink-900">{value}</p>
      {sub ? <p className="mt-0.5 text-[11px] leading-4 text-ink-400">{sub}</p> : null}
    </div>
  )
}

export function ProportionBar({
  value,
  color,
  track = 'bg-ink-100',
  height = 'h-2',
}: {
  value: number | null | undefined
  color: string
  track?: string
  height?: string
}) {
  const width = value === null || value === undefined ? 0 : Math.max(0, Math.min(100, value))
  return (
    <div className={cx('w-full overflow-hidden rounded-full', track, height)}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${width}%`, backgroundColor: color }} />
    </div>
  )
}

const partyOrder: PartyKey[] = ['BRS', 'INC', 'BJP', 'Others']

export function ShareBar({ shares, className }: { shares: Form20Shares; className?: string }) {
  return (
    <div className={cx('flex h-2 w-full overflow-hidden rounded-full bg-ink-100', className)}>
      {partyOrder.map((party) => {
        const value = shares[party]
        if (!value) return null
        return (
          <div
            key={party}
            style={{ width: `${value * 100}%`, backgroundColor: partyColors[party] }}
            title={`${party}: ${formatShare(value)}`}
          />
        )
      })}
    </div>
  )
}

export function PartyLegend({ shares, className }: { shares: Form20Shares; className?: string }) {
  return (
    <div className={cx('flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-500', className)}>
      {partyOrder.map((party) => (
        <span key={party} className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: partyColors[party] }} />
          <span className="font-medium">{party}</span>
          <span className="tabular-nums text-ink-400">{formatShare(shares[party])}</span>
        </span>
      ))}
    </div>
  )
}

export function PartyBadge({ party }: { party: string }) {
  const tone: Record<string, Tone> = {
    BRS: 'violet',
    INC: 'blue',
    BJP: 'amber',
    Others: 'slate',
  }
  return <Badge tone={tone[party] ?? 'slate'}>{party}</Badge>
}

export function InfoNote({
  children,
  tone = 'slate',
  className,
}: {
  children: ReactNode
  tone?: 'slate' | 'amber' | 'blue'
  className?: string
}) {
  const tones = {
    slate: 'border-ink-200/70 bg-ink-50/70 text-ink-500',
    amber: 'border-amber-200/80 bg-amber-50/70 text-amber-900',
    blue: 'border-sky-200/80 bg-sky-50/70 text-sky-900',
  }
  return (
    <div className={cx('rounded-xl border px-3 py-2.5 text-[11.5px] leading-5', tones[tone], className)}>
      {children}
    </div>
  )
}

export function Switch({
  checked,
  onChange,
  disabled,
  label,
  note,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  label: string
  note?: string
}) {
  return (
    <div className={cx('flex items-start justify-between gap-3 py-1.5', disabled && 'opacity-55')}>
      <div className="min-w-0">
        <p className="text-[12px] font-medium leading-4 text-ink-700">{label}</p>
        {note ? <p className="mt-0.5 text-[10.5px] leading-4 text-ink-400">{note}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors',
          checked ? 'bg-ink-800' : 'bg-ink-200',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all',
            checked ? 'left-[18px]' : 'left-0.5',
          )}
        />
      </button>
    </div>
  )
}

export function CountBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex min-w-5 items-center justify-center rounded-md bg-ink-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-ink-500">
      {children}
    </span>
  )
}

export function MetricCard({
  label,
  value,
  unit,
  sub,
  icon,
  accent = 'slate',
  unavailable = false,
}: {
  label: string
  value: string
  unit?: string
  sub: ReactNode
  icon: ReactNode
  accent?: 'slate' | 'gold' | 'blue' | 'teal' | 'amber' | 'violet'
  unavailable?: boolean
}) {
  const accents: Record<string, string> = {
    slate: 'bg-ink-100 text-ink-600',
    gold: 'bg-gold-500/10 text-[#8a6415]',
    blue: 'bg-blue-50 text-blue-600',
    teal: 'bg-teal-50 text-teal-600',
    amber: 'bg-amber-50 text-amber-600',
    violet: 'bg-violet-50 text-violet-600',
  }
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-ink-200/70 bg-white p-4 shadow-card transition-shadow hover:shadow-lift">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-ink-400">{label}</p>
        <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', accents[accent])}>{icon}</span>
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span
          className={cx(
            'font-display text-[26px] font-extrabold leading-8 tracking-tight tabular-nums',
            unavailable ? 'text-ink-300' : 'text-ink-900',
          )}
        >
          {value}
        </span>
        {unit ? <span className="text-[12px] font-semibold text-ink-400">{unit}</span> : null}
      </div>
      <div className="mt-1 text-[11px] leading-4 text-ink-400">{sub}</div>
      <div className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-gold-500/0 via-gold-500/40 to-gold-500/0 opacity-0 transition-opacity group-hover:opacity-100" />
    </div>
  )
}
