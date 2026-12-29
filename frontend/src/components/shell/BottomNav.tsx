import { NavLink, useLocation } from 'react-router-dom';
import { House, BookOpen, ScanLine, ShoppingBag, ChartNoAxesCombined } from 'lucide-react';
const tabs = [
  { to: '/', label: 'Home', Icon: House },
  { to: '/ledger', label: 'Ledger', Icon: BookOpen },
  { to: '/verify', label: 'Verify', Icon: ScanLine },
  { to: '/sell', label: 'Sell', Icon: ShoppingBag },
  { to: '/insights', label: 'Insights', Icon: ChartNoAxesCombined },
];
export function BottomNav() {
  const checking = useLocation().pathname === '/protect';
  return (
    <nav aria-label="Main" className="v-nav">
      {tabs.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={checking && to === '/verify' ? 'current-section' : undefined}
        >
          <span>
            <Icon size={22} strokeWidth={1.9} />
          </span>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
