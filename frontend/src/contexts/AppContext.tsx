import { countPilot, type Outcome } from '../services/pilot';
import React from 'react';
import type {
  LineItem,
  PaymentMethod,
  SupplierInvoiceType,
  Transaction,
  ChangeImpact,
  Customer,
  PaymentEvent,
} from '../types';
import { deriveEconomics } from '../engine/liveEconomics';
import { IntentEngine } from '../engine/intentEngine';
import { LocalReasoner } from '../engine/sakshamReasoner';
import {
  buildInsights,
  computeCustomerAccounts,
  computeForecast,
  computeHealth,
  computeProfile,
  computeSeries,
  computeToday,
  computeWeek,
} from '../utils/metrics';
import { formatRupees } from '../utils/format';
import { LiveMLAdapter, type MLForecast } from '../services/mlAdapter';
import {
  BackendApiClient,
  LedgerConflict,
  applySettlement,
  dayLabel,
  emptyLedger,
  loadLedger,
  makeBill,
  sampleLedger,
  syncLedger,
  updateLedger,
  type Ledger,
} from '../services/localRepository';

export type AppMode = 'live' | 'demo';
export type DataState = 'ready' | 'loading' | 'empty' | 'error';
interface Props {
  children: React.ReactNode;
  mode: AppMode;
  dataState: DataState;
  offline: boolean;
  switchMode: () => void;
}
interface NewSaleInput {
  id: string;
  customerName: string;
  items: LineItem[];
  method: PaymentMethod;
  source: 'voice' | 'manual';
}
const backendUrl: string = import.meta.env.VITE_BACKEND_URL || '';
const client = backendUrl ? new BackendApiClient(backendUrl) : null;
const updates = typeof BroadcastChannel === 'function' ? new BroadcastChannel('vigil-ledger') : null;

