import type { Transaction, SupplierInvoiceType } from '../types';
import { transactions as seedTransactions } from '../data/mockData';

const TXN_STORAGE_KEY = 'saksham_offline_transactions';
const INVOICE_STORAGE_KEY = 'saksham_offline_invoices';

class LocalRepository {
  private memoryTxns: Transaction[] | null = null;
  private memoryInvoices: SupplierInvoiceType[] | null = null;

  loadTransactions(): Transaction[] {
    if (this.memoryTxns !== null) {
      return [...this.memoryTxns];
    }
    try {
      const raw = localStorage.getItem(TXN_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Transaction[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.memoryTxns = parsed;
          return [...parsed];
        }
      }
    } catch (e) {
      console.warn('LocalRepository: unable to read localStorage, falling back to seeds', e);
    }

    // Baseline seed on first load
    this.memoryTxns = [...seedTransactions];
    this.persistTransactions(this.memoryTxns);
    return [...this.memoryTxns];
  }

  saveTransaction(txn: Transaction): void {
    const list = this.loadTransactions();
    const existingIndex = list.findIndex((t) => t.id === txn.id);
    if (existingIndex >= 0) {
      list[existingIndex] = txn;
    } else {
      list.unshift(txn);
    }
    this.memoryTxns = list;
    this.persistTransactions(list);
  }

  saveTransactions(txns: Transaction[]): void {
    this.memoryTxns = [...txns];
    this.persistTransactions(this.memoryTxns);
  }

  loadSupplierInvoices(): SupplierInvoiceType[] {
    if (this.memoryInvoices !== null) {
      return [...this.memoryInvoices];
    }
    try {
      const raw = localStorage.getItem(INVOICE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SupplierInvoiceType[];
        if (Array.isArray(parsed)) {
          this.memoryInvoices = parsed;
          return [...parsed];
        }
      }
    } catch (e) {
      console.warn('LocalRepository: unable to read supplier invoices', e);
    }
    this.memoryInvoices = [];
    return [];
  }

  saveSupplierInvoice(invoice: SupplierInvoiceType): void {
    const list = this.loadSupplierInvoices();
    const idx = list.findIndex((i) => i.id === invoice.id || (i.invoiceNumber && i.invoiceNumber === invoice.invoiceNumber));
    if (idx >= 0) {
      list[idx] = invoice;
    } else {
      list.unshift(invoice);
    }
    this.memoryInvoices = list;
    try {
      localStorage.setItem(INVOICE_STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('LocalRepository: unable to persist invoice', e);
    }
  }

  resetToBaseline(): void {
    try {
      localStorage.removeItem(TXN_STORAGE_KEY);
      localStorage.removeItem(INVOICE_STORAGE_KEY);
    } catch {}
    this.memoryTxns = [...seedTransactions];
    this.memoryInvoices = [];
    this.persistTransactions(this.memoryTxns);
  }

  private persistTransactions(txns: Transaction[]): void {
    try {
      localStorage.setItem(TXN_STORAGE_KEY, JSON.stringify(txns));
    } catch (e) {
      console.warn('LocalRepository: unable to save transactions to localStorage', e);
    }
  }
}

export const localRepository = new LocalRepository();
