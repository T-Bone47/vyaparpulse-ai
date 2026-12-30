import { AlertTriangle, Check, ShieldCheck } from 'lucide-react';
import { AppBar } from '../components/shell/AppBar';
import { Surface } from '../components/ui/Surface';
import { SectionHeader } from '../components/ui/SectionHeader';
import { ExplainBlock } from '../components/ui/ExplainBlock';
import { LearningState, Skeleton } from '../components/ui/States';

import { formatRupees } from '../utils/format';
import { useApp } from '../contexts/AppContext';

/**
 * The financial identity the merchant is building — deliberately not framed
 * as a credit score, and never implying a guaranteed loan.
 */
export function FinancialProfile() {
  const { health, week, remote, profile, hasEnoughHistory, dataState } = useApp();

  if (dataState === 'loading') {
    return (
      <div className="pb-8" aria-busy="true">
        <AppBar title="Financial profile" />
        <div className="space-y-5 px-4 pt-4">
          <Skeleton className="h-[268px] rounded-vp" />
          <Skeleton className="h-[148px] rounded-vp" />
          <Skeleton className="h-[196px] rounded-vp" />
        </div>
      </div>);

  }

  if (!hasEnoughHistory) {
    return (
      <div className="pb-8">
        <AppBar title="Financial profile" />
        <div className="px-4 pt-4">
          <LearningState />
        </div>
      </div>);

  }

  return (
    <div className="pb-8">
      <AppBar
        title="Financial profile"
        subtitle={`${week.daysWithSales} active days this week`} />
      

      <div className="space-y-6 px-4 pt-4">
        <Surface>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-vp-caption font-bold uppercase text-vp-ink-3">Business strength</p>
              <p className="mt-1 text-vp-hero font-extrabold text-vp-ink">{health.band}</p>
              <p className="text-vp-body text-vp-ink-2">
                Business Health {health.score}/100 · {week.daysWithSales} active days this week
              </p>
            </div>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-vp-brand-soft text-vp-brand">
              <ShieldCheck size={22} strokeWidth={2.4} aria-hidden="true" />
            </span>
          </div>

          <dl className="mt-4 divide-y divide-vp-line border-t border-vp-line">
            {profile.factors.map((f) =>
            <div key={f.label} className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="min-w-0 text-vp-body text-vp-ink-2">{f.label}</dt>
                <dd
                className={`vp-num shrink-0 whitespace-nowrap text-vp-body font-bold ${
                f.tone === 'watch' ? 'text-vp-pending' : 'text-vp-ink'}`
                }>
                
                  {f.value}
                </dd>
              </div>
            )}
          </dl>

          <p className="mt-3 text-vp-small text-vp-ink-3">
            Built only from the business activity recorded in this app. It is not a credit score,
            and vigil. does not apply for credit.
          </p>
        </Surface>

        <section aria-label="Working capital readiness">
          <SectionHeader title="Working capital readiness" />
          <Surface tone="brand">
            <p className="text-vp-caption font-bold uppercase text-vp-brand">Estimated range</p>
            <p className="vp-num mt-1 whitespace-nowrap text-vp-num font-extrabold text-vp-ink">
              {formatRupees(profile.workingCapitalLow)} –{' '}
              {formatRupees(profile.workingCapitalHigh)}
            </p>
            <p className="mt-1 text-vp-body font-semibold text-vp-ink-2">
              Illustrative range of 18–30% of {formatRupees(week.revenue)} in weekly sales.
            </p>
            <p className="mt-2 rounded-vp-sm bg-vp-surface px-3 py-2 text-vp-body font-semibold text-vp-ink">
              This demo calculation does not assess borrowing capacity or loan eligibility.
            </p>
          </Surface>
        </section>

        <section aria-label="Why this profile">
          <SectionHeader title="Why this profile?" />
          <ul className="space-y-2">
            {profile.reasons.map((r) =>
            <li
              key={r.text}
              className={`flex items-start gap-2.5 rounded-vp border p-3 ${
              r.positive ?
              'border-vp-paid-line bg-vp-paid-soft' :
              'border-vp-pending-line bg-vp-pending-soft'}`
              }>
              
                <span className={r.positive ? 'text-vp-paid' : 'text-vp-pending'}>
                  {r.positive ?
                <Check size={18} strokeWidth={3} aria-hidden="true" /> :

                <AlertTriangle size={18} strokeWidth={2.5} aria-hidden="true" />
                }
                </span>
                <p
                className={`text-vp-body font-semibold ${
                r.positive ? 'text-vp-paid' : 'text-vp-pending'}`
                }>
                
                  {r.text}
                </p>
              </li>
            )}
          </ul>
          <div className="mt-3 rounded-vp border border-vp-line bg-vp-surface p-4 shadow-vp">
            <ExplainBlock why={profile.why} action={profile.action} />
          </div>
        </section>

        <section aria-label="Your data">
          <SectionHeader title="Your data" />
          <Surface>
          <p className="text-vp-body text-vp-ink-2">{remote?'Ledger sync is enabled for bills and collection records.':'Your ledger is saved on this device.'} Payment images and raw notification text are discarded after extraction.</p>
          </Surface>
        </section>
      </div>
    </div>
  )
}