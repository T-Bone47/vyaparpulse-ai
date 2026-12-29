import { useApp } from '../../contexts/AppContext';
import { useNavigate } from 'react-router-dom';
export function SyncStatus() {
  const { mode, backendSyncError, reload, switchMode, resetDemo } = useApp();
  const navigate = useNavigate();
  if (mode === 'demo')
    return (
      <div className="flex items-center justify-between gap-2 bg-vp-ink px-3 text-xs font-semibold text-white">
        <span>Demo · Sample data</span>
        <button
          className="min-h-12 px-2 underline"
          onClick={async () => {
            await resetDemo();
            navigate('/verify');
          }}
        >
          Reset demo
        </button>
        <button
          className="min-h-12 px-2 underline"
          onClick={() => {
            navigate('/');
            switchMode();
          }}
        >
          Exit demo
        </button>
      </div>
    );
  return backendSyncError ? (
    <button className="bg-vp-pending-soft px-3 py-2 text-sm text-vp-pending" onClick={reload}>
      {backendSyncError} Retry
    </button>
  ) : null;
}
