export type CanonicalStatus = 'pending' | 'paid' | 'needsReview';

/** What every adapter converges on before it becomes a frontend `Transaction`. */
export interface CanonicalSaleItem {
  name: string;
  qty: number;
  unitPrice: number;
}

export interface CanonicalSale {
  /** Present once the backend has assigned one; absent for a not-yet-synced voice/manual draft. */
  backendTransactionId?: string;
  items: CanonicalSaleItem[];
  amount: number;
  customerName: string | null;
  status: CanonicalStatus;
  timestamp: string; // ISO 8601
  source: 'voice' | 'manual';
  /** Voice-only metadata. Undefined for manual entry. */
  voice?: {
    rawText: string;
    confidence: number;
  };
}

// ---------------------------------------------------------------------------
// Voice agent -> canonical
// ---------------------------------------------------------------------------

export interface VoiceTransaction {
  id: string;
  item: string | null;
  quantity: number | null;
  amount: number;
  unit_price: number | null;
  timestamp: string;
  status: 'PENDING' | 'PAID';
  raw_text: string;
  confidence: number | null;
  customer?: string | null;
}

export function mapVoiceToCanonical(voice: VoiceTransaction): CanonicalSale {
  const qty = voice.quantity ?? 1;
  const unitPrice = voice.unit_price ?? (qty > 0 ? voice.amount / qty : voice.amount);
  const detectedCustomer = voice.customer || 'Walk-in customer';
  return {
    items: [{ name: voice.item ?? 'Unspecified item', qty, unitPrice }],
    amount: voice.amount,
    customerName: detectedCustomer,
    status: voice.status === 'PAID' ? 'paid' : 'pending',
    timestamp: voice.timestamp,
    source: 'voice',
    voice: { rawText: voice.raw_text, confidence: voice.confidence ?? 0 },
  };
}

// ---------------------------------------------------------------------------
import type { LineItem, PaymentMethod } from '../types';
export interface BackendTransactionCreate {
  transaction_id: string;
  customer_name: string;
  items: LineItem[];
  method: PaymentMethod;
  amount: number;
  created_at: string;
}
export interface BackendTransactionOut extends BackendTransactionCreate {
  merchant_id: string;
  item: string;
  quantity: number;
  status: string;
  paid_at?: string;
  payment_id?: string;
  payment_kind?: 'manual' | 'alert' | 'cash';
}