function useLedger({ mode, dataState, offline, switchMode }: Props) {
  const demo = mode === 'demo';
  const key = import.meta.env.MODE === 'showcase' ? 'showcase' : demo ? 'demo' : 'live';
  const remote = !demo && !offline ? client : null;
  const [data, setData] = React.useState(emptyLedger);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [nonce, retry] = React.useReducer((n) => n + 1, 0);
  const [backendSyncError, setBackendSyncError] = React.useState<string | null>(null);
  const [ml, setML] = React.useState<MLForecast | null>(null);
  const [impact, setImpact] = React.useState<ChangeImpact | null>(null);
  const [day, setDay] = React.useState(new Date().toDateString());
  React.useEffect(() => {
    const clock = setInterval(() => setDay(new Date().toDateString()), 30000);
    return () => clearInterval(clock);
  }, []);

  React.useEffect(() => {
    let active = true;
    let running = false;
    async function refresh() {
      try {
        const saved = await loadLedger(key);
        if (active) {
          setData(saved);
          setFailed(false);
          setLoading(false);
        }
      } catch {
        if (active) {
          setFailed(true);
          setLoading(false);
        }
      }
    }
    async function sync() {
      if (!remote || running || !active) return;
      running = true;
      try {
        await syncLedger(remote, key);
        if (!active) return;
        await refresh();
        setBackendSyncError(null);
        const forecast = await new LiveMLAdapter(backendUrl).getForecast().catch(() => null);
        if (active) setML(forecast);
      } catch (err) {
        if (err instanceof LedgerConflict) await refresh();
        if (active)
          setBackendSyncError(
            err instanceof LedgerConflict
              ? 'Ledger conflict. Check the bill before handing over goods.'
              : 'Sync unavailable. Changes are saved locally.',
          );
      } finally {
        running = false;
      }
    }
    const receive = (event: MessageEvent) => {
      if (event.data === key) void refresh();
    };
    updates?.addEventListener('message', receive);
    window.addEventListener('online', sync);
    window.addEventListener('focus', refresh);
    void refresh().then(sync);
    const timer = remote ? setInterval(sync, 30000) : undefined;
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('online', sync);
      window.removeEventListener('focus', refresh);
      updates?.removeEventListener('message', receive);
    };
  }, [nonce, remote, key]);
  async function change(mutate: (before: Ledger) => Ledger) {
    const next = await updateLedger(key, mutate);
    setData(next);
    updates?.postMessage(key);
    if (remote) retry();
    return next;
  }
  const transactions = React.useMemo(
    () => data.bills.map((t) => ({ ...t, dayLabel: dayLabel(t.createdAt!) })),
    [data, day],
  );
  const today = computeToday(transactions);
  const week = computeWeek(transactions, today);
  const series = computeSeries(transactions);
  const health = computeHealth(week, today);
  const forecast = computeForecast(series['7D'], week, ml);
  const profile = computeProfile(week, health);
  const insights = buildInsights(today, week, forecast);
  const accounts = new Map<string, Customer>();
  for (const t of transactions)
    accounts.set(t.customerId, {
      id: t.customerId,
      name: t.name,
      initials: t.initials,
      phone: /^\+?\d{10,13}$/.test(t.name) ? t.name : '',
      since: new Date(t.createdAt!).toLocaleDateString('en-IN'),
      priorPurchases: 0,
      priorTransactions: 0,
    });
  const customers = computeCustomerAccounts([...accounts.values()], transactions);
  const payments: PaymentEvent[] = transactions
    .filter((t) => t.status === 'paid' && t.method !== 'cash')
    .sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''))
    .map((t) => ({
      id: t.id,
      amount: t.amount,
      senderName: t.name,
      handle:
        t.paymentKind === 'alert'
          ? 'Credit alert matched'
          : t.paymentKind === 'manual'
            ? 'Checked by merchant'
            : t.paymentKind === 'cash'
              ? 'Cash repayment'
              : 'Recorded payment',
      time: t.paidAt ? new Date(t.paidAt).toLocaleString('en-IN') : t.time,
      state: 'matched',
      matchedRef: t.ref,
      simulated: demo,
    }));
  const supplierInvoices = data.invoices;
  const { sakshamAnalyses, economicMemory } = React.useMemo(
    () => deriveEconomics(transactions, supplierInvoices, demo),
    [transactions, supplierInvoices, demo],
  );
  const urgent = sakshamAnalyses.find((a) => a.recommendation.priority === 'urgent');
  async function addSupplierInvoice(invoice: SupplierInvoiceType) {
    await change((prev) => {
      if (!demo && invoice.source === 'demo') throw new Error('Use the sample shop for demo invoices.');
      if (
        prev.invoices.some(
          (i) =>
            i.id === invoice.id ||
            (invoice.invoiceNumber &&
              i.invoiceNumber === invoice.invoiceNumber &&
              i.supplierName === invoice.supplierName),
        )
      )
        throw new Error('This invoice has already been saved.');
      return { ...prev, invoices: [invoice, ...prev.invoices] };
    });
  }
  async function addSale(input: NewSaleInput): Promise<Transaction> {
    const bill = makeBill(
      input.id,
      input.customerName,
      input.items,
      input.method,
      new Date().toISOString(),
    );
    bill.syncedOffline = !!remote;
    await change((prev) => {
      if (prev.bills.some((b) => b.id === bill.id)) throw new Error('Bill already saved');
      return { ...prev, bills: [bill, ...prev.bills] };
    });
    setImpact(null);
    return bill;
  }
  async function settle(
    id: string,
    token: string,
    kind: 'manual' | 'alert' | 'cash',
    time: number,
    amount: number,
  ) {
    const next = await change((prev) => {
      if (prev.bills.find((b) => b.id === id)?.amount !== amount)
        throw new Error('This bill changed. Review its current total first.');
      const changed = applySettlement(prev, id, token, kind, new Date(time).toISOString());
      const paid = changed.bills.find((b) => b.id === id)!;
      paid.syncedOffline = !!remote;
      return changed;
    });
    setImpact({
      reason: 'Bill closed',
      rows: [
        {
          label: 'Pending today',
          before: formatRupees(today.pending),
          after: formatRupees(
            computeToday(next.bills.map((b) => ({ ...b, dayLabel: dayLabel(b.createdAt!) }))).pending,
          ),
        },
      ],
    });
  }
  return {
    mode,
    switchMode,
    offline,
    localOnlyCount: transactions.filter((t) => t.syncedOffline).length,
    backendSyncError,
    remote: !!remote,
    dataState: failed ? 'error' : loading ? 'loading' : dataState,
    storageError: failed,
    loading,
    transactions,
    payments,
    customers,
    used: data.used,
    pilot: demo ? undefined : data.pilot,
    async configurePilot(on: boolean, clear = false) {
      if (demo) return;
      await change((prev) => ({
        ...prev,
        pilot: { on, counts: clear ? {} : (prev.pilot?.counts ?? {}) },
      }));
    },
    async observe(provider: string, outcome: Outcome, delay: number | null = null) {
      if (demo) return;
      await change((prev) => {
        if (!prev.pilot?.on) throw new Error('Observation stopped');
        return {
          ...prev,
          pilot: { on: true, counts: countPilot(prev.pilot.counts, provider, outcome, delay) },
        };
      });
    },
    today,
    week,
    health,
    series,
    forecast,
    profile,
    insights,
    impact,
    healthJustChanged: !!impact,
    hasEnoughHistory: week.daysWithSales >= 3,
    reviewCount: transactions.filter((t) => t.status === 'pending').length,
    economicMemory,
    sakshamAnalyses,
    supplierInvoices,
    addSupplierInvoice,
    productIntel: sakshamAnalyses.map((a) => a.demand),
    topAlert: urgent?.stockout ?? null,
    topRecommendation: urgent?.recommendation ?? null,
    askSaksham: (text: string) =>
      LocalReasoner.answer(IntentEngine.extract(text), sakshamAnalyses, economicMemory, today.sales),
    addSale,
    settle,
    reload: retry,
    resetDemo: async () => {
      if (demo) await change(sampleLedger);
    },
  };
}
const Context = React.createContext<ReturnType<typeof useLedger> | null>(null);
export function AppProvider(props: Props) {
  const value = useLedger(props);
  return <Context.Provider value={value}>{props.children}</Context.Provider>;
}
export function useApp() {
  const value = React.useContext(Context);
  if (!value) throw new Error('Missing app provider');
  return value;
}
