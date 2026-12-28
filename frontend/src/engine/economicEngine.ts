/**
 * SAKSHAM Economic Engine
 * =======================
 * Pure TypeScript. Deterministic. No LLM. No network.
 *
 * The Economic Engine is the source of business truth.
 * The LLM receives structured outputs from here and explains them.
 *
 * Design principle: every calculation is transparent and reversible.
 * If a judge asks "how did you get 8 kg?", the answer is in this file.
 */

import type {
  DailyDemandPoint,
  EconomicMemoryEntry,
  InventoryIntel,
  MarginIntel,
  ProductDemandIntel,
  ReorderRecommendation,
  StockoutPrediction,
  WorkingCapitalEstimate,
  SupplierInvoiceType,
} from '../types';
import type { SakshamProduct, SupplierPriceRecord, DailyTeaSale } from '../data/sakshamDemoData';

// ─────────────────────────────────────────────────────────────────────────────
// DemandEngine
// ─────────────────────────────────────────────────────────────────────────────

export class DemandEngine {
  /**
   * Calculate demand intelligence for a product from its daily sales history.
   *
   * The "31% demand trend" for Tea is computed as:
   *   week1_avg = avg of first half of history window
   *   week2_avg = avg of second half of history window
   *   trend = (week2_avg - week1_avg) / week1_avg * 100
   *
   * This is a ratio, not CAGR. It answers: "demand in the recent period
   * vs the earlier period". The LLM is told "31% higher than 2 weeks ago."
   */
  static calculate(
    history: DailyDemandPoint[],
    product: SakshamProduct,
  ): ProductDemandIntel {
    if (history.length === 0) {
      return DemandEngine.insufficientData(product);
    }

    const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
    const period = sorted.length;
    const totalSold = sorted.reduce((s, d) => s + d.quantity, 0);
    const avgDailyDemand = period > 0 ? totalSold / period : 0;

    // Split into two halves for trend calculation
    const half = Math.floor(period / 2);
    const week1 = sorted.slice(0, half);
    const week2 = sorted.slice(half);

    const week1Total = week1.reduce((s, d) => s + d.quantity, 0);
    const week2Total = week2.reduce((s, d) => s + d.quantity, 0);
    const week1Avg = week1.length > 0 ? week1Total / week1.length : 0;
    const week2Avg = week2.length > 0 ? week2Total / week2.length : 0;

    // Trend: % change from first half to second half
    const demandTrendPercent =
      week1Avg > 0 ? Math.round(((week2Avg - week1Avg) / week1Avg) * 100) : 0;

    const demandVelocity: ProductDemandIntel['demandVelocity'] =
      demandTrendPercent > 10
        ? 'rising'
        : demandTrendPercent < -10
        ? 'falling'
        : 'stable';

    // Simple projection: use week2 avg (more recent) adjusted by trend
    const trendFactor = 1 + demandTrendPercent / 200; // half the trend, dampened
    const forecastNextDayDemand =
      Math.round(week2Avg * trendFactor * 10) / 10;
    const forecastNextWeekDemand =
      Math.round(forecastNextDayDemand * 7 * 10) / 10;

    const dataConfidence: ProductDemandIntel['dataConfidence'] =
      period >= 14 ? 'high' : period >= 7 ? 'moderate' : 'low';

    return {
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      period,
      totalSold: Math.round(totalSold * 100) / 100,
      avgDailyDemand: Math.round(avgDailyDemand * 100) / 100,
      week1AvgDemand: Math.round(week1Avg * 100) / 100,
      week2AvgDemand: Math.round(week2Avg * 100) / 100,
      demandTrendPercent,
      demandVelocity,
      forecastNextDayDemand,
      forecastNextWeekDemand,
      dailyHistory: sorted,
      dataConfidence,
    };
  }

  static insufficientData(product: SakshamProduct): ProductDemandIntel {
    return {
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      period: 0,
      totalSold: 0,
      avgDailyDemand: 0,
      week1AvgDemand: 0,
      week2AvgDemand: 0,
      demandTrendPercent: 0,
      demandVelocity: 'stable',
      forecastNextDayDemand: 0,
      forecastNextWeekDemand: 0,
      dailyHistory: [],
      dataConfidence: 'low',
    };
  }

