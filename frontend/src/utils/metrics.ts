import { formatCompactRupees, formatRupees } from './format';
import type { MLForecast } from '../services/mlAdapter';
import type {
  BusinessHealth,
  Customer,
  CustomerAccount,
  ForecastSummary,
  HealthFactor,
  Insight,
  ProfileFactor,
  TodayTotals,
  Transaction,
  TrendPoint,
  WeekMetrics,
} from '../types';

/**
 * The single derivation layer. Every aggregate the app shows comes from
 * here, computed from the live ledger — so Home, Ledger, Customers,
 * Insights, Forecast and the Financial Profile can never disagree.
 */

const roundMoney = (n: number) => Math.round(n * 100) / 100;

export function computeToday(transactions: Transaction[]): TodayTotals {
  const todays = transactions.filter((t) => t.dayLabel === 'Today');
  const sales = todays.reduce((s, t) => s + t.amount, 0);
  const received = todays.reduce((s, t) => s + t.receivedAmount, 0);
  const yesterday = transactions
    .filter((t) => t.dayLabel === 'Yesterday')
    .reduce((sum, t) => sum + t.amount, 0);
  return {
    sales,
    received,
    pending: sales - received,
    saleCount: todays.length,
    collectionRate: sales ? Math.round((received / sales) * 100) : 0,
    changeVsYesterday: yesterday ? Math.round(((sales - yesterday) / yesterday) * 100) : 0,
  };
}

/** Outstanding money across the whole ledger, not just today. */
export function computeOutstanding(transactions: Transaction[]) {
  const open = transactions.filter((t) => t.amount > t.receivedAmount);
  const amount = open.reduce((s, t) => s + (t.amount - t.receivedAmount), 0);
  const customerIds = new Set(open.map((t) => t.customerId).filter((id) => id !== 'unassigned'));
  return { amount, customerCount: customerIds.size, transactions: open };
}

export function daysAgo(t: Transaction) {
  const d = new Date(t.createdAt!),
    now = new Date();
  return (
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) /
    86400000
  );
}
export function computeSeries(transactions: Transaction[]): Record<'7D' | '30D' | '90D', TrendPoint[]> {
  const totals = Array(90).fill(0);
  for (const bill of transactions) {
    const age = daysAgo(bill);
    if (age >= 0 && age < 90) totals[age] += bill.amount;
  }
  const group = (count: number, size: number) =>
    Array.from({ length: count }, (_, i) => {
      const end = (count - i) * size;
      const date = new Date();
      date.setDate(date.getDate() - end + 1);
      return {
        label: date.toLocaleDateString(
          'en-IN',
          size === 1 ? { weekday: 'short' } : { day: 'numeric', month: 'short' },
        ),
        value: totals.slice(end - size, end).reduce((a, b) => a + b, 0),
      };
    });
  return { '7D': group(7, 1), '30D': group(5, 6), '90D': group(6, 15) };
}

export function computeWeek(transactions: Transaction[], _today: TodayTotals): WeekMetrics {
  const days = computeSeries(transactions)['7D'];
  const recent = transactions.filter((t) => daysAgo(t) >= 0 && daysAgo(t) < 7);
  const lastWeekRevenue = transactions
    .filter((t) => daysAgo(t) >= 7 && daysAgo(t) < 14)
    .reduce((s, t) => s + t.amount, 0);
  const revenue = days.reduce((s, d) => s + d.value, 0);
  const outstanding = computeOutstanding(transactions);
  const values = days.map((d) => d.value);
  const mean = revenue / days.length;
  const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
  const variability = mean ? Math.round((sd / mean) * 100) : 0;
  const strongest = days.reduce((best, d) => (d.value > best.value ? d : best), days[0]);
  const growthPercent = lastWeekRevenue ? ((revenue - lastWeekRevenue) / lastWeekRevenue) * 100 : 0;

  const dayNames: Record<string, string> = {
    Mon: 'Monday',
    Tue: 'Tuesday',
    Wed: 'Wednesday',
    Thu: 'Thursday',
    Fri: 'Friday',
    Sat: 'Saturday',
    Sun: 'Sunday',
  };
  const strongestDay = dayNames[strongest.label] ?? strongest.label;

  return {
    revenue,
    lastWeekRevenue: lastWeekRevenue,
    growthPercent: Math.round(growthPercent),
    collectionRate: revenue
      ? Math.round(((revenue - computeOutstanding(recent).amount) / revenue) * 100)
      : 0,
    outstanding: outstanding.amount,
    outstandingCustomers: outstanding.customerCount,
    transactionCount: recent.length,
    strongestDay,
    strongestDayValue: strongest.value,
    variability,
    daysWithSales: values.filter((v) => v > 0).length,
    reading:
      variability <= 18
        ? 'Your daily sales are staying consistent.'
        : `${strongestDay} is your strongest selling day.`,
  };
}

