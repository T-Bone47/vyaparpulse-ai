import { inShowcase, DemoGuide } from './DemoGuide';
import { Pilot } from './pages/Pilot';
import React from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';

import { AppProvider, useApp } from './contexts/AppContext';
import { BottomNav } from './components/shell/BottomNav';
import { Verify } from './pages/Verify';
import { PartnerReview } from './pages/PartnerReview';
import { BeforePay } from './pages/BeforePay';
import { native, vigil, prepareShare, type SharedItem } from './services/recognition';
import { SyncStatus } from './components/shell/SyncStatus';
import { PageTransition } from './components/shell/PageTransition';

import { Home } from './pages/Home';
import { RecordSale } from './pages/RecordSale';
import { Ledger } from './pages/Ledger';
import { PaymentActivity } from './pages/PaymentActivity';
import { PaymentReview } from './pages/PaymentReview';
import { Customers } from './pages/Customers';
import { CustomerDetail } from './pages/CustomerDetail';
import { Insights } from './pages/Insights';
import { Forecast } from './pages/Forecast';
import { FinancialProfile } from './pages/FinancialProfile';
// SAKSHAM pages
import { Recommendation } from './pages/Recommendation';
import { WhyEvidence } from './pages/WhyEvidence';
import { EconomicMemory } from './pages/EconomicMemory';
import { AskSaksham } from './pages/AskSaksham';
import { ScanEvidence } from './pages/ScanEvidence';

type DataState = 'ready' | 'loading' | 'empty' | 'error';

interface AppProps {
  /** Which data condition the whole app renders in. */
  dataState?: DataState;
  /** Offline-first: sales keep saving on the device. */
  offline?: boolean;
}

export function App({ dataState = 'ready', offline = false }: AppProps) {
  const [demo, setDemo] = React.useState(inShowcase);
  const [share, setShare] = React.useState<SharedItem>();
  return (
    <BrowserRouter basename={inShowcase ? '/demo' : '/'}>
      <AppProvider
        key={String(demo)}
        mode={demo ? 'demo' : 'live'}
        switchMode={() => (inShowcase ? window.location.assign('/') : setDemo(!demo))}
        dataState={dataState}
        offline={offline}
      >
        <Shell share={share} setShare={setShare} />
      </AppProvider>
    </BrowserRouter>
  );
}

function Shell({ share, setShare }: { share?: SharedItem; setShare: (s?: SharedItem) => void }) {
  const location = useLocation();
  const { loading, storageError, reload, mode, switchMode } = useApp();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (!native || loading || storageError) return;
    let active = true;
    const receive = async () => {
      if (!active) return;
      const pending = await vigil
        .takeShare()
        .catch(() => ({ text: undefined, error: 'Cannot read shared image.' }));
      if (!active || (!pending.text && !pending.error)) return;
      const prepared = prepareShare(pending);
      setShare(prepared);
      if (mode === 'demo') switchMode();
      navigate('bill' in prepared ? '/import' : prepared.signals ? '/protect' : '/verify');
    };
    const subscription = vigil.addListener('shareReady', receive);
    void receive();
    return () => {
      active = false;
      void subscription.then((s) => s.remove());
    };
  }, [loading, storageError, mode]);
  React.useEffect(() => {
    if (
      location.pathname !== '/verify' &&
      location.pathname !== '/protect' &&
      location.pathname !== '/import'
    )
      setShare(undefined);
  }, [location.pathname]);

  React.useEffect(() => {
    if (!native) return;
    const back = (event: Event) => {
      if (event.defaultPrevented || location.pathname === '/') return;
      event.preventDefault();
      if (window.history.state?.idx > 0) navigate(-1);
      else navigate('/', { replace: true });
    };
    window.addEventListener('vigilBack', back);
    return () => window.removeEventListener('vigilBack', back);
  }, [location.pathname, navigate]);

  const scrollRef = React.useRef<HTMLElement | null>(null);

  // Each screen should start at the top, like a native app.
  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  if (loading)
    return (
      <p role="status" className="p-6">
        Opening vigil.
      </p>
    );
  if (storageError)
    return (
      <section className="p-6">
        Device storage unavailable.{' '}
        <button className="v-secondary" onClick={reload}>
          Retry
        </button>
      </section>
    );
  return (
    <div className="flex min-h-screen w-full justify-center bg-vp-surface-2">
      {inShowcase && <DemoGuide />}
      <div className="v-shell flex h-[100dvh] w-full max-w-[480px] flex-col overflow-hidden bg-vp-bg font-sans text-vp-ink">
        <SyncStatus />
        <main ref={scrollRef} className="vp-scroll relative flex-1 overflow-y-auto">
          <PageTransition key={inShowcase ? location.key : location.pathname}>
            <Routes location={location}>
              <Route
                path="/protect"
                element={<BeforePay share={share} clearShare={() => setShare(undefined)} />}
              />
              <Route path="/" element={<Home />} />
              <Route path="/pilot" element={<Pilot />} />
              <Route path="/import" element={<PartnerReview bill={share?.bill} />} />
              <Route
                path="/verify"
                element={
                  <Verify
                    reviewRequest={(text) => {
                      setShare(prepareShare({ text, message: true }));
                      navigate('/protect');
                    }}
                    share={share}
                    clearShare={() => setShare(undefined)}
                  />
                }
              />
              <Route path="/sell" element={<RecordSale />} />
              <Route path="/ledger" element={<Ledger />} />
              <Route path="/payments" element={<PaymentActivity />} />
              <Route path="/payments/:id" element={<PaymentReview />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/customers/:id" element={<CustomerDetail />} />
              <Route path="/insights" element={<Insights />} />
              <Route path="/forecast" element={<Forecast />} />
              <Route path="/profile" element={<FinancialProfile />} />
              {/* SAKSHAM routes */}
              <Route path="/recommendation/:productId" element={<Recommendation />} />
              <Route path="/why/:productId" element={<WhyEvidence />} />
              <Route path="/memory" element={<EconomicMemory />} />
              <Route path="/ask" element={<AskSaksham />} />
              <Route path="/scan" element={<ScanEvidence />} />
              <Route path="*" element={<Home />} />
            </Routes>
          </PageTransition>
        </main>
        <BottomNav />
      </div>
    </div>
  );
}
