import { Database, Landmark, MapPinned, ShieldCheck } from 'lucide-react'
import { data } from '../lib/data'
import { Badge } from './ui'

export function Header({ onOpenAudit }: { onOpenAudit: () => void }) {
  const { auditSummary } = data
  return (
    <header className="relative z-30 overflow-hidden bg-ink-950 text-white">
      <div className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(circle_at_15%_-20%,rgba(214,169,59,0.22),transparent_45%),radial-gradient(circle_at_85%_10%,rgba(37,99,235,0.22),transparent_40%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:linear-gradient(rgba(255,255,255,0.7)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.7)_1px,transparent_1px)] [background-size:42px_42px]" />
      <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-gold-500/0 via-gold-500 to-gold-500/0" />

      <div className="relative mx-auto flex max-w-[1800px] flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:py-5">
        <div className="flex items-start gap-3.5">
          <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 shadow-inset">
            <Landmark className="h-5 w-5 text-gold-400" strokeWidth={1.7} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">
              <span>Nirmal District, Telangana</span>
              <span className="h-1 w-1 rounded-full bg-gold-500/70" />
              <span>Adilabad Parliamentary Constituency</span>
            </div>
            <h1 className="mt-1 font-display text-[19px] font-extrabold leading-6 tracking-tight text-white sm:text-[22px] lg:text-[24px]">
              Nirmal District — Delimitation &amp; Electoral Baseline Dashboard
            </h1>
            <p className="mt-1 max-w-3xl text-[11.5px] leading-4 text-white/55">
              19 mandals · 3 Assembly Constituencies · 2011 Census baseline prepared for 2026 delimitation analysis
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10.5px] font-semibold text-white/70">
            <MapPinned className="h-3.5 w-3.5 text-gold-400" />
            2011 Census baseline
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10.5px] font-semibold text-white/70">
            <Database className="h-3.5 w-3.5 text-sky-400" />
            Form 20 · 2023
          </span>
          <button
            type="button"
            onClick={onOpenAudit}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-400/20"
            title="Open the reconciliation and audit log"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {auditSummary.pass} pass · {auditSummary.warn} warnings
          </button>
          <Badge tone="gold" className="hidden ring-gold-500/30 sm:inline-flex">
            2026 analysis
          </Badge>
        </div>
      </div>
    </header>
  )
}
