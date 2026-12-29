import type { PaymentMethod } from '../types';

export type DraftLine = { name: string; qty: string; unitPrice: string };
export type SaleDraft = { id: string; customer: string; lines: DraftLine[]; method: PaymentMethod };
const key = 'vigil:live:sale-draft:v1';

// Keep unfinished numeric fields verbatim, including empty values. A draft
// has a stable bill ID, so a crash after IndexedDB commits is recoverable.
export function readDraft(): SaleDraft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      !draft ||
      typeof draft.id !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(draft.id) ||
      typeof draft.customer !== 'string' ||
      !['upi', 'credit', 'cash'].includes(draft.method) ||
      !Array.isArray(draft.lines) ||
      !draft.lines.length ||
      !draft.lines.every(
        (line: DraftLine) =>
          line &&
          typeof line.name === 'string' &&
          typeof line.qty === 'string' &&
          typeof line.unitPrice === 'string',
      )
    )
      return null;
    return draft;
  } catch {
    return null;
  }
}
export function saveDraft(draft: SaleDraft): boolean {
  try {
    const current = readDraft();
    if (current && current.id !== draft.id) return false;
    localStorage.setItem(key, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}
export function forgetDraft(id: string): boolean {
  try {
    if (readDraft()?.id === id) localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
