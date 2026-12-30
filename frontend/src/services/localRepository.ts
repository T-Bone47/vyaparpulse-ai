import { countPilot, type Counts } from './pilot';
import { billTotal, validBill } from '../utils/money';
import { openDB } from 'idb';
import type { Transaction, SupplierInvoiceType, LineItem, PaymentMethod } from '../types';
import { initialsOf } from '../utils/format';
import { BackendApiClient, LedgerConflict } from './backendClient';
import { transactions as sampleSales } from '../data/mockData';

export { BackendApiClient, LedgerConflict };

export interface Ledger {
  pilot?: { on: boolean; counts: Counts };
  bills: Transaction[];
  invoices: SupplierInvoiceType[];
  used: string[];
}
export const emptyLedger = (): Ledger => ({ bills: [], invoices: [], used: [] });
const db = openDB('vigil-merchant', 1, {
  upgrade(database) {
    database.createObjectStore('ledger');
  },
});
export async function loadLedger(key: string): Promise<Ledger> {
  const saved = await (await db).get('ledger', key);
  if (!saved && key === 'showcase') {
    return updateLedger(key, (current) => current.bills.length ? current : sampleLedger());
  }
  return saved ?? emptyLedger();
}

// Serialised across tabs. Both the evidence token and the bill commit or neither does.
export async function updateLedger(key: string, change: (current: Ledger) => Ledger): Promise<Ledger> {
  const tx = (await db).transaction('ledger', 'readwrite');
  const current: Ledger = (await tx.store.get(key)) ?? emptyLedger();
  const next = change(current);
  await tx.store.put(next, key);
  await tx.done;
  return next;
}