  /** Convert tea daily history (kg-based) to DailyDemandPoint[] */
  static fromTeaHistory(history: DailyTeaSale[]): DailyDemandPoint[] {
    return history.map((h) => ({
      date: h.date,
      quantity: h.kgSold,
      revenue: h.teaRevenue,
    }));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// InventoryEngine
// ─────────────────────────────────────────────────────────────────────────────

export class InventoryEngine {
  /**
   * Calculate inventory intelligence.
   *
   * daysRemaining = currentStock / avgDailyDemand
   * isBelowSafetyStock = daysRemaining < safetyStockDays
   */
  static calculate(
    currentStock: number,
    product: SakshamProduct,
    demand: ProductDemandIntel,
  ): InventoryIntel {
    const dailyUsageRate = demand.avgDailyDemand || 0;
    const daysRemaining =
      dailyUsageRate > 0
        ? Math.round((currentStock / dailyUsageRate) * 100) / 100
        : 999; // no usage = effectively never runs out

    const safetyStockQuantity =
      Math.round(product.safetyStockDays * dailyUsageRate * 100) / 100;

    const isBelowSafetyStock = daysRemaining <= product.safetyStockDays;

    const stockStatus: InventoryIntel['stockStatus'] =
      daysRemaining < 1
        ? 'critical'
        : daysRemaining <= product.safetyStockDays
        ? 'low'
        : daysRemaining < product.safetyStockDays * 3
        ? 'adequate'
        : 'excess';

    return {
      productId: product.id,
      currentStock,
      unit: product.unit,
      dailyUsageRate: Math.round(dailyUsageRate * 100) / 100,
      daysRemaining,
      safetyStockDays: product.safetyStockDays,
      safetyStockQuantity,
      isBelowSafetyStock,
      stockStatus,
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// StockoutPredictor
// ─────────────────────────────────────────────────────────────────────────────

export class StockoutPredictor {
  /**
   * Predict when stock will run out.
   *
   * stockoutIn = currentStock / dailyDemand (in days)
   * stockoutTime = now + stockoutIn days
   *
   */
  static predict(
    inventory: InventoryIntel,
    demand: ProductDemandIntel,
    product: SakshamProduct,
    referenceTime: Date = new Date(),
  ): StockoutPrediction {
    const dailyDemand = demand.avgDailyDemand;

    if (dailyDemand <= 0) {
      return {
        productId: product.id,
        productName: product.name,
        unit: product.unit,
        currentStock: inventory.currentStock,
        dailyDemand: 0,
        daysUntilStockout: 999,
        stockoutDate: '',
        stockoutTimeEstimate: 'Not applicable — no recorded demand',
        isUrgent: false,
        riskLevel: 'low',
      };
    }

    const daysUntilStockout =
      !isFinite(inventory.currentStock) || !isFinite(dailyDemand) || dailyDemand <= 0
        ? 999
        : Math.round((Math.max(0, inventory.currentStock) / dailyDemand) * 1000) / 1000;

    let stockoutDate = '';
    let stockoutTimeEstimate = 'Sufficient stock';

    if (daysUntilStockout > 365) {
      stockoutTimeEstimate = 'In > 1 year';
      const safeFuture = new Date(referenceTime.getTime() + 365 * 24 * 60 * 60 * 1000);
      stockoutDate = safeFuture.toISOString().split('T')[0];
    } else {
      const stockoutAt = new Date(referenceTime.getTime() + daysUntilStockout * 24 * 60 * 60 * 1000);
      stockoutDate = stockoutAt.toISOString().split('T')[0];

      // Human-readable time estimate
      const stockoutHour = stockoutAt.getHours();
      const stockoutMin = stockoutAt.getMinutes();
      const ampm = stockoutHour >= 12 ? 'PM' : 'AM';
      const hour12 = stockoutHour % 12 || 12;
      const timeStr = `${hour12}:${stockoutMin.toString().padStart(2, '0')} ${ampm}`;

      const today = new Date(referenceTime);
      today.setHours(0, 0, 0, 0);
      const stockoutDay = new Date(stockoutAt);
      stockoutDay.setHours(0, 0, 0, 0);
      const diffDays = Math.round(
        (stockoutDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
      );

      let dayLabel: string;
      if (diffDays === 0) dayLabel = 'Today';
      else if (diffDays === 1) dayLabel = 'Tomorrow';
      else if (diffDays === 2) dayLabel = 'Day after tomorrow';
      else dayLabel = `In ${diffDays} days`;

      stockoutTimeEstimate = daysUntilStockout === 0 ? 'Out of stock' : `${dayLabel} ~${timeStr}`;
    }

    const isUrgent = daysUntilStockout <= product.safetyStockDays;
    const riskLevel: StockoutPrediction['riskLevel'] =
      daysUntilStockout < 1
        ? 'critical'
        : daysUntilStockout <= product.safetyStockDays
        ? 'high'
        : daysUntilStockout < product.safetyStockDays * 2
        ? 'medium'
        : 'low';

    return {
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      currentStock: inventory.currentStock,
      dailyDemand: Math.round(dailyDemand * 100) / 100,
      daysUntilStockout,
      stockoutDate,
      stockoutTimeEstimate,
      isUrgent,
      riskLevel,
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ReorderEngine
// ─────────────────────────────────────────────────────────────────────────────

export class ReorderEngine {
  /**
   * Calculate recommended reorder quantity.
   *
   * Reorder formula (conservative, for a small merchant):
   *   target = forwardDays * forecastDailyDemand + safetyStock
   *   reorder = target - currentStock
   *   rounding: snap to nearest standard purchase unit
   *
   */
  static calculate(
    stockout: StockoutPrediction,
    demand: ProductDemandIntel,
    product: SakshamProduct,
    currentStock: number,
  ): ReorderRecommendation {
    const forwardDays = 7;
    const forecastDailyDemand = demand.avgDailyDemand;
    const safetyStock = product.safetyStockDays * forecastDailyDemand;

    const target = forwardDays * forecastDailyDemand + safetyStock;
    const rawReorder = Math.max(0, target - currentStock);

    // Snap to nearest standard reorder unit (round up)
    const units = product.reorderUnit;
    const recommendedQuantity =
      units > 0
        ? Math.ceil(rawReorder / units) * units
        : Math.ceil(rawReorder);

    const currentSupplierPrice = product.purchasePriceNew;
    const estimatedCost =
      Math.round(recommendedQuantity * currentSupplierPrice * 100) / 100;

    const daysOfStockProvided =
      forecastDailyDemand > 0
        ? Math.round((recommendedQuantity / forecastDailyDemand) * 10) / 10
        : 0;

    const priority: ReorderRecommendation['priority'] =
      stockout.riskLevel === 'critical' || stockout.riskLevel === 'high'
        ? 'urgent'
        : stockout.riskLevel === 'medium'
        ? 'soon'
        : 'routine';

    const basis = [
      `7-day forecast demand: ${forecastDailyDemand} ${product.unit}/day × 7 = ${(forecastDailyDemand * 7).toFixed(2)} ${product.unit}`,
      `Safety stock: ${product.safetyStockDays} days × ${forecastDailyDemand} = ${safetyStock.toFixed(2)} ${product.unit}`,
      `Current stock: ${currentStock} ${product.unit}`,
      `Net requirement: ${rawReorder.toFixed(2)} ${product.unit}`,
      `Rounded to standard order: ${recommendedQuantity} ${product.unit}`,
    ].join(' | ');

    return {
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      recommendedQuantity,
      currentSupplierPrice,
      estimatedCost,
      supplierName: product.supplierName,
      basis,
      daysOfStockProvided,
      priority,
      stockoutPrediction: stockout,
      demandIntel: demand,
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// MarginEngine
// ─────────────────────────────────────────────────────────────────────────────

export function grossMargin(selling: number, cost: number): number {
  return selling > 0 && cost > 0 ? Math.round(((selling - cost) / selling) * 1000) / 10 : 0;
}

export class MarginEngine {
  /**
   * Calculate margin intelligence.
   *
   * margin = (sellingPrice - purchasePrice) / sellingPrice * 100
   *
   */
  static calculate(
    product: SakshamProduct,
    priceHistory: SupplierPriceRecord[],
  ): MarginIntel {
    const productHistory = priceHistory
      .filter((p) => p.productId === product.id)
      .sort((a, b) => a.date.localeCompare(b.date));

    const currentMarginPercent = grossMargin(product.sellingPrice, product.purchasePriceNew);
    const previousMarginPercent =
      product.sellingPrice > 0 && product.purchasePriceOld !== product.purchasePriceNew
        ? grossMargin(product.sellingPrice, product.purchasePriceOld)
        : null;

    const marginChange =
      previousMarginPercent !== null
        ? Math.round((currentMarginPercent - previousMarginPercent) * 100) / 100
        : null;

    const marginTrend: MarginIntel['marginTrend'] =
      marginChange === null
        ? 'stable'
        : marginChange > 0.5
        ? 'improving'
        : marginChange < -0.5
        ? 'declining'
        : 'stable';

    // Find when the price changed (most recent price change date)
    const sameSupplier = productHistory.filter(entry => entry.supplierName.toLowerCase() === product.supplierName.toLowerCase());
    let priceChanged: SupplierPriceRecord | undefined;
    if (product.purchasePriceNew !== product.purchasePriceOld) {
      for (const record of sameSupplier.reverse()) {
        if (record.pricePerUnit !== product.purchasePriceNew) break;
        priceChanged = record;
      }
    }

    return {
      productId: product.id,
      productName: product.name,
      sellingPrice: product.sellingPrice,
      currentPurchasePrice: product.purchasePriceNew,
      previousPurchasePrice:
        product.purchasePriceOld !== product.purchasePriceNew
          ? product.purchasePriceOld
          : null,
      currentMarginPercent,
      previousMarginPercent,
      marginChange,
      marginTrend,
      supplierName: product.supplierName,
      priceChangeDate: priceChanged?.date ?? null,
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// WorkingCapitalEngine
// ─────────────────────────────────────────────────────────────────────────────

export class WorkingCapitalEngine {
  /**
   * Estimate total working capital required for a set of reorder recommendations.
   */
  static estimate(
    recommendations: ReorderRecommendation[],
  ): WorkingCapitalEstimate {
    const urgentRecs = recommendations.filter(
      (r) => r.priority === 'urgent' || r.priority === 'soon',
    );

    const breakdownByProduct = urgentRecs.map((r) => ({
      productId: r.productId,
      productName: r.productName,
      quantity: r.recommendedQuantity,
      unit: r.unit,
      pricePerUnit: r.currentSupplierPrice,
      totalCost: r.estimatedCost,
    }));

    const totalRequired = breakdownByProduct.reduce(
      (s, p) => s + p.totalCost,
      0,
    );

    // Weighted average days of coverage
    const coversDays =
      urgentRecs.length > 0
        ? Math.round(
            urgentRecs.reduce((s, r) => s + r.daysOfStockProvided, 0) /
              urgentRecs.length,
          )
        : 0;

    return {
      totalRequired: Math.round(totalRequired * 100) / 100,
      breakdownByProduct,
      coversDays,
      computedAt: new Date().toISOString(),
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Top-level runner — analyses all products and returns ranked recommendations
// ─────────────────────────────────────────────────────────────────────────────

export interface ProductAnalysis {
  product: SakshamProduct;
  demand: ProductDemandIntel;
  inventory: InventoryIntel;
  stockout: StockoutPrediction;
  recommendation: ReorderRecommendation;
  margin: MarginIntel;
  /** Missing purchase records leave stock unknown even when demand is measurable. */
  stockKnown: boolean;
  invoices: SupplierInvoiceType[];
}

/**
 * Run the full Economic Engine for a product given its demand history.
 */
export function analyseProduct(
  product: SakshamProduct,
  demandHistory: DailyDemandPoint[],
  currentStock: number,
  priceHistory: SupplierPriceRecord[],
  referenceTime?: Date,
  invoices: SupplierInvoiceType[] = [],
  stockKnown = true,
): ProductAnalysis {
  const demand = DemandEngine.calculate(demandHistory, product);
  const trackedDemand = stockKnown ? demand : DemandEngine.insufficientData(product);
  const inventory = InventoryEngine.calculate(currentStock, product, trackedDemand);
  const stockout = StockoutPredictor.predict(inventory, trackedDemand, product, referenceTime);
  const recommendation = ReorderEngine.calculate(stockout, trackedDemand, product, currentStock);
  const margin = MarginEngine.calculate(product, priceHistory);

  return { product, demand, inventory, stockout, recommendation, margin, stockKnown, invoices };
}

/**
 * Build Economic Memory entries from current product analyses.
 * These answer: "What changed in this business?"
 */
export function buildEconomicMemory(
  analyses: ProductAnalysis[],
  revenueGrowthPercent: number,
  paymentCollectionChange: number,
): EconomicMemoryEntry[] {
  const entries: EconomicMemoryEntry[] = [];
  const today = new Date();
  const now = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  // Revenue change
  if (Math.abs(revenueGrowthPercent) > 1) {
    entries.push({
      id: 'mem-revenue',
      type: 'revenue_change',
      headline: `Revenue ${revenueGrowthPercent > 0 ? '↑' : '↓'}${Math.abs(revenueGrowthPercent)}%`,
      beforeValue: 'Previous 7 days',
      afterValue: `${revenueGrowthPercent > 0 ? '+' : ''}${revenueGrowthPercent}%`,
      changePercent: revenueGrowthPercent,
      date: now,
      evidence: ['14-day transaction history'],
      significance: Math.abs(revenueGrowthPercent) > 20 ? 'high' : 'medium',
    });
  }

  // Payment collection change
  if (Math.abs(paymentCollectionChange) > 0) {
    entries.push({
      id: 'mem-payment',
      type: 'payment_change',
      headline: `Payment collection ${paymentCollectionChange > 0 ? '↑' : '↓'}${Math.abs(paymentCollectionChange)}pp`,
      beforeValue: 'Previous period',
      afterValue: `${paymentCollectionChange > 0 ? '+' : ''}${paymentCollectionChange} percentage points`,
      changePercent: paymentCollectionChange,
      date: now,
      evidence: ['Payment records', 'Transaction matching'],
      significance: 'medium',
    });
  }

  // Per-product entries
  for (const analysis of analyses) {
    const { product, demand, margin, stockout } = analysis;

    // Demand change
    if (Math.abs(demand.demandTrendPercent) > 5) {
      entries.push({
        id: `mem-demand-${product.id}`,
        type: 'demand_change',
        productId: product.id,
        productName: product.name,
        headline: `${product.name} demand ${demand.demandTrendPercent > 0 ? '↑' : '↓'}${Math.abs(demand.demandTrendPercent)}%`,
        beforeValue: `${demand.week1AvgDemand} ${product.unit}/day`,
        afterValue: `${demand.week2AvgDemand} ${product.unit}/day`,
        changePercent: demand.demandTrendPercent,
        date: now,
        evidence: [`${demand.period} days sales data`],
        significance: Math.abs(demand.demandTrendPercent) > 20 ? 'high' : 'medium',
      });
    }

    // Supplier price change
    if (margin.previousPurchasePrice !== null && margin.previousPurchasePrice > 0) {
      const priceChange =
        ((margin.currentPurchasePrice - margin.previousPurchasePrice) /
          margin.previousPurchasePrice) *
        100;
      entries.push({
        id: `mem-price-${product.id}`,
        type: 'supplier_price_change',
        productId: product.id,
        productName: product.name,
        headline: `${product.name} cost ${priceChange > 0 ? 'rose' : 'fell'} at ${product.supplierName}`,
        beforeValue: `₹${margin.previousPurchasePrice}/${product.unit}`,
        afterValue: `₹${margin.currentPurchasePrice}/${product.unit}`,
        changePercent: Math.round(priceChange * 10) / 10,
        date: margin.priceChangeDate ?? now,
        evidence: ['Supplier invoice', `Invoice from ${margin.priceChangeDate ?? 'recent invoice'}`],
        significance: Math.abs(priceChange) > 5 ? 'high' : 'medium',
      });
    }

    // Margin change
    if (margin.marginChange !== null && Math.abs(margin.marginChange) > 0.5) {
      entries.push({
        id: `mem-margin-${product.id}`,
        type: 'margin_change',
        productId: product.id,
        productName: product.name,
        headline: `${product.name} margin ${margin.marginChange > 0 ? 'improved' : 'fell'} ${Math.abs(margin.marginChange).toFixed(1)}pp`,
        beforeValue: `${margin.previousMarginPercent?.toFixed(1)}%`,
        afterValue: `${margin.currentMarginPercent.toFixed(1)}%`,
        changePercent: margin.marginChange,
        date: margin.priceChangeDate ?? now,
        evidence: ['Selling price', 'Supplier invoice (new purchase price)'],
        significance: Math.abs(margin.marginChange) > 2 ? 'high' : 'medium',
      });
    }

    // Stockout risk (only if urgent)
    if (stockout.isUrgent) {
      entries.push({
        id: `mem-stockout-${product.id}`,
        type: 'stockout_risk',
        productId: product.id,
        productName: product.name,
        headline: stockout.currentStock === 0
          ? `${product.name} is out of stock`
          : `${product.name} may run out ${stockout.stockoutTimeEstimate.toLowerCase()}`,
        beforeValue: `${stockout.currentStock} ${product.unit}`,
        afterValue: `0 ${product.unit}`,
        date: now,
        evidence: [`${stockout.currentStock} ${product.unit} in stock`, `${stockout.dailyDemand} ${product.unit}/day demand`],
        significance: stockout.riskLevel === 'critical' ? 'high' : 'medium',
      });
    }
  }

  // Sort by significance and recency
  const significanceOrder = { high: 0, medium: 1, low: 2 };
  return entries.sort(
    (a, b) =>
      significanceOrder[a.significance] - significanceOrder[b.significance],
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ScenarioEngine (What-If Simulator)
// ─────────────────────────────────────────────────────────────────────────────

export interface ScenarioResult {
  scenarioQuantity: number;
  purchaseCost: number;
  projectedStock: number;
  coverageDays: number;
  stockoutRisk: StockoutPrediction['riskLevel'];
  safetyBufferSatisfied: boolean;
  workingCapitalImpact: number;
  isRecommended: boolean;
}

export class ScenarioEngine {
  /**
   * Evaluate a "What-If" purchase scenario against the actual recommendation.
   * Deterministic, pure function. Does not mutate business state.
   */
  static simulatePurchaseScenario(
    product: SakshamProduct,
    inventory: InventoryIntel,
    demand: ProductDemandIntel,
    recommendation: ReorderRecommendation,
    scenarioQuantity: number,
  ): ScenarioResult {
    const currentStock = inventory.currentStock;
    const projectedStock = currentStock + scenarioQuantity;
    const dailyDemand = demand.avgDailyDemand;

    const purchaseCost = Math.round(scenarioQuantity * recommendation.currentSupplierPrice * 100) / 100;
    
    const coverageDays = dailyDemand > 0
      ? Math.round((projectedStock / dailyDemand) * 10) / 10
      : 999;
      
    // Re-evaluate stockout risk with new projected stock
    const daysUntilStockout = dailyDemand > 0 ? projectedStock / dailyDemand : 999;
    const stockoutRisk: StockoutPrediction['riskLevel'] =
      daysUntilStockout < 1
        ? 'critical'
        : daysUntilStockout <= product.safetyStockDays
        ? 'high'
        : daysUntilStockout < product.safetyStockDays * 2
        ? 'medium'
        : 'low';
        
    const safetyBufferSatisfied = daysUntilStockout > product.safetyStockDays;
    
    const workingCapitalImpact = purchaseCost;
    
    // Exact match is "recommended", over-ordering is also considered fulfilling the requirement but not strictly the optimal recommendation.
    const isRecommended = scenarioQuantity === recommendation.recommendedQuantity;

    return {
      scenarioQuantity,
      purchaseCost,
      projectedStock: Math.round(projectedStock * 100) / 100,
      coverageDays,
      stockoutRisk,
      safetyBufferSatisfied,
      workingCapitalImpact,
      isRecommended
    };
  }
}
