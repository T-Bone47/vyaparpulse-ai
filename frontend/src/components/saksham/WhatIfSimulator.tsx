import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, AlertTriangle, Info, ArrowRight } from 'lucide-react';
import { ScenarioEngine } from '../../engine/economicEngine';
import type { SakshamProduct, InventoryIntel, ProductDemandIntel, ReorderRecommendation } from '../../types';
import { formatRupees } from '../../utils/format';

interface WhatIfSimulatorProps {
  product: SakshamProduct;
  inventory: InventoryIntel;
  demand: ProductDemandIntel;
  recommendation: ReorderRecommendation;
}

export function WhatIfSimulator({
  product,
  inventory,
  demand,
  recommendation,
}: WhatIfSimulatorProps) {
  const [selectedQty, setSelectedQty] = useState<number>(recommendation.recommendedQuantity);

  const scenario = ScenarioEngine.simulatePurchaseScenario(
    product,
    inventory,
    demand,
    recommendation,
    selectedQty
  );

  const options = [
    Math.max(1, Math.floor(recommendation.recommendedQuantity / 2)),
    recommendation.recommendedQuantity,
    Math.floor(recommendation.recommendedQuantity * 1.5),
    recommendation.recommendedQuantity * 2,
  ].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);

  return (
    <motion.section
      className="mt-6 pt-6 border-t border-vp-line/50"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.45 }}
    >
      <h3 className="text-[11px] font-bold uppercase tracking-[0.15em] text-vp-ink-3 mb-4">
        What if I buy...
      </h3>
      
      <div className="flex gap-2 overflow-x-auto pb-2 snap-x hide-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
        {options.map((qty) => (
          <button
            key={qty}
            onClick={() => setSelectedQty(qty)}
            className={`snap-center shrink-0 px-5 py-3 rounded-2xl text-sm font-bold border-2 transition-all flex items-center justify-center min-w-[80px] ${
              selectedQty === qty
                ? 'bg-vp-ink text-white border-vp-ink shadow-md scale-[1.02]'
                : 'bg-vp-surface text-vp-ink border-vp-line hover:border-vp-ink-2'
            }`}
          >
            {qty} {product.unit}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={selectedQty}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          transition={{ duration: 0.2 }}
          className="bg-vp-surface rounded-2xl p-5 border border-vp-line/50 shadow-sm mt-2"
        >
          {/* Data Grid */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <p className="text-[10px] text-vp-ink-3 font-bold mb-1 uppercase tracking-wider">Est. Cost</p>
              <p className="font-bold text-vp-ink text-lg">{formatRupees(scenario.purchaseCost)}</p>
            </div>
            <div>
              <p className="text-[10px] text-vp-ink-3 font-bold mb-1 uppercase tracking-wider">Coverage</p>
              <p className="font-bold text-vp-ink text-lg">~{scenario.coverageDays.toFixed(1)} days</p>
            </div>
            <div>
              <p className="text-[10px] text-vp-ink-3 font-bold mb-1 uppercase tracking-wider">Risk Level</p>
              <div className="flex items-center gap-1.5 mt-1">
                 {!scenario.safetyBufferSatisfied ? (
                    <><AlertTriangle size={14} className="text-[var(--sk-alert)]" /> <span className="text-sm font-bold text-[var(--sk-alert)] leading-none">AT RISK</span></>
                 ) : (
                    <><Check size={14} className="text-[var(--sk-demand-up)]" /> <span className="text-sm font-bold text-[var(--sk-demand-up)] leading-none">SAFE</span></>
                 )}
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-vp-line/50">
             {scenario.isRecommended ? (
                <div className="flex items-center gap-2">
                   <div className="w-1.5 h-1.5 rounded-full bg-[var(--sk-demand-up)]" />
                   <p className="text-sm font-bold text-vp-ink">SAKSHAM recommends {recommendation.recommendedQuantity} {product.unit}</p>
                </div>
             ) : (
                <div className="flex items-center gap-2">
                   <div className="w-1.5 h-1.5 rounded-full bg-vp-ink-3" />
                   <p className="text-sm text-vp-ink-2"><span className="font-semibold text-vp-ink">Note:</span> SAKSHAM recommends {recommendation.recommendedQuantity} {product.unit}</p>
                </div>
             )}
          </div>
        </motion.div>
      </AnimatePresence>
    </motion.section>
  );
}
