import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { CalendarDays, Gift, LayoutDashboard, Menu, Moon, QrCode, Sun, Ticket, X } from "lucide-react";
import { contractsConfigured } from "@/config/network";
import { useWallet } from "@/hooks/WalletContext";
import { AccountMenu } from "@/components/AccountMenu";
import { WalletMenu } from "@/components/WalletMenu";
import { Button, Notice } from "@/components/ui";
import { cx } from "@/utils/format";

const links = [
  { to: "/events", label: "Events", icon: CalendarDays },
  { to: "/tickets", label: "My Tickets", icon: Ticket },
  { to: "/checkin", label: "Check In", icon: QrCode },
  { to: "/rewards", label: "Rewards", icon: Gift },
  { to: "/organizer", label: "Organizer", icon: LayoutDashboard },
];

export function Layout() {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const location = useLocation();
  const wallet = useWallet();

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  function toggleTheme() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("checkin.theme", next ? "dark" : "light");
    setDark(next);
  }

  return (
    <div className="min-h-screen">
      <div className="bg-ink px-4 py-2 text-center text-xs font-medium leading-5 tracking-wide text-bg">
        Avalanche Testnet · Testnet AVAX only — no real funds are required.
      </div>
      {wallet.address && !wallet.isFuji ? (
        <div className="flex flex-wrap items-center justify-center gap-3 bg-warn/15 px-4 py-2 text-sm">
          <span>Please switch to Avalanche Testnet</span>
          <Button className="px-3 py-1.5" onClick={() => wallet.switchToFuji()}>
            Switch to Avalanche Testnet
          </Button>
        </div>
      ) : null}
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <NavLink to="/" className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-white">
              <Ticket className="h-4 w-4" />
            </span>
            <span className="font-display text-xl font-extrabold tracking-tight">CheckIn</span>
          </NavLink>
          <nav className="hidden items-center gap-1 lg:flex">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  cx(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition",
                    isActive ? "bg-surface text-ink shadow-card" : "text-muted hover:bg-surface-2 hover:text-ink",
                  )
                }
              >
                <link.icon className="h-4 w-4" />
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button
              className="rounded-full border border-line bg-surface p-2 transition hover:bg-surface-2"
              onClick={toggleTheme}
              type="button"
              aria-label="Toggle color theme"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <div className="hidden items-center gap-2 sm:flex">
              <AccountMenu />
              <WalletMenu />
            </div>
            <button
              className="rounded-full border border-line bg-surface p-2 lg:hidden"
              onClick={() => setOpen((value) => !value)}
              type="button"
              aria-label="Open menu"
              aria-expanded={open}
            >
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {open ? (
          <div className="border-t border-line px-4 py-3 lg:hidden">
            <nav className="grid gap-1">
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    cx(
                      "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium",
                      isActive ? "bg-surface-2 text-ink" : "text-muted",
                    )
                  }
                >
                  <link.icon className="h-4 w-4" />
                  {link.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3 sm:hidden">
              <AccountMenu />
              <WalletMenu />
            </div>
          </div>
        ) : null}
      </header>
      {!contractsConfigured ? (
        <div className="mx-auto mt-4 max-w-6xl px-4">
          <Notice>
            Contracts are not configured yet. You can explore the interface and sample events. Deploy to Avalanche Testnet before buying a ticket with AVAX.
          </Notice>
        </div>
      ) : null}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <Outlet />
      </main>
      <footer className="mt-16 border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
          <div>
            <p className="font-display text-xl font-bold">CheckIn</p>
            <p className="mt-2 max-w-xs text-sm leading-6 text-muted">Event tickets, attendance, and rewards on Avalanche Testnet.</p>
          </div>
          <div className="text-sm">
            <p className="font-semibold">Explore</p>
            <div className="mt-3 grid gap-2 text-muted">
              <NavLink className="hover:text-ink" to="/events">Events</NavLink>
              <NavLink className="hover:text-ink" to="/create">Create Event</NavLink>
              <NavLink className="hover:text-ink" to="/checkin">Check In</NavLink>
              <NavLink className="hover:text-ink" to="/rewards">Rewards</NavLink>
              <NavLink className="hover:text-ink" to="/login">Log in</NavLink>
              <NavLink className="hover:text-ink" to="/signup">Sign up</NavLink>
            </div>
          </div>
          <div className="text-sm leading-6 text-muted">
            <p className="font-semibold text-ink">Avalanche Testnet</p>
            <p className="mt-2">Testnet AVAX only — no real funds are required.</p>
            <p className="mt-2">Ticket ownership, check-in, attendance, and rewards are verified on the Avalanche C-Chain.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