export function computeHealth(week: WeekMetrics, today: TodayTotals): BusinessHealth {
  const reliability = week.collectionRate;
  const growth = Math.max(0, Math.min(100, 50 + week.growthPercent * 2));
  const consistency = Math.max(0, Math.min(100, 100 - week.variability * 1.5));
  const frequency = Math.min(100, (week.daysWithSales / 7) * 100);
  const pendingDrag = week.revenue ? Math.min(20, (week.outstanding / week.revenue) * 100 * 1.5) : 0;

  // Each factor's real contribution, so the explanation can show points.
  const pts = {
    reliability: reliability * 0.3,
    growth: growth * 0.25,
    consistency: consistency * 0.25,
    frequency: frequency * 0.2,
  };
  const points = (value: number, max: number) => `+${Math.round(value)} of ${max} points`;

  const score = Math.max(
    0,
    Math.min(
      100,
      Math.round(pts.reliability + pts.growth + pts.consistency + pts.frequency - pendingDrag),
    ),
  );

  const band = score >= 80 ? 'Strong' : score >= 65 ? 'Good' : score >= 50 ? 'Building' : 'Early';

  const factors: HealthFactor[] = [
    {
      label: 'Revenue consistency',
      value: week.variability <= 18 ? 'Strong' : week.variability <= 28 ? 'Good' : 'Uneven',
      tone: week.variability <= 18 ? 'strong' : week.variability <= 28 ? 'positive' : 'watch',
      detail: `Your daily sales vary by about ${week.variability}% around ${formatRupees(
        Math.round(week.revenue / 7),
      )} a day.`,
      impact: points(pts.consistency, 25),
    },
    {
      label: 'Payment reliability',
      value: `${week.collectionRate}%`,
      tone: week.collectionRate >= 90 ? 'strong' : week.collectionRate >= 75 ? 'positive' : 'watch',
      detail: `${week.collectionRate}% of everything you sold this week has reached you. Today it is ${today.collectionRate}% so far.`,
      impact: points(pts.reliability, 30),
    },
    {
      label: 'Transaction frequency',
      value: `${week.daysWithSales}/7 days`,
      tone: week.daysWithSales >= 6 ? 'strong' : 'positive',
      detail: `You recorded ${week.transactionCount} sales this week, on ${week.daysWithSales} of 7 days.`,
      impact: points(pts.frequency, 20),
    },
    {
      label: 'Growth trend',
      value: `${week.growthPercent > 0 ? '+' : ''}${week.growthPercent}%`,
      tone: week.growthPercent >= 5 ? 'positive' : week.growthPercent >= 0 ? 'stable' : 'watch',
      detail: `This week is ${formatRupees(week.revenue)} against ${formatRupees(
        week.lastWeekRevenue,
      )} last week.`,
      impact: points(pts.growth, 25),
    },
    {
      label: 'Pending payments',
      value: week.outstanding > 0 ? 'Watch' : 'Clear',
      tone: week.outstanding > 0 ? 'watch' : 'strong',
      detail:
        week.outstanding > 0
          ? `${formatRupees(week.outstanding)} is still to be collected from ${
              week.outstandingCustomers
            } customer${week.outstandingCustomers === 1 ? '' : 's'}.`
          : 'Every recorded sale has been paid for.',
      impact: week.outstanding > 0 ? `−${Math.round(pendingDrag)} points` : 'Nothing holding you back',
    },
  ];

  const delta = 0;

  return {
    score,
    previousScore: score,
    delta,
    band,
    factors,
    summary: `Your current business health score is ${score} out of 100.`,
    why: `You collected ${week.collectionRate}% of sales recorded in the last seven days.`,
    action:
      week.outstanding > 0
        ? `Review ${formatRupees(week.outstanding)} of outstanding bills.`
        : 'Keep recording every sale.',
  };
}

