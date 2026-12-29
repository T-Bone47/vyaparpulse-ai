import { billTotal, validBill } from '../../utils/money';
import type { DraftLine } from '../../services/saleDraft';
import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatRupees } from '../../utils/format';
import type { LineItem } from '../../types';
import { Button } from '../ui/Button';
const blank = () => ({ name: '', qty: '1', unitPrice: '' });
interface Props {
  initial: LineItem[];
  pending?: DraftLine[];
  onDraft: (customer: string, lines: DraftLine[]) => void;
  name: string;
  onReview: (name: string, items: LineItem[]) => void;
  onCancel: () => void;
}
export function ManualSaleForm({ initial, pending, onDraft, name, onReview, onCancel }: Props) {
  const [customer, setCustomer] = useState(name);
  const [lines, setLines] = useState(
    () =>
      pending ??
      (initial.length
        ? initial.map((i) => ({ ...i, qty: String(i.qty), unitPrice: String(i.unitPrice) }))
        : [blank()]),
  );
  useEffect(() => {
    if (customer || lines.length > 1 || lines[0].name || lines[0].unitPrice || lines[0].qty !== '1')
      onDraft(customer, lines);
  }, [customer, lines, onDraft]);
  const items = lines.map((i) => ({
    name: i.name.trim(),
    qty: Number(i.qty),
    unitPrice: Number(i.unitPrice),
  }));
  const amount = billTotal(items);
  const valid = validBill(items, amount);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onReview(customer.trim() || 'Walk-in customer', items);
      }}
    >
      <label className="v-label">
        Customer
        <input
          className="v-field"
          value={customer}
          maxLength={80}
          placeholder="Name, phone or walk-in"
          onChange={(e) => setCustomer(e.target.value)}
        />
      </label>
      {lines.map((line, i) => {
        const edit = (key: keyof typeof line, value: string) =>
          setLines((prev) => prev.map((l, j) => (i === j ? { ...l, [key]: value } : l)));
        return (
          <fieldset key={i} className="v-panel space-y-3">
            <div className="flex items-end gap-2">
              <label className="v-label flex-1">
                Item {i + 1}
                <input
                  className="v-field"
                  maxLength={80}
                  required
                  value={line.name}
                  placeholder="Product name"
                  onChange={(e) => edit('name', e.target.value)}
                />
              </label>
              {lines.length > 1 && (
                <button
                  className="p-3"
                  aria-label={'Remove item ' + (i + 1)}
                  type="button"
                  onClick={() => setLines(lines.filter((_, j) => i !== j))}
                >
                  <Trash2 size={18} />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="v-label">
                Quantity
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.001"
                  step="0.001"
                  required
                  className="v-field"
                  value={line.qty}
                  onChange={(e) => edit('qty', e.target.value)}
                />
              </label>
              <label className="v-label">
                Price each (₹)
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  required
                  placeholder="0.00"
                  className="v-field"
                  value={line.unitPrice}
                  onChange={(e) => edit('unitPrice', e.target.value)}
                />
              </label>
            </div>
          </fieldset>
        );
      })}
      <Button
        block
        variant="secondary"
        icon={<Plus size={18} />}
        onClick={() => setLines([...lines, blank()])}
      >
        Add item
      </Button>
      <Button type="submit" block size="lg" disabled={!valid}>
        {amount > 1e12 ? 'Check amount' : 'Review bill · ' + formatRupees(amount)}
      </Button>
      <Button block variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </form>
  );
}
