import { useState } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import { LayoutDashboard, PieChart, Wallet, ShieldCheck, MessageSquare, Bell, LogOut, Menu, X, Building2 } from 'lucide-react';
import { Logo } from '@/components/common/Logo';
import { useAuth } from '@/context/AuthContext';
import { useWallet, useNotifications, asList } from '@/hooks/queries';
import { formatINR } from '@/utils/formatINR';
import { cn } from '@/utils/cn';

const nav = [
  { to: '/investor', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/investor/portfolio', label: 'Portfolio', icon: PieChart },
  { to: '/investor/wallet', label: 'Wallet', icon: Wallet },
  { to: '/investor/kyc', label: 'KYC', icon: ShieldCheck },
  { to: '/investor/enquiries', label: 'Enquiries', icon: MessageSquare },
  { to: '/investor/notifications', label: 'Notifications', icon: Bell },
];

export default function InvestorLayout() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const wallet = useWallet();
  const notes = useNotifications({ limit: 20 });
  const unread = asList(notes.data).filter((n) => !n.read).length;

  const Sidebar = (
    <nav className="flex flex-col gap-1 px-3 py-4" aria-label="Investor">
      {nav.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)}
          className={({ isActive }) => cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium', isActive ? 'bg-white/10 text-gold' : 'text-white/80 hover:bg-white/5 hover:text-white')}>
          <Icon className="h-4 w-4" aria-hidden /> {label}
        </NavLink>
      ))}
      <Link to="/properties" className="mt-4 flex items-center gap-3 rounded-lg border border-white/20 px-3 py-2.5 text-sm font-medium text-white hover:bg-white/5"><Building2 className="h-4 w-4" aria-hidden />Browse properties</Link>
    </nav>
  );

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="hidden bg-navy-deep lg:block"><div className="px-5 py-5"><Logo /></div>{Sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-navy-deep"><div className="flex items-center justify-between px-5 py-5"><Logo /><button onClick={() => setOpen(false)} aria-label="Close menu" className="text-white"><X /></button></div>{Sidebar}</aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white px-4 sm:px-6">
          <button className="rounded-md p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu /></button>
          <div className="ml-auto flex items-center gap-3 sm:gap-5">
            <Link to="/investor/wallet" className="rounded-lg bg-navy/5 px-3 py-1.5 text-sm font-semibold text-navy" title="Wallet balance">
              <Wallet className="mr-1.5 inline h-4 w-4" aria-hidden />{wallet.data ? formatINR(wallet.data.balance ?? wallet.data.walletBalance) : '—'}
            </Link>
            <Link to="/investor/notifications" className="relative rounded-md p-2" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
              <Bell className="h-5 w-5 text-navy" />
              {unread > 0 && <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread}</span>}
            </Link>
            <span className="hidden text-sm font-medium sm:block">{user?.name}</span>
            <button onClick={logout} className="rounded-md p-2 text-muted hover:text-danger" aria-label="Log out"><LogOut className="h-5 w-5" /></button>
          </div>
        </header>
        <main className="p-4 sm:p-6 lg:p-8"><Outlet /></main>
      </div>
    </div>
  );
}