export function computeForecast(
  days: TrendPoint[],
  week: WeekMetrics,
  ml: MLForecast | null,
): ForecastSummary {
  const model = ml && ml.expectedRevenue7d > 0 && ml.low !== null && ml.high !== null ? ml : null;
  const expected = model?.expectedRevenue7d ?? week.revenue;
  const spread = Math.max(0.1, Math.min(1, week.variability / 100));
  const low = model?.low ?? Math.floor(expected * (1 - spread));
  const high = model?.high ?? Math.ceil(expected * (1 + spread));
  const share = (d: TrendPoint) => (week.revenue ? d.value / week.revenue : 1 / 7);
  return {
    expected,
    low,
    high,
    confidence: model?.confidenceLabel ?? 'Low',
    confidenceReason: model
      ? 'The range reflects past model error. Daily estimates use your recent sales mix.'
      : 'This estimate repeats the last week and uses daily variation for the range.',
    basis: model
      ? 'Seven-day revenue estimate from the sales model.'
      : 'Local estimate based on the last seven days.',
    action: 'Compare this estimate with actual sales as the week progresses.',
    series: days.map((_, i) => ({
      label: days[(i + 1) % 7].label,
      expected: Math.round(expected * share(days[(i + 1) % 7])),
      low: Math.round(low * share(days[(i + 1) % 7])),
      high: Math.round(high * share(days[(i + 1) % 7])),
    })),
  };
}
export function buildInsights(
  today: TodayTotals,
  week: WeekMetrics,
  forecast: ForecastSummary,
): Insight[] {
  const list: Insight[] = [
    {
      id: 'i-change',
      kind: 'change',
      headline: `Sales are ${week.growthPercent >= 0 ? 'up' : 'down'} ${Math.abs(
        week.growthPercent,
      )}% this week`,
      metric: `${formatRupees(week.revenue)} this week`,
      why: `Last week you took ${formatRupees(
        week.lastWeekRevenue,
      )}. ${week.strongestDay} alone brought ${formatRupees(week.strongestDayValue)}.`,
      action:
        week.growthPercent >= 0
          ? `Keep stock ready for ${week.strongestDay}, your busiest day.`
          : 'Check which products sold less than usual this week.',
      priority: 70,
    },
    {
      id: 'i-pattern',
      kind: 'pattern',
      headline: `${week.strongestDay} is your strongest selling day`,
      metric: `${formatRupees(week.strongestDayValue)} on ${week.strongestDay}`,
      why: `${week.strongestDay} earns about ${Math.round(
        (week.strongestDayValue / (week.revenue / 7) - 1) * 100,
      )}% more than your average day this week.`,
      action: `Review stock the evening before ${week.strongestDay}.`,
      priority: 40,
    },
    {
      id: 'i-forecast',
      kind: 'forecast',
      headline: 'Expected revenue next 7 days',
      metric: `${formatCompactRupees(forecast.low)} – ${formatCompactRupees(forecast.high)}`,
      why: `${forecast.basis} Confidence is ${forecast.confidence.toLowerCase()}.`,
      action: forecast.action,
      priority: 55,
    },
  ];

  if (week.outstanding > 0) {
    list.push({
      id: 'i-watch',
      kind: 'watch',
      headline: `${formatRupees(week.outstanding)} is still pending`,
      metric: `${week.outstandingCustomers} customer${
        week.outstandingCustomers === 1 ? '' : 's'
      } owe you`,

      why: `${formatRupees(today.pending)} of it is from today's sales. The rest has been waiting longer.`,
      action: `Send a reminder to the ${week.outstandingCustomers} customer${
        week.outstandingCustomers === 1 ? '' : 's'
      } with dues.`,

      priority: 90,
    });
  } else {
    list.push({
      id: 'i-watch',
      kind: 'watch',
      headline: 'Every sale has been paid for',
      metric: '₹0 outstanding',
      why: 'All recorded sales have a matching payment against them.',
      action: 'Nothing to chase today.',
      priority: 60,
    });
  }

  return list.sort((a, b) => b.priority - a.priority);
}

