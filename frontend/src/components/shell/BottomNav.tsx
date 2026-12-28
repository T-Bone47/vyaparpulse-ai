import { NavLink } from 'react-router-dom';
import { House, BookOpen, ScanLine, ShoppingBag, ChartNoAxesCombined } from 'lucide-react';
const tabs = [
  { to: '/', label: 'Home', Icon: House },
  { to: '/ledger', label: 'Ledger', Icon: BookOpen },
  { to: '/verify', label: 'Verify', Icon: ScanLine },
  { to: '/sell', label: 'Sell', Icon: ShoppingBag },
  { to: '/insights', label: 'Insights', Icon: ChartNoAxesCombined },
];
export function BottomNav() {
  return (
    <nav aria-label="Main" className="v-nav">
      {tabs.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} end>
          <Icon size={23} strokeWidth={1.9} />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
