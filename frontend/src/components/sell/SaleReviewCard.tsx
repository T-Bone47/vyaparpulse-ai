import { anonymous, linePaise, validBill } from '../../utils/money';
import { ListChecks, HelpCircle, Mic, Pencil } from 'lucide-react';
import { Surface } from '../ui/Surface';
import { Button } from '../ui/Button';
import { formatRupees } from '../../utils/format';
import type { LineItem, PaymentMethod } from '../../types';

interface SaleReviewCardProps {
  items: LineItem[];
  total: number;
  customerOptions: string[];
  customerName: string | null;
  ambiguous: boolean;
  method: PaymentMethod;
  transcript?: string;
  units?: string[];
  voiceConfidence?: number | null;
  onPickCustomer: (name: string) => void;
  onMethodChange: (method: PaymentMethod) => void;
  onConfirm: () => void;
  onEdit: () => void;
  onRecordAgain: () => void;
}

const methods: { value: PaymentMethod; label: string; hint: string }[] = [
  { value: 'upi', label: 'UPI', hint: 'Awaiting payment' },
  { value: 'cash', label: 'Cash', hint: 'Paid now' },
  { value: 'credit', label: 'Udhaar', hint: 'Pay later' },
];

function confidenceBadge(_value: number | null | undefined) {
  return {
    label: _value != null ? Math.round(_value * 100) + '% speech confidence' : 'Review items',
    icon: <ListChecks size={14} strokeWidth={2.6} aria-hidden="true" />,
    className: 'bg-vp-gold-soft text-vp-gold-ink',
  };
}

/** Nothing is saved until the merchant confirms — and ambiguity is never guessed. */
export function SaleReviewCard({
  items,
  total,
  customerOptions,
  customerName,
  ambiguous,
  method,
  voiceConfidence,
  transcript,
  units,
  onPickCustomer,
  onMethodChange,
  onConfirm,
  onEdit,
  onRecordAgain,
}: SaleReviewCardProps) {
  const needsCustomer = method === 'credit' && anonymous(customerName);
  const needsChoice = ambiguous && !customerName;
  const badge = confidenceBadge(voiceConfidence);

  return (
    <div className="space-y-3">
      <Surface>
        <div className="flex items-center justify-between gap-3">
          <p className="text-vp-caption font-bold uppercase text-vp-ink-3">Your bill</p>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-vp-small font-bold ${badge.className}`}
          >
            {badge.icon}
            {badge.label}
          </span>
        </div>

        {transcript && (
          <div className="mt-3 rounded-xl bg-vp-gold-soft p-3 text-sm text-vp-gold-ink">
            <p className="break-words">Heard “{transcript}”</p>
            <p className="mt-1 font-semibold">Check the items, quantities and customer before saving.</p>
          </div>
        )}
        <ul className="mt-3 divide-y divide-vp-line">
          {items.map((item, index) => (
            <li key={index} className="flex items-baseline justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-vp-label font-bold text-vp-ink">
                  {item.qty}
                  {units?.[index] ? ' ' + units[index] : ''} × {item.name}
                </span>
                <span className="vp-num block text-vp-small text-vp-ink-3">
                  {Math.abs(item.unitPrice * 100 - Math.round(item.unitPrice * 100)) > 1e-6 ? '≈ ' : ''}
                  {formatRupees(item.unitPrice)} {units?.[index] ? 'per ' + units[index] : 'each'}
                </span>
              </span>
              <span className="vp-num shrink-0 text-vp-label font-bold text-vp-ink">
                {formatRupees(linePaise(item.qty, item.unitPrice) / 100)}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-2 flex items-baseline justify-between gap-3 border-t-2 border-vp-line-strong pt-3">
          <span className="text-vp-label font-bold text-vp-ink-2">Total</span>
          <span className="vp-num text-vp-num font-extrabold text-vp-ink">{formatRupees(total)}</span>
        </div>
      </Surface>

      {needsChoice ? (
        <Surface className="border-vp-review-line bg-vp-review-soft">
          <p className="flex items-center gap-2 text-vp-caption font-bold uppercase text-vp-review">
            <HelpCircle size={15} strokeWidth={2.6} aria-hidden="true" />
            Please verify
          </p>
          <p className="mt-1.5 text-vp-label font-bold text-vp-ink">
            Two customers match “Rahul”. Which one is this?
          </p>
          <div className="mt-3 grid gap-2">
            {customerOptions.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => onPickCustomer(name)}
                className="vp-focus min-h-[48px] rounded-vp border border-vp-line-strong bg-vp-surface px-3 text-left text-vp-label font-bold text-vp-ink"
              >
                {name}
              </button>
            ))}
          </div>
        </Surface>
      ) : (
        <Surface>
          <p className="text-vp-caption font-bold uppercase text-vp-ink-3">Customer</p>
          <div className="mt-1.5 flex items-center justify-between gap-3">
            <p className="truncate text-vp-label font-bold text-vp-ink">{customerName}</p>
            <button
              type="button"
              onClick={onEdit}
              className="vp-focus min-h-[36px] shrink-0 text-vp-small font-bold text-vp-brand"
            >
              Change
            </button>
          </div>
        </Surface>
      )}

      <Surface>
        <p className="text-vp-caption font-bold uppercase text-vp-ink-3">How is it being paid?</p>
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {methods.map((m) => {
            const active = m.value === method;
            return (
              <button
                key={m.value}
                type="button"
                onClick={() => onMethodChange(m.value)}
                aria-pressed={active}
                className={`vp-focus min-h-[60px] rounded-vp border px-2 py-2 text-center ${
                  active ? 'border-vp-brand bg-vp-brand-soft' : 'border-vp-line bg-vp-surface'
                }`}
              >
                <span
                  className={`block text-vp-body font-bold ${active ? 'text-vp-brand' : 'text-vp-ink'}`}
                >
                  {m.label}
                </span>
                <span className="mt-0.5 block text-[11px] font-semibold text-vp-ink-3">{m.hint}</span>
              </button>
            );
          })}
        </div>
      </Surface>

      {needsCustomer && (
        <p role="alert" className="text-sm text-vp-pending">
          Add a customer name or phone number before recording Udhaar.{' '}
          <button type="button" className="v-link" onClick={onEdit}>
            Add customer
          </button>
        </p>
      )}
      <Button
        size="lg"
        block
        onClick={onConfirm}
        disabled={needsChoice || needsCustomer || !validBill(items, total)}
      >
        Confirm sale · {formatRupees(total)}
      </Button>
      <div className="grid grid-cols-2 gap-2.5">
        <Button variant="secondary" onClick={onEdit} icon={<Pencil size={16} aria-hidden="true" />}>
          Edit
        </Button>
        <Button variant="secondary" onClick={onRecordAgain} icon={<Mic size={16} aria-hidden="true" />}>
          Record again
        </Button>
      </div>
    </div>
  );
}
