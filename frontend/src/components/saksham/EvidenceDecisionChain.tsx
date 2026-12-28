import { motion } from 'framer-motion';
import { Camera, AlertTriangle, Activity, CornerDownRight } from 'lucide-react';
import type { ReorderRecommendation, MarginIntel, ProductDemandIntel, InventoryIntel, StockoutPrediction } from '../../types';

interface EvidenceDecisionChainProps {
  evidenceType: 'supplier_invoice' | 'transaction_history';
  evidenceLabel: string;
  demand: ProductDemandIntel;
  margin: MarginIntel;
  inventory: InventoryIntel;
  stockout: StockoutPrediction;
  recommendation: ReorderRecommendation;
  compact?: boolean;
}

export function EvidenceDecisionChain({
  evidenceType,
  evidenceLabel,
  demand,
  margin,
  inventory,
  stockout,
  recommendation,
  compact = false,
}: EvidenceDecisionChainProps) {
  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.15 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, x: -10 },
    show: { opacity: 1, x: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } },
  };

  return (
    <motion.div
      className="flex flex-col w-full px-5 relative"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >
      {/* Background connector line */}
      <div className="absolute left-[38px] top-6 bottom-16 w-0.5 bg-vp-line/50 z-0" />

      {/* 1. BUSINESS EVIDENCE */}
      {!compact && (
        <motion.div variants={itemVariants} className="w-full relative z-10 mb-6 flex gap-4">
          <div className="w-10 h-10 rounded-full bg-vp-surface border-2 border-vp-line flex items-center justify-center shrink-0 shadow-sm mt-1">
             {evidenceType === 'supplier_invoice' ? <Camera size={18} className="text-vp-ink-2" /> : <Activity size={18} className="text-vp-ink-2" />}
          </div>
          <div className="flex-1 bg-vp-surface border border-vp-line/50 rounded-2xl p-4 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-widest text-vp-ink-3 mb-1">Business Evidence</p>
            <p className="font-bold text-vp-ink text-base mb-0.5">{evidenceType === 'supplier_invoice' ? 'Supplier Invoice' : 'Transaction History'}</p>
            <p className="text-vp-ink-2 text-sm">{evidenceLabel}</p>
          </div>
        </motion.div>
      )}

      {/* 2. ECONOMIC MEMORY */}
      {!compact && (
        <motion.div variants={itemVariants} className="w-full relative z-10 mb-6 flex gap-4">
          <div className="w-10 h-10 rounded-full bg-vp-surface border-2 border-[var(--sk-memory-line)] flex items-center justify-center shrink-0 shadow-sm mt-1">
             <div className="w-2.5 h-2.5 rounded-full bg-[var(--sk-memory)]" />
          </div>
          <div className="flex-1 bg-vp-surface border border-[var(--sk-memory-line)] rounded-2xl p-4 shadow-sm">
             <p className="text-[10px] font-bold uppercase tracking-widest text-vp-ink-3 mb-1" style={{ color: 'var(--sk-memory)' }}>Economic Memory</p>
             <p className="font-bold text-vp-ink text-base mb-3">Price & Demand Change</p>
             <div className="space-y-2">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-vp-ink-2">Purchase price</span>
                  <span className="font-bold text-vp-ink">{margin.previousPurchasePrice && `₹${margin.previousPurchasePrice} → `}₹{margin.currentPurchasePrice}</span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-vp-ink-2">Demand trend</span>
                  <span className="font-bold" style={{ color: demand.demandTrendPercent > 0 ? 'var(--sk-demand-up)' : 'var(--vp-ink)' }}>
                    {demand.week1AvgDemand ? `${demand.demandTrendPercent}%` : 'Pending'}
                  </span>
                </div>
             </div>
          </div>
        </motion.div>
      )}

      {/* 3. RISK */}
      <motion.div variants={itemVariants} className="w-full relative z-10 mb-6 flex gap-4">
          <div className="w-10 h-10 rounded-full bg-vp-surface border-2 border-[var(--sk-alert-line)] flex items-center justify-center shrink-0 shadow-sm mt-1">
             <AlertTriangle size={16} style={{ color: 'var(--sk-alert)' }} />
          </div>
          <div className="flex-1 bg-vp-surface border border-[var(--sk-alert-line)] rounded-2xl p-4 shadow-sm">
             <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--sk-alert)] mb-1">Stock coverage</p>
             <p className="font-bold text-vp-ink text-base mb-2">Stockout Risk: {stockout.riskLevel.toUpperCase()}</p>
             <div className="flex items-end justify-between">
                <div>
                   <p className="text-xs text-vp-ink-3 mb-0.5 font-medium">Estimated stockout</p>
                   <p className="font-bold text-vp-ink">~{stockout.daysUntilStockout.toFixed(1)} days</p>
                </div>
                <div className="text-right">
                   <p className="text-xs text-vp-ink-3 mb-0.5 font-medium">Current stock</p>
                   <p className="font-bold text-vp-ink">{inventory.currentStock} {recommendation.unit}</p>
                </div>
             </div>
          </div>
      </motion.div>

      {/* 4. RECOMMENDATION */}
      <motion.div variants={itemVariants} className="w-full relative z-10 mb-2 flex gap-4">
          <div className="w-10 h-10 flex flex-col items-center justify-start shrink-0 relative">
             <div className="absolute top-0 bottom-1/2 left-1/2 w-0.5 bg-vp-line/50 -translate-x-1/2" />
             <div className="w-10 h-10 bg-[var(--vp-brand)] rounded-full flex items-center justify-center relative z-10 text-white shadow-md">
                <CornerDownRight size={20} />
             </div>
          </div>
          <div className="flex-1 bg-[var(--vp-brand)] text-white rounded-2xl p-5 shadow-lg shadow-[var(--vp-brand)]/20 flex flex-col justify-center">
            <p className="text-[10px] font-bold opacity-80 uppercase tracking-widest mb-1">Recommendation</p>
            <p className="text-2xl font-black leading-tight">{recommendation.priority === 'routine' ? 'No urgent reorder' : `Buy ${recommendation.recommendedQuantity} ${recommendation.unit}`}</p>
          </div>
      </motion.div>

    </motion.div>
  );
}
