/** Sample catalog, opening stock and supplier evidence for demo mode. */

// ─── Store identity ────────────────────────────────────────────────────────

export const sakshamStore = {
  name: 'Raju General Store',
  ownerFirstName: 'Raju',
  location: 'Sector 4, Karnal',
  activeSince: '8 months',
  activeMonths: 8,
  merchantId: 'raju-general-store-karnal',
};

// ─── Product catalog ───────────────────────────────────────────────────────

export interface SakshamProduct {
  id: string;
  name: string;
  unit: string;            // 'kg', 'litre', 'piece', 'packet', 'bag'
  sellingPrice: number;    // per unit
  purchasePriceOld: number; // before latest supplier invoice
  purchasePriceNew: number; // after latest supplier invoice (current)
  supplierName: string;
  marginOld: number;       // percentage (business label)
  marginNew: number;       // percentage (business label)
  currentStock: number;    // in units
  safetyStockDays: number; // desired buffer in days
  reorderUnit: number;     // standard purchase quantity
  category: string;
}

export const sakshamProducts: SakshamProduct[] = [
  {
    id: 'tea',
    name: 'Tea (loose)',
    unit: 'kg',
    sellingPrice: 350,
    purchasePriceOld: 286,
    purchasePriceNew: 306,
    supplierName: 'Anna Mini Mart',
    marginOld: 18.4,
    marginNew: 12.6,
    currentStock: 2.1,
    safetyStockDays: 1.5,
    reorderUnit: 8,
    category: 'Beverages',
  },
  {
    id: 'rice-5kg',
    name: 'Rice bag (5 kg)',
    unit: 'bag',
    sellingPrice: 520,
    purchasePriceOld: 470,
    purchasePriceNew: 480,
    supplierName: 'Anna Mini Mart',
    marginOld: 9.6,
    marginNew: 7.7,
    currentStock: 18,
    safetyStockDays: 2,
    reorderUnit: 20,
    category: 'Staples',
  },
  {
    id: 'oil-1l',
    name: 'Cooking oil (1 L)',
    unit: 'litre',
    sellingPrice: 185,
    purchasePriceOld: 155,
    purchasePriceNew: 158,
    supplierName: 'Sharma Distributors',
    marginOld: 16.2,
    marginNew: 14.6,
    currentStock: 30,
    safetyStockDays: 2,
    reorderUnit: 24,
    category: 'Cooking',
  },
  {
    id: 'sugar-1kg',
    name: 'Sugar (1 kg)',
    unit: 'kg',
    sellingPrice: 55,
    purchasePriceOld: 44,
    purchasePriceNew: 44,
    supplierName: 'Anna Mini Mart',
    marginOld: 20.0,
    marginNew: 20.0,
    currentStock: 40,
    safetyStockDays: 2,
    reorderUnit: 50,
    category: 'Staples',
  },
  {
    id: 'detergent',
    name: 'Detergent (500g)',
    unit: 'piece',
    sellingPrice: 85,
    purchasePriceOld: 62,
    purchasePriceNew: 65,
    supplierName: 'Sharma Distributors',
    marginOld: 27.1,
    marginNew: 23.5,
    currentStock: 22,
    safetyStockDays: 3,
    reorderUnit: 12,
    category: 'Household',
  },
  {
    id: 'notebook',
    name: 'Notebook (200 pg)',
    unit: 'piece',
    sellingPrice: 50,
    purchasePriceOld: 32,
    purchasePriceNew: 32,
    supplierName: 'Local Stationery',
    marginOld: 36.0,
    marginNew: 36.0,
    currentStock: 60,
    safetyStockDays: 7,
    reorderUnit: 24,
    category: 'Stationery',
  },
  {
    id: 'biscuit-parle',
    name: 'Parle-G (1 kg)',
    unit: 'packet',
    sellingPrice: 52,
    purchasePriceOld: 44,
    purchasePriceNew: 46,
    supplierName: 'Anna Mini Mart',
    marginOld: 15.4,
    marginNew: 11.5,
    currentStock: 30,
    safetyStockDays: 3,
    reorderUnit: 20,
    category: 'Snacks',
  },
  {
    id: 'salt-1kg',
    name: 'Salt (1 kg)',
    unit: 'kg',
    sellingPrice: 25,
    purchasePriceOld: 18,
    purchasePriceNew: 18,
    supplierName: 'Anna Mini Mart',
    marginOld: 28.0,
    marginNew: 28.0,
    currentStock: 35,
    safetyStockDays: 3,
    reorderUnit: 50,
    category: 'Staples',
  },
  {
    id: 'soap-lifebuoy',
    name: 'Lifebuoy soap',
    unit: 'piece',
    sellingPrice: 45,
    purchasePriceOld: 34,
    purchasePriceNew: 36,
    supplierName: 'Sharma Distributors',
    marginOld: 24.4,
    marginNew: 20.0,
    currentStock: 48,
    safetyStockDays: 5,
    reorderUnit: 24,
    category: 'Household',
  },
  {
    id: 'daal-500g',
    name: 'Toor Daal (500 g)',
    unit: 'packet',
    sellingPrice: 80,
    purchasePriceOld: 62,
    purchasePriceNew: 68,
    supplierName: 'Anna Mini Mart',
    marginOld: 22.5,
    marginNew: 15.0,
    currentStock: 25,
    safetyStockDays: 2,
    reorderUnit: 20,
    category: 'Staples',
  },
  {
    id: 'matchbox',
    name: 'Matchbox (pack of 10)',
    unit: 'pack',
    sellingPrice: 22,
    purchasePriceOld: 15,
    purchasePriceNew: 15,
    supplierName: 'Local Stationery',
    marginOld: 31.8,
    marginNew: 31.8,
    currentStock: 80,
    safetyStockDays: 7,
    reorderUnit: 50,
    category: 'Household',
  },
  {
    id: 'atta-10kg',
    name: 'Wheat flour (10 kg)',
    unit: 'bag',
    sellingPrice: 440,
    purchasePriceOld: 380,
    purchasePriceNew: 390,
    supplierName: 'Anna Mini Mart',
    marginOld: 13.6,
    marginNew: 11.4,
    currentStock: 8,
    safetyStockDays: 2,
    reorderUnit: 10,
    category: 'Staples',
  },
  {
    id: 'cold-drink',
    name: 'Cold drink (600 ml)',
    unit: 'bottle',
    sellingPrice: 40,
    purchasePriceOld: 28,
    purchasePriceNew: 30,
    supplierName: 'Sharma Distributors',
    marginOld: 30.0,
    marginNew: 25.0,
    currentStock: 36,
    safetyStockDays: 2,
    reorderUnit: 24,
    category: 'Beverages',
  },
  {
    id: 'pen-reynolds',
    name: 'Reynolds pen (blue)',
    unit: 'piece',
    sellingPrice: 12,
    purchasePriceOld: 8,
    purchasePriceNew: 8,
    supplierName: 'Local Stationery',
    marginOld: 33.3,
    marginNew: 33.3,
    currentStock: 100,
    safetyStockDays: 10,
    reorderUnit: 50,
    category: 'Stationery',
  },
  {
    id: 'namkeen',
    name: 'Haldirams Namkeen',
    unit: 'packet',
    sellingPrice: 30,
    purchasePriceOld: 21,
    purchasePriceNew: 23,
    supplierName: 'Anna Mini Mart',
    marginOld: 30.0,
    marginNew: 23.3,
    currentStock: 50,
    safetyStockDays: 3,
    reorderUnit: 24,
    category: 'Snacks',
  },
];

