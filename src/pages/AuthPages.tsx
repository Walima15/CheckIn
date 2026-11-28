import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Field, Notice, PageHeader, PageTitle, Panel, inputClass } from "@/components/ui";
import { useAuth } from "@/hooks/AuthContext";

export function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await auth.login({ email, password });
      navigate("/events");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Log in" />
      <PageHeader title="Log in">Use your CheckIn account. Ticket purchases with AVAX still use Core Wallet.</PageHeader>
      <Panel>
        <form className="grid gap-4" onSubmit={submit}>
          <Field label="Email">
            <input className={inputClass} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </Field>
          <Field label="Password">
            <input className={inputClass} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </Field>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button type="submit" disabled={busy}>{busy ? "Logging in…" : "Log in"}</Button>
        </form>
        <p className="mt-4 text-sm text-muted">
          New here? <Link className="font-semibold text-accent" to="/register">Create an account</Link>
        </p>
      </Panel>
    </div>
  );
}

export function SignupPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await auth.signup({ name, email, password });
      navigate("/events");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Create account" />
      <PageHeader title="Create account">Sign up with your name and email. Connect Core Wallet afterward to buy with AVAX.</PageHeader>
      <Panel>
        <form className="grid gap-4" onSubmit={submit}>
          <Field label="Name">
            <input className={inputClass} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
          </Field>
          <Field label="Email">
            <input className={inputClass} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </Field>
          <Field label="Password" hint="At least 8 characters. CheckIn stores a hash, not the password itself.">
            <input className={inputClass} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </Field>
          <Field label="Confirm password">
            <input className={inputClass} type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
          </Field>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button type="submit" disabled={busy}>{busy ? "Creating account…" : "Sign up"}</Button>
        </form>
        <p className="mt-4 text-sm text-muted">
          Already have an account? <Link className="font-semibold text-accent" to="/login">Log in</Link>
        </p>
      </Panel>
    </div>
  );
}