export function dayLabel(iso: string) {
  const d = new Date(iso),
    today = new Date(),
    yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  return d.toDateString() === today.toDateString()
    ? 'Today'
    : d.toDateString() === yesterday.toDateString()
      ? 'Yesterday'
      : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function makeBill(
  id: string,
  name: string,
  items: LineItem[],
  method: PaymentMethod,
  createdAt: string,
): Transaction {
  name = name.trim() || 'Walk-in customer';
  const amount = billTotal(items);
  if (!validBill(items, amount)) throw new Error('Check the items and prices.');
  return {
    id,
    ref: '#' + id.slice(-6).toUpperCase(),
    name,
    initials: initialsOf(name),
    customerId: encodeURIComponent(name.toLowerCase()),
    items,
    method,
    createdAt,
    time: new Date(createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
    dayLabel: dayLabel(createdAt),
    amount,
    status: method === 'cash' ? 'paid' : 'pending',
    receivedAmount: method === 'cash' ? amount : 0,
    paidAt: method === 'cash' ? createdAt : undefined,
  };
}

export function sampleLedger(): Ledger {
  const now = new Date().toISOString();
  const items = [
    { name: 'Rice', qty: 2, unitPrice: 450 },
    { name: 'Oil', qty: 4, unitPrice: 400 },
  ];
  const bills = ['Meera', 'Dev'].map((name, i) =>
    makeBill('sample-005' + (101 + i), name, items, 'upi', now),
  );
  // A week of explicitly labelled sample history for forecast and reorder demos.
  sampleSales.forEach((s, i) => {
    const date = new Date();
    date.setDate(date.getDate() - i - 1);
    bills.push(makeBill(s.id, s.name, s.items, 'cash', date.toISOString()));
  });
  return { ...emptyLedger(), bills };
}

export function applySettlement(
  data: Ledger,
  id: string,
  token: string,
  kind: 'alert' | 'manual' | 'cash',
  paidAt: string,
): Ledger {
  if (kind === 'alert' && data.pilot?.on)
    throw new Error('Observation mode requires a manual bank check.');
  if (data.used.includes(token)) throw new Error('Already used. This credit is linked to another bill.');
  const bill = data.bills.find((b) => b.id === id);
  if (
    !bill ||
    bill.status !== 'pending' ||
    (kind === 'alert' && bill.method !== 'upi') ||
    (kind === 'cash' && bill.method !== 'credit')
  )
    throw new Error('This bill is no longer available. Check the ledger.');
  return {
    ...data,
    ...(data.pilot?.on && kind === 'manual'
      ? { pilot: { on: true, counts: countPilot(data.pilot.counts, 'Other', 'manual') } }
      : {}),
    used: [...data.used, token],
    bills: data.bills.map((b) =>
      b.id !== id
        ? b
        : {
            ...b,
            status: 'paid',
            paymentKind: kind,
            evidenceId: token,
            receivedAmount: b.amount,
            paidAt,
            syncedOffline: true,
          },
    ),
  };
}

export async function syncLedger(client: BackendApiClient, key: string) {
  const { bills } = await loadLedger(key);
  const conflicts = new Map<string, string>();
  const acknowledged = new Map<string, string | undefined>();
  for (const bill of bills.filter((b) => b.syncedOffline)) {
    await client.createTransaction({
      transaction_id: bill.id,
      customer_name: bill.name,
      items: bill.items,
      method: bill.method,
      amount: bill.amount,
      created_at: bill.createdAt!,
    });
    if (bill.evidenceId && bill.paymentKind && bill.paidAt) {
      try {
        await client.settle({
          transaction_id: bill.id,
          amount: bill.amount,
          timestamp: bill.paidAt,
          kind: bill.paymentKind,
          evidence_id: bill.evidenceId,
        });
      } catch (error) {
        if (!(error instanceof LedgerConflict)) throw error;
        // Another ledger may have consumed the same credit offline. Never
        // keep the local bill marked paid if the server rejected its evidence.
        conflicts.set(bill.id, bill.evidenceId);
      }
    }
    acknowledged.set(bill.id, bill.evidenceId);
  }
  const payments = await client.listPayments();
  const rows = [];
  for (;;) {
    const page = await client.listTransactions({ limit: 200, offset: rows.length });
    rows.push(...page);
    if (page.length < 200) break;
  }
  const remote = rows.map((r) => {
    const items = r.items?.length
      ? r.items
      : [{ name: r.item, qty: r.quantity, unitPrice: r.amount / r.quantity }];
    const bill = makeBill(
      r.transaction_id,
      r.customer_name || '',
      items,
      r.method ?? 'upi',
      r.created_at,
    );
    bill.amount = r.amount;
    bill.receivedAmount = r.status === 'PAID' ? r.amount : 0;
    bill.status = r.status === 'PAID' ? 'paid' : 'pending';
    bill.paymentKind =
      r.payment_kind === 'alert' ||
      r.payment_kind === 'manual' ||
      (r.method === 'credit' && r.payment_kind === 'cash')
        ? r.payment_kind
        : undefined;
    bill.paidAt = r.paid_at ?? undefined;
    bill.evidenceId = payments.find((p) => p.payment_id === r.payment_id)?.evidence_id;
    return bill;
  });
  const saved = await updateLedger(key, (latest) => {
    const merged = new Map(
      latest.bills.map((b) => [
        b.id,
        acknowledged.has(b.id) && acknowledged.get(b.id) === b.evidenceId
          ? { ...b, syncedOffline: false }
          : b,
      ]),
    );
    for (const bill of remote) {
      const existing = merged.get(bill.id);
      if (
        !existing?.syncedOffline &&
        ((conflicts.get(bill.id) === existing?.evidenceId && conflicts.has(bill.id)) ||
          !(existing?.status === 'paid' && bill.status !== 'paid'))
      )
        merged.set(bill.id, bill);
    }
    return {
      ...latest,
      bills: [...merged.values()].sort((a, b) => b.createdAt!.localeCompare(a.createdAt!)),
      used: [
        ...new Set([...latest.used, ...payments.flatMap((p) => (p.evidence_id ? [p.evidence_id] : []))]),
      ],
    };
  });
  if (conflicts.size) throw new LedgerConflict();
  return saved;
}