export function computeCustomerAccounts(
  customers: Customer[],
  transactions: Transaction[],
): CustomerAccount[] {
  return customers
    .map((c) => {
      const theirs = transactions.filter((t) => t.customerId === c.id);
      const ledgerAmount = theirs.reduce((s, t) => s + t.amount, 0);
      const pending = theirs.reduce((s, t) => s + (t.amount - t.receivedAmount), 0);
      const totalPurchases = c.priorPurchases + ledgerAmount;
      const latest = theirs[0];
      return {
        ...c,
        totalPurchases,
        pending,
        paid: totalPurchases - pending,
        transactionCount: c.priorTransactions + theirs.length,
        lastPurchase: latest ? `${latest.dayLabel} · ${latest.time}` : 'No recent sale',
      };
    })
    .sort((a, b) => b.pending - a.pending || b.totalPurchases - a.totalPurchases);
}

export function computeProfile(week: WeekMetrics, health: BusinessHealth) {
  const activity = week.daysWithSales + ' active days this week';
  const factors: ProfileFactor[] = [
    { label: 'Business strength', value: health.band, tone: 'positive' },
    {
      label: 'Payment reliability',
      value: `${week.collectionRate}%`,
      tone: week.collectionRate >= 90 ? 'strong' : 'positive',
    },
    {
      label: 'Revenue trend',
      value: `${week.growthPercent > 0 ? '+' : ''}${week.growthPercent}%`,
      tone: week.growthPercent >= 0 ? 'positive' : 'watch',
    },
    {
      label: 'Sales consistency',
      value: week.variability <= 18 ? 'Strong' : 'Variable',
      tone: 'stable',
    },
    { label: 'Business history', value: activity, tone: 'stable' },
  ];

  const reasons = [
    {
      positive: true,
      text: `Recorded sales on ${week.daysWithSales} days this week`,
    },
    {
      positive: week.collectionRate >= 80,
      text: `Payment collection (${week.collectionRate}% of sales received)`,
    },
    {
      positive: week.growthPercent >= 0,
      text:
        week.growthPercent >= 0
          ? `${week.growthPercent ? 'Revenue up ' + week.growthPercent + '% this week' : 'No increase recorded this week'}`
          : `Revenue down ${Math.abs(week.growthPercent)}% this week`,
    },
    {
      positive: week.outstanding === 0,
      text:
        week.outstanding === 0
          ? 'No payments outstanding'
          : `${formatRupees(week.outstanding)} of payments remain outstanding`,
    },
  ];

  return {
    factors,
    reasons,
    workingCapitalLow: roundMoney(week.revenue * 0.18),
    workingCapitalHigh: roundMoney(week.revenue * 0.3),
    why: `The ledger shows ${activity} and a collection rate of ${week.collectionRate}%.`,

    action:
      week.outstanding > 0
        ? `Collect the ${formatRupees(week.outstanding)} pending and keep recording daily to strengthen it.`
        : 'Keep recording every sale to strengthen it further.',
  };
}
