import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ScanLine, MessageCircle, TrendingDown, Package, DollarSign, Activity, ChevronRight, CheckCircle2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export function EconomicMemory() {
  const navigate = useNavigate();
  const { economicMemory, topRecommendation, sakshamAnalyses } = useApp();

  const getIcon = (type: string) => {
    switch(type) {
      case 'demand_change': return <Activity size={16} className="text-[var(--sk-demand-up)]" />;
      case 'supplier_price_change': return <DollarSign size={16} className="text-[var(--sk-alert)]" />;
      case 'margin_change': return <TrendingDown size={16} className="text-[var(--sk-demand-down)]" />;
      case 'stockout_risk': return <Package size={16} className="text-[var(--sk-alert)]" />;
      default: return <Activity size={16} className="text-[var(--sk-memory)]" />;
    }
  };

  const getColor = (type: string) => {
    switch(type) {
      case 'demand_change': return 'var(--sk-demand-up)';
      case 'supplier_price_change': return 'var(--sk-alert)';
      case 'margin_change': return 'var(--sk-demand-down)';
      case 'stockout_risk': return 'var(--sk-alert)';
      default: return 'var(--sk-memory)';
    }
  };

  // Group events
  const groups = [
    { id: 'demand', label: 'DEMAND', entries: economicMemory.filter(e => e.type === 'demand_change' || e.type === 'revenue_change' || e.type === 'payment_change') },
    { id: 'supplier', label: 'SUPPLIER', entries: economicMemory.filter(e => e.type === 'supplier_price_change') },
    { id: 'inventory', label: 'INVENTORY', entries: economicMemory.filter(e => e.type === 'stockout_risk') },
    { id: 'margin', label: 'MARGIN', entries: economicMemory.filter(e => e.type === 'margin_change') }
  ].filter(g => g.entries.length > 0);

  return (
    <motion.div
      className="flex flex-col h-full overflow-y-auto bg-vp-bg"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
    >
      {/* Header */}
      <div className="sticky top-0 z-10 bg-vp-surface border-b border-vp-line px-4 pt-safe-top">
        <div className="flex items-center gap-3 h-14">
          <button aria-label="Back" onClick={() => navigate(-1)} className="p-1.5 -ml-1.5 rounded-lg text-vp-ink-2 active:scale-95">
            <ArrowLeft size={22} />
          </button>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-vp-ink-3">SAKSHAM</p>
            <h1 className="text-base font-bold text-vp-ink leading-tight">Economic Memory</h1>
          </div>
        </div>
      </div>

      <div className="px-4 py-5 pb-10 space-y-6">

        <div className="grid grid-cols-2 gap-3 text-sm font-semibold">
          <button className="bg-vp-brand text-white rounded-xl py-3 flex items-center justify-center gap-2" onClick={() => navigate('/scan')}><ScanLine size={18} />Add invoice</button>
          <button className="bg-vp-surface rounded-xl border border-vp-line py-3 flex items-center justify-center gap-2 text-vp-ink" onClick={() => navigate('/ask')}><MessageCircle size={18} />Ask Saksham</button>
        </div>
        {!!sakshamAnalyses.length && (
          <section className="space-y-2">
            <h2 className="font-bold text-vp-ink">Products</h2>
            <p className="text-xs text-vp-ink-2">Estimated stock uses recorded purchases and sales. Daily averages include up to 14 days.</p>
            <div className="bg-vp-surface border border-vp-line rounded-2xl divide-y divide-vp-line">
              {sakshamAnalyses.map(({ product, demand, recommendation, stockKnown }) => (
                <button key={product.id} className="flex w-full gap-2 px-4 py-3 text-left items-center text-vp-ink"
                  onClick={() => navigate(!stockKnown ? '/scan' : !demand.avgDailyDemand ? '/sell'
                    : recommendation.priority === 'routine' ? `/why/${product.id}` : `/recommendation/${product.id}`)}>
                  <span className="flex-1 min-w-0 break-words">
                    <strong className="text-sm">{product.name}</strong>
                    <span className="block text-xs text-vp-ink-2">{demand.avgDailyDemand ? `${demand.avgDailyDemand} ${product.unit}/day` : 'Record a sale'}</span>
                  </span>
                  <span className="text-sm text-right">{stockKnown ? `${product.currentStock} ${product.unit} left` : 'Add invoice'}</span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
          </section>
        )}

        {groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-center">
            <Activity size={40} className="text-vp-ink-3" />
            <p className="text-vp-ink-2 font-medium">{sakshamAnalyses.length ? 'No price or demand changes to compare yet.' : 'Add a purchase and record a matching sale to track stock and margins.'}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map((group, groupIdx) => (
              <motion.div 
                key={group.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + groupIdx * 0.05 }}
              >
                <h2 className="text-[11px] font-bold uppercase tracking-[0.15em] text-vp-ink-3 mb-3 pl-1">
                  {group.label}
                </h2>
                <div className="space-y-3">
                  {group.entries.map((entry) => (
                    <div key={entry.id} className="bg-vp-surface rounded-2xl border border-vp-line overflow-hidden p-4 shadow-sm">
                      <div className="flex items-start gap-3 mb-3">
                        <div className="mt-0.5">
                          {getIcon(entry.type)}
                        </div>
                        <div className="flex-1">
                          <p className="font-bold text-vp-ink text-[15px] leading-snug">{entry.headline}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 py-3 border-y border-vp-line mb-3">
                        <div className="flex-1">
                          <p className="text-[10px] text-vp-ink-3 uppercase font-semibold mb-1">{entry.type === 'stockout_risk' ? 'Current' : 'Previous'}</p>
                          <p className="font-bold text-vp-ink text-sm">{entry.beforeValue}</p>
                        </div>
                        <div className="text-vp-ink-3">→</div>
                        <div className="flex-1">
                          <p className="text-[10px] text-vp-ink-3 uppercase font-semibold mb-1">{entry.type === 'stockout_risk' ? 'Projected' : 'New'}</p>
                          <p className="font-bold text-sm" style={{ color: getColor(entry.type) }}>{entry.afterValue}</p>
                        </div>
                      </div>

                      {entry.evidence.length > 0 && (
                        <div>
                          <p className="text-[10px] text-vp-ink-3 uppercase font-semibold mb-1.5">Source Evidence</p>
                          <div className="flex flex-wrap gap-1.5">
                            {entry.evidence.map((e, idx) => (
                              <div key={idx} className="flex items-center gap-1 text-[10px] bg-vp-surface-2 text-vp-ink-2 font-medium px-2 py-1 rounded-md">
                                <CheckCircle2 size={10} className="text-vp-ink-3" />
                                {e}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {/* CTA — if there's a recommendation */}
        {topRecommendation && (
          <motion.button
            onClick={() => navigate(`/recommendation/${topRecommendation.productId}`)}
            className="w-full flex items-center justify-between px-5 py-4 rounded-2xl font-bold text-base mt-6 shadow-sm"
            style={{
              background: 'var(--vp-brand)',
              color: 'white',
            }}
            whileTap={{ scale: 0.98 }}
          >
            <span>See recommendation</span>
            <ChevronRight size={18} />
          </motion.button>
        )}
      </div>
    </motion.div>
  );
}
