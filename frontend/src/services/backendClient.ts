import type { BackendTransactionCreate, BackendTransactionOut } from './canonicalTransaction';

export interface BackendTodaySummary {
  date: string;
  merchant_id: string;
  total_transactions: number;
  paid_count: number;
  pending_count: number;
  total_paid_amount: number;
  total_pending_amount: number;
}

export interface BackendDailyRevenue {
  date: string;
  revenue: number;
  transaction_count: number;
}

export interface BackendInsights {
  merchant_id: string;
  period_days: number;
  total_revenue: number;
  revenue_change_percent: number;
  collection_rate: number;
  pending_amount: number;
  transaction_count: number;
  top_product: string | null;
  daily_revenue: BackendDailyRevenue[];
}

export interface BackendPaymentOut {
  payment_id: string;
  merchant_id: string;
  type: string;
  amount: number;
  timestamp: string;
  evidence_id?: string;
  processed: boolean;
  matched: boolean;
  received_at: string;
}

export interface BackendPaymentResult {
  payment: BackendPaymentOut;
  matched_transaction: BackendTransactionOut | null;
  message: string;
}

export class LedgerConflict extends Error {
  constructor() {
    super('Ledger conflict (409). Check this bill before handing over goods.');
  }
}

export class BackendUnavailableError extends Error {
  public readonly cause?: unknown;
  constructor(cause?: unknown) {
    super('Backend is not reachable. Is it running (uvicorn app.main:app) and is the address correct?');
    this.name = 'BackendUnavailableError';
    this.cause = cause;
  }
}

export class BackendApiClient {
  private baseUrl: string;
  private defaultMerchantId?: string;

  constructor(baseUrl: string, defaultMerchantId?: string) {
    this.baseUrl = baseUrl;
    this.defaultMerchantId = defaultMerchantId;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        signal: AbortSignal.timeout(8000),
        ...init,
        headers: { 'Content-Type': 'application/json', ...init?.headers },
      });
    } catch (err) {
      throw new BackendUnavailableError(err);
    }
    if (res.status === 409) throw new LedgerConflict();
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`backend ${path} returned ${res.status}: ${body}`);
    }
    return res.json();
  }

  private merchantQuery(merchantId?: string): string {
    const id = merchantId ?? this.defaultMerchantId;
    return id ? `merchant_id=${encodeURIComponent(id)}` : '';
  }

  health(): Promise<{ status: string }> {
    return this.request('/health');
  }

  createTransaction(payload: BackendTransactionCreate): Promise<BackendTransactionOut> {
    return this.request('/transactions', {
      method: 'POST',
      body: JSON.stringify({ merchant_id: this.defaultMerchantId, ...payload }),
    });
  }

  listTransactions(opts?: {
    merchantId?: string;
    status?: 'PENDING' | 'PAID';
    limit?: number;
    offset?: number;
  }): Promise<BackendTransactionOut[]> {
    const params = new URLSearchParams();
    const merchant = opts?.merchantId ?? this.defaultMerchantId;
    if (merchant) params.set('merchant_id', merchant);
    if (opts?.status) params.set('status', opts.status);
    if (opts?.offset) params.set('offset', String(opts.offset));
    if (opts?.limit) params.set('limit', String(opts.limit));
    return this.request(`/transactions?${params}`);
  }

  getPending(merchantId?: string): Promise<BackendTransactionOut[]> {
    return this.request(`/transactions/pending?${this.merchantQuery(merchantId)}`);
  }

  getStalePending(merchantId?: string): Promise<BackendTransactionOut[]> {
    return this.request(`/transactions/pending/stale?${this.merchantQuery(merchantId)}`);
  }

  getTodaySummary(merchantId?: string): Promise<BackendTodaySummary> {
    return this.request(`/transactions/today?${this.merchantQuery(merchantId)}`);
  }

  /** The backend's OWN lightweight analytics -- SQL aggregation, not ML-2. See mlAdapter.ts. */
  getInsights(days = 7, merchantId?: string): Promise<BackendInsights> {
    const params = new URLSearchParams(this.merchantQuery(merchantId));
    params.set('days', String(days));
    return this.request(`/transactions/insights?${params}`);
  }

  getTransaction(id: string): Promise<BackendTransactionOut> {
    return this.request(`/transactions/${id}?${this.merchantQuery()}`);
  }

  settle(payload: {
    transaction_id: string;
    amount: number;
    timestamp: string;
    kind: 'manual' | 'alert' | 'cash';
    evidence_id: string;
  }): Promise<BackendPaymentResult> {
    return this.request('/payments/settle', {
      method: 'POST',
      body: JSON.stringify({ merchant_id: this.defaultMerchantId, ...payload }),
    });
  }
  listPayments(merchantId?: string): Promise<BackendPaymentOut[]> {
    return this.request(`/payments?${this.merchantQuery(merchantId)}`);
  }
}
