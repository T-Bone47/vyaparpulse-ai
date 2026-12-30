import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, Banknote, PhoneCall, ScanLine } from 'lucide-react';

export const inShowcase = import.meta.env.MODE === 'showcase';

export function DemoGuide() {
  const { pathname, search } = useLocation();
  return (
    <aside className="hidden w-[370px] self-center pr-12 text-vp-ink min-[940px]:block">
      <a className="v-logo" href="/" aria-label="Back to vigil.">
        vigil<span>.</span>
      </a>
      <h2 className="mt-9 text-2xl font-bold">Try a payment check</h2>
      <p className="mt-2 text-sm leading-6 text-vp-ink-2">
        Explore a sample shop. Use the examples below without entering personal payment details.
      </p>
      <nav aria-label="Example scenarios" className="mt-5 border-t border-vp-line-strong">
        {[
          { path: '/protect?sample=refund', icon: Banknote, label: 'Fake refund request' },
          { path: '/protect?sample=caller', icon: PhoneCall, label: 'Bank impersonation call' },
          { path: '/verify?sample=receipt', icon: ScanLine, label: 'Mismatched receipt' },
        ].map(({ path, icon: Icon, label }) => (
          <Link
            key={path}
            to={path}
            aria-current={pathname + search === path ? 'page' : undefined}
            className="flex items-center gap-3 border-b border-vp-line-strong py-5 font-semibold hover:text-vp-brand aria-[current=page]:text-vp-brand"
          >
            <Icon size={21} /> {label} <ArrowUpRight className="ml-auto" size={18} />
          </Link>
        ))}
      </nav>
      <p className="mt-5 text-sm leading-6 text-vp-ink-2">
        Credit alerts are simulated here. The Android app can check supported notifications with your
        permission.
      </p>
      <a className="mt-5 inline-block py-3 font-semibold text-vp-brand underline" href="/">
        Back to overview
      </a>
    </aside>
  );
}