// ─── Supplier invoices ─────────────────────────────────────────────────────

export interface SupplierInvoiceLine {
  productId: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
}

export interface SupplierInvoiceData {
  id: string;
  supplierName: string;
  invoiceDate: string;   // ISO date string, relative to the sample shop date
  invoiceNumber: string;
  lines: SupplierInvoiceLine[];
  totalAmount: number;
  source: 'scanned' | 'manual';
  notes?: string;
}

/** Present sample invoices relative to the local shop date. */
const daysAgo = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const sakshamSupplierInvoices: SupplierInvoiceData[] = [
  {
    id: 'inv-001',
    supplierName: 'Anna Mini Mart',
    invoiceDate: daysAgo(14),
    invoiceNumber: 'ANNA/2026/0821',
    source: 'manual',
    notes: 'Regular fortnightly order',
    lines: [
      { productId: 'tea', productName: 'Tea (loose)', quantity: 10, unit: 'kg', unitPrice: 286, totalAmount: 2860 },
      { productId: 'rice-5kg', productName: 'Rice bag (5 kg)', quantity: 20, unit: 'bag', unitPrice: 470, totalAmount: 9400 },
      { productId: 'sugar-1kg', productName: 'Sugar (1 kg)', quantity: 50, unit: 'kg', unitPrice: 44, totalAmount: 2200 },
      { productId: 'salt-1kg', productName: 'Salt (1 kg)', quantity: 50, unit: 'kg', unitPrice: 18, totalAmount: 900 },
      { productId: 'biscuit-parle', productName: 'Parle-G (1 kg)', quantity: 20, unit: 'packet', unitPrice: 44, totalAmount: 880 },
    ],
    totalAmount: 16240,
  },
  {
    id: 'inv-002',
    supplierName: 'Anna Mini Mart',
    invoiceDate: daysAgo(7),
    invoiceNumber: 'ANNA/2026/0828',
    source: 'manual',
    notes: 'Mid-week top-up — rice was running low',
    lines: [
      { productId: 'rice-5kg', productName: 'Rice bag (5 kg)', quantity: 10, unit: 'bag', unitPrice: 480, totalAmount: 4800 },
      { productId: 'daal-500g', productName: 'Toor Daal (500 g)', quantity: 20, unit: 'packet', unitPrice: 68, totalAmount: 1360 },
      { productId: 'atta-10kg', productName: 'Wheat flour (10 kg)', quantity: 5, unit: 'bag', unitPrice: 390, totalAmount: 1950 },
    ],
    totalAmount: 8110,
  },
  {
    id: 'inv-003',
    supplierName: 'Anna Mini Mart',
    invoiceDate: daysAgo(2),
    invoiceNumber: 'ANNA/2026/0905',
    source: 'scanned',
    notes: 'TEA PRICE INCREASED — Rs.286 → Rs.306/kg. Asked supplier: commodity prices up.',
    lines: [
      { productId: 'tea', productName: 'Tea (loose)', quantity: 5, unit: 'kg', unitPrice: 306, totalAmount: 1530 },
      { productId: 'biscuit-parle', productName: 'Parle-G (1 kg)', quantity: 10, unit: 'packet', unitPrice: 46, totalAmount: 460 },
      { productId: 'namkeen', productName: 'Haldirams Namkeen', quantity: 24, unit: 'packet', unitPrice: 23, totalAmount: 552 },
    ],
    totalAmount: 2542,
  },
];

