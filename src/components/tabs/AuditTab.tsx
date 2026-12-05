import { AlertTriangle, CheckCircle2, Database, Download, FileJson, ShieldCheck, XCircle } from 'lucide-react'
import type { AuditCheck } from '../../types'
import type { CsvColumn } from '../../lib/csv'
import { downloadCsv } from '../../lib/csv'
import { report } from '../../lib/data'
import { formatDateTime, formatNumber, todayStamp } from '../../lib/format'
import { Badge, InfoNote, SectionLabel, StatusPill } from '../ui'

function text(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? '' : 's'}`
  if (typeof value === 'object') return 'Object'
  return String(value)
}

function valueText(value: string | number): string {
  if (typeof value === 'number') return formatNumber(value)
  return value
}

export function AuditTab() {
  const checks = report.checks
  const pass = checks.filter((check) => check.status === 'pass').length
  const warn = checks.filter((check) => check.status === 'warn').length
  const fail = checks.filter((check) => check.status === 'fail').length
  const counts = report.counts

  const columns: Array<CsvColumn<AuditCheck>> = [
    { key: 'id', label: 'Check ID', value: (check) => check.id },
    { key: 'label', label: 'Check', value: (check) => check.label },
    { key: 'expected', label: 'Expected', value: (check) => check.expected },
    { key: 'actual', label: 'Actual', value: (check) => check.actual },
    { key: 'difference', label: 'Difference', value: (check) => check.difference ?? '' },
    { key: 'status', label: 'Status', value: (check) => check.status },
    { key: 'note', label: 'Note', value: (check) => check.note },
  ]

  return (
    <div className="space-y-5 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-[16px] font-extrabold tracking-tight text-ink-900">Reconciliation &amp; audit log</h3>
          <p className="mt-0.5 max-w-3xl text-[11px] leading-4 text-ink-400">
            Machine-generated audit trail for the 2011 Census baseline, Form 20 crosswalk, GIS geometry and voter-roll extract.
            Warnings are retained deliberately: they mark genuine source gaps rather than hiding them.
          </p>
          <p className="mt-1 text-[10px] text-ink-400">
            Report generated <span className="font-medium text-ink-600">{formatDateTime(report.generatedAt)}</span> ·{' '}
            {report.baseline}
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadCsv(`nirmal-audit-checks-${todayStamp()}.csv`, checks, columns)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-[10.5px] font-semibold text-ink-600 transition-colors hover:bg-ink-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export audit checks
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-emerald-700">Passed</p>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-emerald-900">{pass}</p>
          <p className="text-[9.5px] text-emerald-700/70">of {checks.length} checks</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-amber-700">Warnings</p>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-amber-900">{warn}</p>
          <p className="text-[9.5px] text-amber-700/70">documented gaps</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-rose-700">Failed</p>
            <XCircle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-rose-900">{fail}</p>
          <p className="text-[9.5px] text-rose-700/70">must be zero</p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-sky-700">Audit flags</p>
            <ShieldCheck className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-sky-900">{report.flags.length}</p>
          <p className="text-[9.5px] text-sky-700/70">methodology notes</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {(
          [
            ['Census mandal rows', counts.censusMandalRows],
            ['Nirmal village rows', counts.villageRowsNirmal],
            ['Form 20 rows', counts.form20Rows],
            ['Polling-station rows', counts.pollingStationRows],
            ['Matched GIS mandals', counts.matchedMandalFeatures],
            ['Unmatched GIS mandals', counts.unmatchedGisMandals],
          ] as Array<[string, unknown]>
        ).map(([label, value]) => (
          <div key={String(label)} className="rounded-lg border border-ink-100 bg-ink-50/60 px-2.5 py-2">
            <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400">{label}</p>
            <p className="mt-0.5 text-[14px] font-semibold tabular-nums text-ink-800">{text(value)}</p>
          </div>
        ))}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <SectionLabel>Integrity checks</SectionLabel>
          <Badge tone="outline">{checks.length} checks</Badge>
        </div>
        <div className="overflow-hidden rounded-xl border border-ink-200/70">
          <div className="max-h-[420px] overflow-auto [scrollbar-width:thin]">
            <table className="w-full min-w-[860px] border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-ink-50/95 backdrop-blur">
                <tr className="border-b border-ink-200">
                  {['Check', 'Expected', 'Actual', 'Difference', 'Status'].map((heading) => (
                    <th
                      key={heading}
                      className="px-2.5 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400 last:w-24"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {checks.map((check) => (
                  <tr key={check.id} className="border-b border-ink-100 align-top last:border-0 hover:bg-gold-500/[0.04]">
                    <td className="px-2.5 py-2">
                      <p className="text-[10.5px] font-semibold text-ink-800">{check.label}</p>
                      <p className="mt-0.5 max-w-[420px] text-[9.5px] leading-4 text-ink-400">{check.note}</p>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 text-[10px] tabular-nums text-ink-600">
                      {valueText(check.expected)}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 text-[10px] tabular-nums text-ink-600">
                      {valueText(check.actual)}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2 text-[10px] tabular-nums text-ink-600">
                      {check.difference === null ? '—' : check.difference > 0 ? `+${formatNumber(check.difference)}` : formatNumber(check.difference)}
                    </td>
                    <td className="px-2.5 py-2">
                      <StatusPill status={check.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div>
        <SectionLabel>Audit flags</SectionLabel>
        <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
          {report.flags.map((flag) => (
            <div
              key={`${flag.field}-${flag.message}`}
              className="rounded-xl border border-ink-100 bg-white px-3 py-2.5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-ink-500">{flag.field}</p>
                <StatusPill status={flag.severity} />
              </div>
              <p className="mt-1 text-[10.5px] leading-4 text-ink-500">{flag.message}</p>
            </div>
          ))}
        </div>
      </div>

      <div>
        <SectionLabel>Field availability</SectionLabel>
        <div className="mt-1.5 overflow-hidden rounded-xl border border-ink-200/70">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead className="bg-ink-50/95">
                <tr className="border-b border-ink-200">
                  {['Field', 'Scope', 'Status', 'Source'].map((heading) => (
                    <th key={heading} className="px-2.5 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-ink-400">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.fieldAvailability.map((field, index) => (
                  <tr key={`${field.field}-${field.scope}-${index}`} className="border-b border-ink-100 last:border-0">
                    <td className="px-2.5 py-2 text-[10.5px] font-medium text-ink-700">{field.field}</td>
                    <td className="px-2.5 py-2 text-[10px] text-ink-500">{field.scope}</td>
                    <td className="px-2.5 py-2">
                      <StatusPill status={field.status} />
                    </td>
                    <td className="px-2.5 py-2 text-[10px] text-ink-500">{field.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div>
          <SectionLabel>Source inventory</SectionLabel>
          <div className="mt-1.5 space-y-1.5">
            {report.sourceInventory.map((source, index) => (
              <div key={`${text(source.name)}-${index}`} className="rounded-lg border border-ink-100 px-2.5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-semibold text-ink-700">
                    {String(source.type).toLowerCase() === 'excel' ? (
                      <FileJson className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <Database className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                    )}
                    <span className="truncate">{text(source.name)}</span>
                  </p>
                  <Badge tone={source.exists === false ? 'red' : 'outline'}>{source.exists === false ? 'Missing' : text(source.type)}</Badge>
                </div>
                <p className="mt-0.5 text-[9.5px] leading-4 text-ink-400">{text(source.usedFor)}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[9px] text-ink-400">
                  {typeof source.bytes === 'number' ? <span>{formatNumber(source.bytes)} bytes</span> : null}
                  {typeof source.sha256 === 'string' ? (
                    <span className="font-mono">sha256:{source.sha256.slice(0, 12)}…</span>
                  ) : null}
                  {typeof source.crs === 'string' ? <span>{source.crs}</span> : null}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div>
            <SectionLabel>Methodology</SectionLabel>
            <div className="mt-1.5 space-y-1 rounded-xl border border-ink-100 bg-ink-50/60 px-3 py-2.5">
              {Object.entries(report.methodology).map(([key, value]) => (
                <div key={key} className="flex items-start justify-between gap-3 text-[10px]">
                  <span className="capitalize text-ink-400">{key.replace(/([A-Z])/g, ' $1')}</span>
                  <span className="text-right font-medium text-ink-600">{text(value)}</span>
                </div>
              ))}
            </div>
          </div>
          <InfoNote tone="blue">
            <strong className="font-semibold">Reproducibility.</strong> Run{' '}
            <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-[10px]">pnpm data</code> to rebuild every JSON and
            GeoJSON artifact from the supplied workbooks and shapefiles. Source files are opened read-only.
          </InfoNote>
          <InfoNote tone="amber">
            <strong className="font-semibold">No imputation.</strong> Missing gender, booth-vote and natural-boundary fields are
            left missing and flagged. Supplementary official ECI / CEO figures are explicitly labelled in the interface and
            report.
          </InfoNote>
        </div>
      </div>
    </div>
  )
}
