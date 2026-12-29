import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Panel } from "@/components/ui";
import { useAuth } from "@/hooks/AuthContext";
import { payTicket, paymentChoices, quoteTicket, type CheckoutDraft, type PaymentMethodId, type Quote } from "@/services/payments";
import { cx } from "@/utils/format";

const groups = ["Crypto", "Cards and wallets", "Mobile money"] as const;

export function CheckoutPanel({
  draft,
  cryptoEnabled,
  cryptoReason,
  onCrypto,
}: {
  draft: CheckoutDraft;
  cryptoEnabled: boolean;
  cryptoReason?: string;
  onCrypto?: () => void;
}) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [method, setMethod] = useState<PaymentMethodId | "">("");
  const [phone, setPhone] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteState, setQuoteState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setQuoteState("loading");
    quoteTicket(draft)
      .then((value) => {
        if (!cancelled) {
          setQuote(value);
          setQuoteState("ready");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQuote(null);
          setQuoteState("unavailable");
        }
      });
    return () => {
      cancelled = true;
    };
    // Quote again only when the event or price changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.eventKey, draft.priceAvax, draft.maxSupply]);

  const choice = paymentChoices.find((item) => item.id === method);
  const soldOut = quote ? quote.remaining <= 0 : false;

  async function pay() {
    if (!choice) return;
    setError("");
    if (choice.id === "avax") {
      if (!cryptoEnabled) {
        setError(cryptoReason || "AVAX checkout is not available for this event yet.");
        return;
      }
      onCrypto?.();
      return;
    }
    if (!auth.account) {
      setError("Log in or create an account before paying with a card or mobile money.");
      return;
    }
    setBusy(true);
    try {
      const order = await payTicket(draft, choice.id, phone);
      navigate(`/passes/${order.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel>
      <p className="text-sm text-muted">Ticket price</p>
      <p className="font-display text-4xl font-bold">{draft.priceAvax} AVAX</p>
      <p className="mt-1 text-sm text-muted">
        {quoteState === "ready" && quote ? `About $${quote.amountUsd} USD` : quoteState === "unavailable" ? "USD price unavailable" : "USD price loading…"}
        {quote?.rateSource === "reference" ? " · reference rate" : ""}
      </p>
      <p className="mt-2 text-sm">{quote ? `${quote.remaining} of ${quote.maxSupply}` : draft.maxSupply} available for card and mobile money</p>

      <fieldset className="mt-5 space-y-4">
        <legend className="text-sm font-semibold">Payment method</legend>
        {groups.map((group) => (
          <div key={group}>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{group}</p>
            <div className="mt-2 space-y-2">
              {paymentChoices
                .filter((item) => item.group === group)
                .map((item) => (
                  <label
                    key={item.id}
                    className={cx(
                      "flex cursor-pointer gap-3 rounded-2xl border px-3 py-3",
                      method === item.id ? "border-accent bg-accent/5" : "border-line",
                    )}
                  >
                    <input
                      className="mt-1"
                      type="radio"
                      name="payment-method"
                      checked={method === item.id}
                      onChange={() => setMethod(item.id)}
                    />
                    <span>
                      <span className="block text-sm font-semibold">{item.label}</span>
                      <span className="block text-xs text-muted">{item.detail}</span>
                    </span>
                  </label>
                ))}
            </div>
          </div>
        ))}
      </fieldset>

      {choice?.phone ? (
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-medium">Mobile money number</span>
          <input
            className="w-full rounded-xl border border-line bg-bg px-3 py-2.5"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+260 97 000 0000"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </label>
      ) : null}

      {method && method !== "avax" ? (
        <p className="mt-4 text-xs text-muted">
          Test checkout. CheckIn does not ask for a card number, and this does not charge a real card, PayPal, or mobile-money account.
          {!auth.account ? (
            <>
              {" "}
              <Link className="font-semibold text-accent" to="/register">Create an account</Link> or <Link className="font-semibold text-accent" to="/login">log in</Link> to get the ticket.
            </>
          ) : null}
        </p>
      ) : null}
      {method === "avax" && !cryptoEnabled ? <p className="mt-4 text-xs text-muted">{cryptoReason}</p> : null}
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      <Button className="mt-5 w-full" disabled={!method || soldOut || busy} onClick={pay}>
        {soldOut ? "Sold out" : busy ? "Confirming payment…" : choice ? `Pay with ${choice.label}` : "Choose a payment method"}
      </Button>
    </Panel>
  );
}