// ─── 14-day transaction history ─────────────────────────────────────────────
//
// Tea sales per day (kg), over 14 days.
// Week 1 (Day 1-7): lower demand baseline
// Week 2 (Day 8-14): rising demand (+31% vs Week 1 on a 7-day rolling basis)
//
// These translate to actual transactions in the ledger.
// Product: Tea (loose), Unit: kg, Selling price: Rs.350/kg
// Sales are spread across multiple customers per day.

export interface DailyTeaSale {
  /** Days before today (0 = today, 1 = yesterday...) */
  daysAgo: number;
  /** ISO date string */
  date: string;
  /** kg sold that day */
  kgSold: number;
  /** revenue that day from tea */
  teaRevenue: number;
}

export const teaDailyHistory: DailyTeaSale[] = [
  { daysAgo: 14, date: daysAgo(14), kgSold: 1.1, teaRevenue: 385 },
  { daysAgo: 13, date: daysAgo(13), kgSold: 1.2, teaRevenue: 420 },
  { daysAgo: 12, date: daysAgo(12), kgSold: 1.0, teaRevenue: 350 },
  { daysAgo: 11, date: daysAgo(11), kgSold: 1.3, teaRevenue: 455 },
  { daysAgo: 10, date: daysAgo(10), kgSold: 1.4, teaRevenue: 490 },
  { daysAgo: 9,  date: daysAgo(9),  kgSold: 1.2, teaRevenue: 420 },
  { daysAgo: 8,  date: daysAgo(8),  kgSold: 1.3, teaRevenue: 455 },
  { daysAgo: 7,  date: daysAgo(7),  kgSold: 1.6, teaRevenue: 560 },
  { daysAgo: 6,  date: daysAgo(6),  kgSold: 1.8, teaRevenue: 630 },
  { daysAgo: 5,  date: daysAgo(5),  kgSold: 2.0, teaRevenue: 700 },
  { daysAgo: 4,  date: daysAgo(4),  kgSold: 2.1, teaRevenue: 735 },
  { daysAgo: 3,  date: daysAgo(3),  kgSold: 1.9, teaRevenue: 665 },
  { daysAgo: 2,  date: daysAgo(2),  kgSold: 2.2, teaRevenue: 770 },
  { daysAgo: 1,  date: daysAgo(1),  kgSold: 2.0, teaRevenue: 700 },
  // Today: 0.4 kg sold so far (partial day)
  { daysAgo: 0,  date: daysAgo(0),  kgSold: 0.4, teaRevenue: 140 },
];

