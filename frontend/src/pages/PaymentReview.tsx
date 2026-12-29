import { linePaise } from '../utils/money.ts';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';
import { AppBar } from '../components/shell/AppBar';
import { formatRupees } from '../utils/format';
export function PaymentReview() {
  const { id } = useParams();
  const { transactions } = useApp();
  const bill = transactions.find((t) => t.id === id);
  return (
    <div className="pb-8">
      <AppBar title={bill ? 'Bill ' + bill.ref : 'Bill unavailable'} />
      <div className="space-y-4 px-4 pt-4">
        {bill && (
          <>
            <section className="v-panel space-y-3">
              <p className="text-sm text-vp-ink-2">
                {bill.dayLabel} · {bill.time} ·{' '}
                {bill.method === 'credit' ? 'Udhaar' : bill.method.toUpperCase()}
              </p>
              <Link className="v-link break-words" to={'/customers/' + bill.customerId}>
                {bill.name}
              </Link>
              <ul className="divide-y divide-vp-line">
                {bill.items.map((i, n) => (
                  <li key={n} className="flex justify-between gap-3 py-3">
                    <span className="min-w-0 break-words">
                      {i.qty} × {i.name}
                    </span>
                    <span>{formatRupees(linePaise(i.qty, i.unitPrice) / 100)}</span>
                  </li>
                ))}
              </ul>
              <p className="flex justify-between border-t border-vp-line pt-3 text-lg font-bold">
                Total <span>{formatRupees(bill.amount)}</span>
              </p>
              {bill.status === 'paid' ? (
                <p className="font-semibold text-vp-paid">
                  {bill.method === 'cash'
                    ? 'Cash received'
                    : bill.paymentKind === 'cash'
                      ? 'Udhaar paid in cash'
                      : bill.paymentKind === 'alert'
                        ? 'Credit alert matched'
                        : bill.paymentKind === 'manual'
                          ? 'Manually confirmed'
                          : 'Paid'}
                </p>
              ) : (
                <p className="text-vp-pending">Pending collection</p>
              )}
            </section>
            {bill.status === 'pending' && (
              <Link className="v-secondary block text-center" to={'/verify?bill=' + id}>
                Check payment
              </Link>
            )}
          </>
        )}
        <Link className="v-link" to="/ledger">
          View ledger
        </Link>
      </div>
    </div>
  );
}
