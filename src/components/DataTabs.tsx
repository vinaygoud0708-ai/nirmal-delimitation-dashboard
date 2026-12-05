import { ClipboardList, ShieldCheck, Vote } from 'lucide-react'
import type { DataTabKey } from '../types'
import { data, report } from '../lib/data'
import { cx } from '../lib/format'
import { CrosswalkTab } from './tabs/CrosswalkTab'
import { BoothTab } from './tabs/BoothTab'
import { AuditTab } from './tabs/AuditTab'

interface DataTabsProps {
  activeTab: DataTabKey
  onTabChange: (tab: DataTabKey) => void
  acFilter: string
  onAcFilter: (id: string) => void
}

const tabs: Array<{ key: DataTabKey; label: string; hint: string; icon: typeof ClipboardList }> = [
  {
    key: 'crosswalk',
    label: 'Constituency × mandal',
    hint: `${data.form20.length} Form 20 rows`,
    icon: ClipboardList,
  },
  {
    key: 'booths',
    label: 'Polling-station explorer',
    hint: `${data.booths.length} stations`,
    icon: Vote,
  },
  {
    key: 'audit',
    label: 'Reconciliation & audit',
    hint: `${report.checks.length} checks`,
    icon: ShieldCheck,
  },
]

export function DataTabs({ activeTab, onTabChange, acFilter, onAcFilter }: DataTabsProps) {
  return (
    <section id="data-tabs" className="mx-auto w-full max-w-[1800px] px-4 pb-8 pt-3 sm:px-6">
      <div className="overflow-hidden rounded-2xl border border-ink-200/70 bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 bg-ink-50/50 px-3 py-2">
          <div role="tablist" aria-label="Data tables" className="flex flex-wrap items-center gap-1">
            {tabs.map((tab) => {
              const Icon = tab.icon
              const active = activeTab === tab.key
              return (
                <button
                  key={tab.key}
                  role="tab"
                  aria-selected={active}
                  aria-controls={`panel-${tab.key}`}
                  id={`tab-${tab.key}`}
                  type="button"
                  onClick={() => onTabChange(tab.key)}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors',
                    active ? 'bg-ink-900 text-white shadow-sm' : 'text-ink-500 hover:bg-white hover:text-ink-800',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                  <span
                    className={cx(
                      'rounded px-1.5 py-0.5 text-[9px] font-bold tabular-nums',
                      active ? 'bg-white/15 text-white/80' : 'bg-ink-100 text-ink-400',
                    )}
                  >
                    {tab.hint}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="hidden items-center gap-1.5 text-[10px] text-ink-400 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-gold-500" />
            Filtered tables follow the AC scope above
          </p>
        </div>

        <div
          role="tabpanel"
          id={`panel-${activeTab}`}
          aria-labelledby={`tab-${activeTab}`}
          className="min-h-[300px]"
        >
          {activeTab === 'crosswalk' ? <CrosswalkTab acFilter={acFilter} onAcFilter={onAcFilter} /> : null}
          {activeTab === 'booths' ? <BoothTab acFilter={acFilter} /> : null}
          {activeTab === 'audit' ? <AuditTab /> : null}
        </div>
      </div>
    </section>
  )
}