// ─── Inventory snapshots (current stock) ─────────────────────────────────────

export interface InventorySnapshot {
  productId: string;
  productName: string;
  quantity: number;
  unit: string;
  recordedAt: string;  // ISO datetime
  source: 'manual' | 'invoice' | 'estimated';
}

export const sakshamInventory: InventorySnapshot[] = [
  { productId: 'tea',          productName: 'Tea (loose)',          quantity: 2.1,  unit: 'kg',     recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'rice-5kg',     productName: 'Rice bag (5 kg)',      quantity: 18,   unit: 'bag',    recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'oil-1l',       productName: 'Cooking oil (1 L)',    quantity: 30,   unit: 'litre',  recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'sugar-1kg',    productName: 'Sugar (1 kg)',         quantity: 40,   unit: 'kg',     recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'detergent',    productName: 'Detergent (500g)',     quantity: 22,   unit: 'piece',  recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'notebook',     productName: 'Notebook',             quantity: 60,   unit: 'piece',  recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'biscuit-parle',productName: 'Parle-G (1 kg)',       quantity: 30,   unit: 'packet', recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'salt-1kg',     productName: 'Salt (1 kg)',          quantity: 35,   unit: 'kg',     recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'soap-lifebuoy',productName: 'Lifebuoy soap',        quantity: 48,   unit: 'piece',  recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'daal-500g',    productName: 'Toor Daal (500 g)',    quantity: 25,   unit: 'packet', recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'atta-10kg',    productName: 'Wheat flour (10 kg)',  quantity: 8,    unit: 'bag',    recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'cold-drink',   productName: 'Cold drink (600 ml)',  quantity: 36,   unit: 'bottle', recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'namkeen',      productName: 'Haldirams Namkeen',    quantity: 50,   unit: 'packet', recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'matchbox',     productName: 'Matchbox',             quantity: 80,   unit: 'pack',   recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
  { productId: 'pen-reynolds', productName: 'Reynolds pen',         quantity: 100,  unit: 'piece',  recordedAt: daysAgo(0) + 'T08:00:00', source: 'manual' },
];

// ─── Supplier price history ──────────────────────────────────────────────────

export interface SupplierPriceRecord {
  productId: string;
  productName: string;
  supplierName: string;
  pricePerUnit: number;
  unit: string;
  date: string;
  invoiceId: string;
}

export const supplierPriceHistory: SupplierPriceRecord[] = [
  { productId: 'tea', productName: 'Tea (loose)', supplierName: 'Anna Mini Mart', pricePerUnit: 286, unit: 'kg', date: daysAgo(14), invoiceId: 'inv-001' },
  { productId: 'rice-5kg', productName: 'Rice bag (5 kg)', supplierName: 'Anna Mini Mart', pricePerUnit: 470, unit: 'bag', date: daysAgo(14), invoiceId: 'inv-001' },
  { productId: 'rice-5kg', productName: 'Rice bag (5 kg)', supplierName: 'Anna Mini Mart', pricePerUnit: 480, unit: 'bag', date: daysAgo(7), invoiceId: 'inv-002' },
  { productId: 'tea', productName: 'Tea (loose)', supplierName: 'Anna Mini Mart', pricePerUnit: 306, unit: 'kg', date: daysAgo(2), invoiceId: 'inv-003' },
  { productId: 'biscuit-parle', productName: 'Parle-G (1 kg)', supplierName: 'Anna Mini Mart', pricePerUnit: 44, unit: 'packet', date: daysAgo(14), invoiceId: 'inv-001' },
  { productId: 'biscuit-parle', productName: 'Parle-G (1 kg)', supplierName: 'Anna Mini Mart', pricePerUnit: 46, unit: 'packet', date: daysAgo(2), invoiceId: 'inv-003' },
];

/** Fixtures used in the economic memory regression tests. */
export const economicChangeSummary = {
  revenueGrowthPercent: 18,
  paymentCollectionChange: 4,
} as const;
