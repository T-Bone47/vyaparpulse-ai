import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppBar } from '../components/shell/AppBar';
import { Button } from '../components/ui/Button';
import { useApp } from '../contexts/AppContext';
import { formatRupees } from '../utils/format';
import { linePaise } from '../utils/money';
import type { PartnerBill } from '../services/partnerBill';

export function PartnerReview({ bill }: { bill?: PartnerBill | null }) {
  const { transactions, addSale, mode } = useApp();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const existing = bill && transactions.some((t) => t.id === bill.id);
  async function confirm() {
    if (!bill || saving || existing || mode !== 'live') return;
    setSaving(true);
    try {
      await addSale({
        id: bill.id,
        customerName: 'Walk-in customer',
        items: bill.items,
        method: 'upi',
        source: 'manual',
      });
      navigate('/verify?bill=' + bill.id, { replace: true });
    } catch {
      setError('Could not add the bill. Check your ledger before retrying.');
      setSaving(false);
    }
  }
  return (
    <div>
      <AppBar title="Review shared bill" back={false} />
      <section className="m-4 v-panel space-y-4">
        {bill && mode === 'live' ? (
          <>
            <p className="text-sm text-vp-ink-2">Shared bill · ending {bill.id.slice(-6)}</p>
            <h2 className="text-3xl font-bold">{formatRupees(bill.amount)}</h2>
            <p className="text-vp-gold-ink bg-vp-gold-soft rounded-xl p-3">
              Unverified sender. Compare each item with your own invoice. No payment has been confirmed.
            </p>
            {bill.items.map((item, i) => (
              <p key={i} className="flex justify-between gap-3">
                <span className="min-w-0 break-words">
                  {item.qty} × {item.name}
                </span>
                <strong>{formatRupees(linePaise(item.qty, item.unitPrice) / 100)}</strong>
              </p>
            ))}
            {existing ? (
              <p role="alert">This bill ID is already in your ledger.</p>
            ) : (
              <Button block disabled={saving} onClick={confirm}>
                Add pending UPI bill
              </Button>
            )}
          </>
        ) : (
          <p role="alert">
            Cannot read this billing app proposal. Request a fresh bill or enter it manually.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <Button
          block
          variant="secondary"
          onClick={() => navigate(existing ? '/ledger' : '/', { replace: true })}
        >
          {existing ? 'View ledger' : 'Discard'}
        </Button>
      </section>
    </div>
  );
}
