import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TrendingUp, DollarSign, Package, ChevronRight, AlertTriangle, ArrowRight } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatRupees } from '../utils/format';

export function Home() {
  const navigate = useNavigate();
  const { topAlert, topRecommendation, productIntel } = useApp();
  const alertDemand = topAlert ? productIntel.find(d => d.productId === topAlert.productId) : null;

  return (
    <div className="pb-8 bg-vp-bg min-h-screen">
      {/* HEADER */}
      <div className="pt-safe-top px-6 pb-6 bg-vp-surface border-b border-vp-line/50">
        <div className="pt-6">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-vp-ink-3 mb-1">SAKSHAM</p>
          <h1 className="text-3xl font-black text-vp-ink tracking-tight leading-none">Your Business,<br />Understood.</h1>
        </div>
      </div>

      <div className="px-5 pt-8 space-y-10">
        {topAlert && topRecommendation ? (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="space-y-6"
          >
            {/* PRIMARY ACTION CARD */}
            <section className="bg-[var(--vp-brand)] rounded-3xl p-6 shadow-lg shadow-[var(--vp-brand)]/25 relative overflow-hidden">
              {/* Decorative background element */}
              <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none transform translate-x-4 -translate-y-4">
                <Package size={120} />
              </div>
              
              <h2 className="text-white text-[11px] font-bold uppercase tracking-[0.2em] mb-3 opacity-90">
                What should I do?
              </h2>
              
              <div className="mb-6">
                <div className="flex items-end gap-2 mb-1">
                  <span className="text-white text-5xl font-black leading-none tracking-tight">BUY</span>
                  <span className="text-white text-5xl font-black leading-none">{topRecommendation.recommendedQuantity}</span>
                  <span className="text-white/90 text-2xl font-bold mb-1">{topRecommendation.unit}</span>
                </div>
                <p className="text-white text-xl font-bold tracking-tight mb-4">{topAlert.productName}</p>
                
                <div className="space-y-1">
                  <p className="text-white font-medium opacity-90 flex items-center gap-2">
                    {topRecommendation.supplierName}
                  </p>
                  <p className="text-white font-bold opacity-90">
                    {formatRupees(topRecommendation.estimatedCost)} <span className="font-normal opacity-80 text-sm">estimated</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 relative z-10">
                <button
                  onClick={() => navigate(`/recommendation/${topRecommendation.productId}`)}
                  className="w-full bg-white text-[var(--vp-brand)] font-bold text-lg py-4 rounded-2xl active:scale-[0.98] transition-transform shadow-sm flex items-center justify-center gap-2"
                >
                  Review Action <ArrowRight size={20} />
                </button>
              </div>
            </section>

            {/* SUPPORTING EVIDENCE (WHY) */}
            <section className="px-1">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.15em] text-vp-ink-3 mb-3">
                Supporting Information
              </h3>
              <div className="flex items-center justify-between bg-vp-surface border border-vp-line/50 rounded-2xl p-4 shadow-sm">
                <div className="text-center flex-1 border-r border-vp-line/50 last:border-0">
                  <p className="text-[10px] uppercase font-bold text-vp-ink-3 mb-1">Stock</p>
                  <p className="font-bold text-vp-ink">{topAlert.currentStock} {topAlert.unit}</p>
                </div>
                <div className="text-center flex-1 border-r border-vp-line/50 last:border-0 px-2">
                  <p className="text-[10px] uppercase font-bold text-vp-ink-3 mb-1">Coverage</p>
                  <p className="font-bold text-[var(--sk-alert)] flex items-center justify-center gap-1">
                    <AlertTriangle size={12} />
                    ~{(topAlert.currentStock / topAlert.dailyDemand).toFixed(1)}d
                  </p>
                </div>
                <div className="text-center flex-1">
                  <p className="text-[10px] uppercase font-bold text-vp-ink-3 mb-1">Demand</p>
                  <p className="font-bold text-[var(--sk-demand-up)] flex items-center justify-center gap-0.5">
                    <TrendingUp size={12} strokeWidth={3} />
                    {alertDemand ? Math.round(alertDemand.demandTrendPercent) : 0}%
                  </p>
                </div>
              </div>
              <button
                onClick={() => navigate(`/why/${topRecommendation.productId}`)}
                className="w-full mt-3 py-3 text-sm font-bold text-vp-ink-2 active:bg-vp-surface rounded-xl transition-colors"
              >
                Read full analysis
              </button>
            </section>

          </motion.div>
        ) : (
          <div className="text-center py-10 bg-vp-surface rounded-3xl border border-vp-line border-dashed">
            <Package size={32} className="mx-auto text-vp-ink-3 mb-3" />
            <p className="text-vp-ink-2 font-medium">No urgent recommendations right now.</p>
          </div>
        )}

        {/* BUSINESS PULSE */}
        <motion.section
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="pt-6 border-t border-vp-line"
        >
          <div className="mb-5">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.15em] text-vp-ink-3 mb-1">
              Business Pulse
            </h2>
            <p className="text-sm font-semibold text-vp-ink">3 things changed this week</p>
          </div>
          
          <div className="space-y-3">
            {/* Pulse Item 1: Demand */}
            <div className="bg-vp-surface rounded-2xl p-4 border border-vp-line/50 flex items-start gap-4">
              <div className="p-2.5 bg-[var(--sk-demand-up-soft)] rounded-xl text-[var(--sk-demand-up)] shrink-0">
                <TrendingUp size={20} />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--sk-demand-up)] mb-1">Demand</p>
                <p className="text-sm font-semibold text-vp-ink">Tea demand increased 31%.</p>
              </div>
            </div>
            
            {/* Pulse Item 2: Supplier Price */}
            <div className="bg-vp-surface rounded-2xl p-4 border border-vp-line/50 flex items-start gap-4">
              <div className="p-2.5 bg-orange-100 rounded-xl text-orange-600 shrink-0">
                <DollarSign size={20} />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-orange-600 mb-1">Supplier</p>
                <p className="text-sm font-semibold text-vp-ink">ABC Wholesale raised price:</p>
                <p className="text-sm text-vp-ink-2">₹286 → ₹306/kg</p>
              </div>
            </div>
            
            {/* Pulse Item 3: Inventory */}
            <div className="bg-vp-surface rounded-2xl p-4 border border-[var(--sk-alert-line)] flex items-start gap-4">
              <div className="p-2.5 bg-[var(--sk-alert-soft)] rounded-xl text-[var(--sk-alert)] shrink-0">
                <Package size={20} />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--sk-alert)] mb-1">Inventory</p>
                <p className="text-sm font-semibold text-vp-ink">Tea approaching stockout.</p>
              </div>
            </div>
          </div>
          
          <button
            onClick={() => navigate('/memory')}
            className="w-full mt-4 py-4 rounded-2xl border border-vp-line flex items-center justify-center gap-2 text-sm font-bold text-vp-ink active:bg-vp-surface transition-colors"
          >
            Open Economic Memory <ChevronRight size={18} />
          </button>
        </motion.section>
      </div>
    </div>
  );
}