import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ScanLine,
  ShieldCheck,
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
  const { today, transactions, topRecommendation, mode, switchMode, remote, localOnlyCount } = useApp();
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
    <div className="px-5 pb-7">
      <header className="flex items-center justify-between py-5">
        <h1 className="v-logo">
          vigil<span>.</span>
        </h1>
        <button
          className="flex min-h-11 items-center gap-2 text-sm font-semibold"
          onClick={() => setShow(true)}
        >
          <Store size={17} />
          {demo ? 'Sample shop' : 'My shop'}
          <ChevronRight size={15} />
        </button>
      </header>
      <Link
        to="/protect"
        aria-label="Check before paying"
        className="mb-6 flex gap-3 items-center rounded-vp bg-vp-ink text-white px-4 py-4"
      >
        <ShieldCheck size={32} className="shrink-0 text-[#ff8469]" />
        <div className="flex-1">
          <h2 className="font-bold text-lg leading-6">Check before paying</h2>
          <p className="mt-1 text-sm text-[#e6e1d9]">Spot fake requests and suspicious calls</p>
        </div>
        <ChevronRight size={20} className="shrink-0" />
      </Link>
      <section aria-label="Sales today" className="mb-6">
        <p className="v-eyebrow">
          Today's sales · {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
        </p>
        <p className="my-2 break-words text-[2.8rem] font-bold leading-tight tracking-[-0.055em]">
          {formatRupees(today.sales)}
        </p>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-vp-ink-2">
          <span>
            Collected <strong className="text-vp-paid">{formatRupees(today.received)}</strong>
          </span>
          <Link to="/ledger?filter=pending">
            Pending <strong className="text-vp-pending">{formatRupees(today.pending)}</strong>
          </Link>
        </div>
      </section>
      <div className="v-primary-actions grid grid-cols-[1.3fr_1fr] gap-2">
        <Button size="lg" icon={<ScanLine size={21} />} onClick={() => navigate('/verify')}>
          Check payment
        </Button>
        <Button
          size="lg"
          variant="secondary"
          icon={<Plus size={20} />}
          onClick={() => navigate('/sell')}
        >
          New sale
        </Button>
      </div>
      <section className="mt-7">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight">At the counter</h2>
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
          <div className="flex items-start gap-3 border-y border-vp-line py-5">
            <ReceiptText size={23} className="shrink-0 text-vp-ink-2" />
            <div>
              <h3 className="font-semibold">No bills yet</h3>
              <p className="mt-1 text-sm leading-5 text-vp-ink-2">
                Record a sale to start tracking payments, or try a ₹2,500 bill in the sample shop.
              </p>
              <button className="v-link mt-2 flex items-center gap-1" onClick={toggle}>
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
      <section className="mt-7">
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
        <div className="space-y-4 p-4">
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
          <Button block onClick={toggle}>
            {demo ? 'Return to my shop' : 'Open demo shop'}
          </Button>
          {error && <p role="alert">{error}</p>}
        </div>
      </BottomSheet>
    </div>
  );
}
