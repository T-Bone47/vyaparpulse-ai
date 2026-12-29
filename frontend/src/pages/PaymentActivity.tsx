import { Link } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';
import { AppBar } from '../components/shell/AppBar';
import { formatRupees } from '../utils/format';
export function PaymentActivity() {
  const { payments, reviewCount } = useApp();
  return (
    <div className="pb-8">
      <AppBar title="Payment history" subtitle="Bank checks and Udhaar repayments" />
      <div className="space-y-4 p-4">
        <Link className="v-secondary block text-center" to="/ledger?filter=pending">
          {reviewCount} pending · Review bills
        </Link>
        {!payments.length ? (
          <p className="v-panel">Checked payments will appear here. Cash sales are in the ledger.</p>
        ) : (
          payments.map((p) => (
            <Link key={p.id} className="v-panel block" to={'/payments/' + p.id}>
              <div className="flex justify-between gap-2">
                <strong className="truncate">{p.senderName}</strong>
                <b>{formatRupees(p.amount)}</b>
              </div>
              <p className="text-sm text-vp-paid">{p.handle}</p>
              <p className="text-xs text-vp-ink-2">
                {p.matchedRef} · {p.time}
              </p>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
