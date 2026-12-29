import { useState } from 'react';
import { AppBar } from '../components/shell/AppBar';
import { Button } from '../components/ui/Button';
import { useApp } from '../contexts/AppContext';
import { metrics } from '../services/pilot';

export function Pilot() {
  const { mode, pilot, configurePilot } = useApp();
  const [error, setError] = useState(false);
  const [clearing, setClearing] = useState(false);
  if (mode === 'demo') return <p className="p-4">Return to My shop to run a pilot.</p>;
  async function change(on: boolean, clear = false) {
    try {
      await configurePilot(on, clear);
      setError(false);
      setClearing(false);
    } catch {
      setError(true);
    }
  }
  return (
    <div className="pb-8">
      <AppBar title="Shop pilot" />
      <div className="m-4 space-y-4">
        <section className="v-panel space-y-3">
          <h2 className="font-bold text-lg">Observation mode · {pilot?.on ? 'On' : 'Off'}</h2>
          <p>
            Compare each result with your own bank app. During observation, an alert match leaves the
            bill pending. Only confirm manually after checking the credit.
          </p>
          <p className="text-sm text-vp-ink-2">
            Turn this on with the shop owner’s consent. This phone keeps counts by provider and time to
            match. Pilot counts include no payment amounts, messages, references or identities. Nothing
            is uploaded from this report.
          </p>
          <Button block onClick={() => change(!pilot?.on)}>
            {pilot?.on ? 'Stop observation' : 'Start observation'}
          </Button>
          {error && <p role="alert">Could not update the pilot. Check device storage.</p>}
        </section>
        <h2 className="text-lg font-bold">Local results</h2>
        <p className="text-sm text-vp-ink-2">
          Counts reflect individual checks, including retries. Timing starts at the first check for this
          bill and receipt. Other includes unknown sources.
        </p>
        {!Object.keys(pilot?.counts ?? {}).length ? (
          <p>No observations yet.</p>
        ) : (
          <>
            {Object.entries(pilot!.counts).map(([name, row]) => (
              <section key={name} className="v-panel space-y-2">
                <h3 className="font-bold">{name}</h3>
                {row.falseMatch ? (
                  <p className="text-vp-danger font-semibold">
                    Pause the pilot and review the incorrect match.
                  </p>
                ) : null}
                <dl>
                  {Object.entries(metrics).map(([key, label]) => (
                    <div key={key} className="flex gap-2 justify-between text-sm py-1">
                      <dt>{label}</dt>
                      <dd className="font-bold">{row[key as keyof typeof row] ?? 0}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
            {clearing ? (
              <>
                <p>
                  Delete pilot counts on this phone? Bills and used references will stay in the ledger.
                </p>
                <Button block variant="danger" onClick={() => change(!!pilot?.on, true)}>
                  Delete pilot counts
                </Button>
                <Button block variant="ghost" onClick={() => setClearing(false)}>
                  Keep counts
                </Button>
              </>
            ) : (
              <Button block variant="secondary" onClick={() => setClearing(true)}>
                Clear results
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
