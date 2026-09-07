import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, AlertTriangle, TrendingUp, Package, ChevronRight, Info } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { sakshamProducts, sakshamInventory, supplierPriceHistory, teaDailyHistory } from '../data/sakshamDemoData';
import { DemandEngine, analyseProduct } from '../engine/economicEngine';
import { formatRupees } from '../utils/format';

import { WhatIfSimulator } from '../components/saksham/WhatIfSimulator';

export function Recommendation() {
  const { productId } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const { topRecommendation } = useApp();

  const analysis = React.useMemo(() => {
    const product = sakshamProducts.find((p) => p.id === productId);
    if (!product) return null;
    const demandHistory = productId === 'tea'
      ? DemandEngine.fromTeaHistory(teaDailyHistory)
      : [];
    const stockSnap = sakshamInventory.find((s) => s.productId === productId);
    if (!stockSnap || demandHistory.length === 0) return null;
    return analyseProduct(product, demandHistory, stockSnap.quantity, supplierPriceHistory);
  }, [productId]);

  const product = analysis?.product;
  const rec = analysis?.recommendation ?? topRecommendation;
  const demand = analysis?.demand;
  const stockout = analysis?.stockout;
  const margin = analysis?.margin;
  const inventory = analysis?.inventory;

  if (!rec || !demand || !stockout || !product || !inventory) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center">
        <Package size={48} className="text-vp-ink-3" />
        <p className="text-vp-ink-2 font-medium">No recommendation available for this product.</p>
        <button onClick={() => navigate(-1)} className="text-vp-brand text-sm font-semibold">Go back</button>
      </div>
    );
  }

  const riskColor =
    stockout.riskLevel === 'critical' ? 'var(--sk-alert)' :
    stockout.riskLevel === 'high' ? '#d97706' : 'var(--vp-brand)';

  return (
    <motion.div
      className="flex flex-col h-full overflow-y-auto bg-vp-bg"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      {/* Header */}
      <div className="sticky top-0 z-10 bg-vp-surface border-b border-vp-line/50 px-4 pt-safe-top">
        <div className="flex items-center gap-3 h-14">
          <button
            onClick={() => navigate(-1)}
            className="p-2 -ml-2 rounded-xl text-vp-ink hover:bg-vp-bg active:scale-95 transition-all"
            aria-label="Back"
          >
            <ArrowLeft size={24} />
          </button>
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-vp-ink-3">SAKSHAM</p>
            <h1 className="text-lg font-black text-vp-ink leading-tight">Recommended Action</h1>
          </div>
        </div>
      </div>

      <div className="flex-1 px-5 py-6 space-y-8 pb-12">

        {/* PRIMARY RECOMMENDATION CARD */}
        <motion.div
          className="rounded-3xl overflow-hidden shadow-lg relative"
          style={{ background: riskColor }}
          initial={{ scale: 0.97, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.15, type: 'spring', stiffness: 300, damping: 25 }}
        >
          {/* Decorative background element */}
          <div className="absolute top-0 right-0 p-6 opacity-10 pointer-events-none transform translate-x-4 -translate-y-4">
            <Package size={100} />
          </div>

          <div className="px-6 pt-8 pb-6 relative z-10">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/90 mb-3">
              Recommended
            </p>
            <div className="mb-6">
              <div className="flex items-end gap-2 mb-1">
                <span className="text-white text-5xl font-black leading-none tracking-tight">BUY</span>
                <span className="text-white text-5xl font-black leading-none">{rec.recommendedQuantity}</span>
                <span className="text-white/90 text-2xl font-bold mb-1">{rec.unit}</span>
              </div>
              <h2 className="text-white text-xl font-bold tracking-tight mb-4">
                {rec.productName}
              </h2>
              
              <div className="space-y-1">
                <p className="text-white font-medium opacity-90 flex items-center gap-2">
                  {rec.supplierName}
                </p>
                <p className="text-white font-bold opacity-90">
                  {formatRupees(rec.estimatedCost)} <span className="font-normal opacity-80 text-sm">estimated</span>
                </p>
              </div>
            </div>
          </div>

          <div className="bg-black/15 p-4 flex items-center justify-between">
             <div className="flex items-center gap-2 text-white/90 font-medium text-sm">
                <AlertTriangle size={16} />
                <span>Covers next {rec.daysOfStockProvided} days</span>
             </div>
          </div>
        </motion.div>

        {/* WHY THIS MATTERS */}
        <motion.section
           initial={{ opacity: 0, y: 12 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ delay: 0.2 }}
        >
           <h3 className="text-[11px] font-bold uppercase tracking-[0.15em] text-vp-ink-3 mb-3">
             Why this matters
           </h3>
           <div className="bg-vp-surface rounded-2xl p-5 border border-vp-line/50 shadow-sm flex items-start gap-4">
              <div className="p-2.5 bg-[var(--sk-alert-soft)] rounded-xl text-[var(--sk-alert)] shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <p className="text-lg font-bold text-vp-ink leading-tight mb-2">
                  {stockout.isUrgent ? `Stock may run out in ~${(stockout.currentStock / demand.avgDailyDemand).toFixed(1)} days.` : `Stock is running low.`}
                </p>
                <div className="flex gap-6 mt-3">
                   <div>
                      <p className="text-xs text-vp-ink-3 font-semibold mb-0.5">Left</p>
                      <p className="font-bold text-vp-ink">{stockout.currentStock} {rec.unit}</p>
                   </div>
                   <div>
                      <p className="text-xs text-vp-ink-3 font-semibold mb-0.5">Velocity</p>
                      <p className="font-bold text-vp-ink flex items-center gap-1">
                         {demand.avgDailyDemand.toFixed(1)} {rec.unit}/day
                         {demand.demandTrendPercent > 0 && <TrendingUp size={12} className="text-[var(--sk-demand-up)]" />}
                      </p>
                   </div>
                </div>
              </div>
           </div>
        </motion.section>

        {/* WHAT-IF SIMULATOR */}
        <WhatIfSimulator 
          product={product}
          inventory={inventory}
          demand={demand}
          recommendation={rec}
        />

        {/* WHY BUTTON */}
        <motion.button
          onClick={() => navigate(`/why/${productId ?? 'tea'}`)}
          className="w-full flex items-center justify-between px-5 py-4 rounded-2xl border font-bold text-base active:scale-[0.98] transition-transform bg-vp-surface border-vp-line/50"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <div className="flex items-center gap-3">
            <Info size={20} className="text-vp-ink" />
            <span className="text-vp-ink">See Evidence & Decision Chain</span>
          </div>
          <ChevronRight size={18} className="text-vp-ink-3" />
        </motion.button>
      </div>
    </motion.div>
  );
}
