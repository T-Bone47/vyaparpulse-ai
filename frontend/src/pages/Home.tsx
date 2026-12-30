import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ScanLine,
  ArrowRight,
  ArrowDownLeft,
  Clock3,
  ChevronDown,
  Plus,
  ArrowUpRight,
  ReceiptText,
  Mic,
  ScanText,
  ChartNoAxesCombined,
  ChevronRight,
  Bell,
  Store,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatRupees } from '../utils/format';
import { TransactionRow } from '../components/ui/TransactionRow';
import { BottomSheet } from '../components/ui/BottomSheet';
import { Button } from '../components/ui/Button';
import { sampleLedger, updateLedger } from '../services/localRepository';

export function Home() {
  const { pilot, today, transactions, topRecommendation, mode, switchMode, remote, localOnlyCount } =
    useApp();
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const pending = transactions.filter((t) => t.status === 'pending');
  const demo = mode === 'demo';
  async function toggle() {
    try {
      if (!demo) await updateLedger('demo', sampleLedger);
      switchMode();
    } catch {
      setError('Unable to open the sample shop. Check device storage.');
    }
  }
  return (
    <div className="px-4 pb-7">
      <header className="flex items-center justify-between py-3">
        <h1 className="v-logo">
          vigil<span>.</span>
        </h1>
        <button
          className="v-shop vp-press"
          aria-haspopup="dialog"
          aria-expanded={show}
          onClick={() => setShow(true)}
        >
          <Store size={17} />
          {demo ? 'Sample shop' : 'My shop'}
          <ChevronDown size={15} />
        </button>
      </header>
      <section className="v-protection" aria-label="Payment checks">
        <Link to="/protect" aria-label="Check before paying" className="v-guard">
          <h2>Check before paying</h2>
          <p>Spot fake requests and suspicious calls.</p>
          <span>
            Start check <ArrowRight size={18} />
          </span>
        </Link>
        <Link className="v-received" to="/verify">
          <ScanLine size={23} />
          <span>Verify money received</span>
          <ChevronRight size={18} />
        </Link>
      </section>
      <section aria-label="Sales today" className="v-sales">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="v-eyebrow">Today's sales</h2>
            <p className="v-total">{formatRupees(today.sales)}</p>
          </div>
          <Button icon={<Plus size={18} />} onClick={() => navigate('/sell')}>
            New sale
          </Button>
        </div>
        <div className="v-split">
          <div>
            <span>
              <ArrowDownLeft size={16} className="text-vp-paid" />
              Collected
            </span>
            <strong>{formatRupees(today.received)}</strong>
          </div>
          <Link to="/ledger?filter=pending">
            <span>
              <Clock3 size={15} className="text-vp-pending" />
              Pending
              <ChevronRight size={14} />
            </span>
            <strong>{formatRupees(today.pending)}</strong>
          </Link>
        </div>
      </section>
      <section className="mt-4">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight">Recent bills</h2>
          <Link className="v-link" to="/ledger">
            All bills
          </Link>
        </div>
        {transactions.length ? (
          <ul className="divide-y divide-vp-line overflow-hidden rounded-vp border border-vp-line bg-vp-surface">
            {[...pending, ...transactions.filter((t) => t.status !== 'pending')].slice(0, 3).map((t) => (
              <TransactionRow
                key={t.id}
                txn={t}
                showDay={t.dayLabel !== 'Today'}
                onOpen={() =>
                  navigate(t.status === 'pending' ? '/verify?bill=' + t.id : '/payments/' + t.id)
                }
              />
            ))}
          </ul>
        ) : (
          <div className="v-empty">
            <ReceiptText size={24} className="shrink-0 text-vp-brand" />
            <div>
              <h3 className="font-semibold">No bills yet</h3>
              <p className="mt-1 text-sm leading-5 text-vp-ink-2">
                Record your first sale or explore a sample bill.
              </p>
              <button className="v-link flex items-center gap-1" onClick={toggle}>
                Try the demo <ArrowUpRight size={15} />
              </button>
            </div>
          </div>
        )}
      </section>
      {topRecommendation && (
        <Link
          className="v-panel mt-5 flex items-center gap-3"
          to={'/recommendation/' + topRecommendation.productId}
        >
          <Bell size={19} />
          <span className="flex-1 text-sm">
            <b>{topRecommendation.productName}</b> · Reorder {topRecommendation.recommendedQuantity}{' '}
            {topRecommendation.unit}
          </span>
          <ChevronRight size={17} />
        </Link>
      )}
      <section className="mt-4">
        <h2 className="text-lg font-bold tracking-tight">Shop tools</h2>
        <div className="mt-1 divide-y divide-vp-line">
          {[
            { to: '/ask', Icon: Mic, name: 'Ask Saksham' },
            { to: '/scan', Icon: ScanText, name: 'Scan supplier invoice' },
            { to: '/memory', Icon: ChartNoAxesCombined, name: 'Stock & reorder advice' },
          ].map(({ to, name, Icon }) => (
            <Link className="flex min-h-[54px] items-center gap-3 font-medium" to={to} key={to}>
              <Icon size={19} />
              <span className="flex-1">{name}</span>
              <ChevronRight size={16} />
            </Link>
          ))}
        </div>
      </section>
      {error && <p role="alert">{error}</p>}
      <BottomSheet open={show} title={demo ? 'Sample shop' : 'My shop'} onClose={() => setShow(false)}>
        <div className="space-y-4">
          <p>
            {demo
              ? 'Demo bills and alerts stay separate from your shop.'
              : remote
                ? 'Ledger sync enabled · ' + localOnlyCount + ' changes waiting'
                : 'Bills and invoices are stored on this device.'}
          </p>
          <Button block variant="secondary" onClick={() => navigate('/customers')}>
            Customers
          </Button>
          <Button block variant="secondary" onClick={() => navigate('/payments')}>
            Payment history
          </Button>
          {!demo && (
            <Button block variant="secondary" onClick={() => navigate('/pilot')}>
              Shop pilot{pilot?.on ? ' · On' : ''}
            </Button>
          )}
          <Button block onClick={toggle}>
            {demo ? (import.meta.env.MODE === 'showcase' ? 'Exit demo' : 'Return to my shop') : 'Open demo shop'}
          </Button>
          {error && <p role="alert">{error}</p>}
        </div>
      </BottomSheet>
    </div>
  );
}
