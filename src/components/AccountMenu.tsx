import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/AuthContext";
import { Button } from "@/components/ui";

export function AccountMenu() {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (!panel.current?.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, []);

  if (!auth.account) {
    return (
      <div className="flex items-center gap-2">
        <Link to="/login" className="rounded-full px-3 py-2 text-sm font-semibold text-muted transition hover:text-ink">
          Log in
        </Link>
        <Link to="/register" className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-3 py-2 text-sm font-semibold transition hover:bg-surface-2">
          Sign up
        </Link>
      </div>
    );
  }

  return (
    <div className="relative" ref={panel}>
      <button className="max-w-[12rem] rounded-full border border-line bg-surface px-3 py-2 text-left text-sm transition hover:bg-surface-2" type="button" onClick={() => setOpen((value) => !value)}>
        <span className="block text-xs text-muted">Account</span>
        <span className="block truncate font-semibold">{auth.account.name}</span>
      </button>
      {open ? (
        <div className="absolute right-0 z-40 mt-2 w-[min(16rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-4 shadow-pop">
          <p className="truncate text-sm font-semibold">{auth.account.name}</p>
          <p className="text-sm text-muted">{auth.account.email}</p>
          <Button className="mt-4 w-full" variant="secondary" onClick={() => auth.logout()}>
            Log out
          </Button>
        </div>
      ) : null}
    </div>
  );
}
