export type PaymentMethodId = "avax" | "card" | "apple" | "google" | "paypal" | "mpesa" | "momo" | "airtel";

export type PaymentChoice = {
  id: PaymentMethodId;
  group: "Crypto" | "Cards and wallets" | "Mobile money";
  label: string;
  detail: string;
  phone?: boolean;
};

export const paymentChoices: PaymentChoice[] = [
  { id: "avax", group: "Crypto", label: "AVAX", detail: "Core Wallet on Avalanche. Works anywhere a wallet can connect." },
  { id: "card", group: "Cards and wallets", label: "Debit or credit card", detail: "Visa, Mastercard, and American Express." },
  { id: "apple", group: "Cards and wallets", label: "Apple Pay", detail: "Pay from an Apple device." },
  { id: "google", group: "Cards and wallets", label: "Google Pay", detail: "Pay from Google Pay." },
  { id: "paypal", group: "Cards and wallets", label: "PayPal", detail: "PayPal balance or a linked card." },
  { id: "mpesa", group: "Mobile money", label: "M-Pesa", detail: "Kenya, Tanzania, and other M-Pesa markets." },
  { id: "momo", group: "Mobile money", label: "MTN MoMo", detail: "MTN Mobile Money across Africa." },
  { id: "airtel", group: "Mobile money", label: "Airtel Money", detail: "Airtel Money across Africa and Asia." },
];

export type Quote = {
  priceAvax: string;
  amountUsd: string;
  currency: string;
  usdPerAvax: number;
  rateSource: "market" | "reference";
  remaining: number;
  maxSupply: number;
  testCheckout: boolean;
};

export type PassTicket = {
  code: string;
  eventKey: string;
  eventName: string;
  venue: string;
  location: string;
  startsAt: number;
  method: string;
  methodLabel: string;
  amountAvax: string;
  amountUsd: string;
  currency: string;
  holderName: string;
  phoneHint: string;
  status: "paid" | "checked-in";
  checkedInAt: number | null;
  createdAt: number;
};

const TOKEN_KEY = "checkin.account";

async function request(path: string, body?: unknown) {
  const token = localStorage.getItem(TOKEN_KEY);
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Payment request failed.");
  return data;
}

export type CheckoutDraft = {
  eventKey: string;
  eventName: string;
  venue: string;
  location: string;
  startsAt: number;
  priceAvax: string;
  maxSupply: number;
};

export function quoteTicket(draft: CheckoutDraft) {
  const params = new URLSearchParams({
    eventKey: draft.eventKey,
    eventName: draft.eventName,
    venue: draft.venue,
    location: draft.location,
    startsAt: String(draft.startsAt),
    priceAvax: draft.priceAvax,
    maxSupply: String(draft.maxSupply),
  });
  return request(`/api/checkout/quote?${params.toString()}`) as Promise<Quote>;
}

export function payTicket(draft: CheckoutDraft, method: PaymentMethodId, phone: string) {
  return request("/api/checkout", { ...draft, method, phone }).then((data) => data.order as PassTicket);
}

export function loadMyPasses() {
  return request("/api/passes/mine").then((data) => data.passes as PassTicket[]);
}

export function loadPass(code: string) {
  return request(`/api/passes/${encodeURIComponent(code)}`).then((data) => data.order as PassTicket);
}

export function checkInPass(code: string) {
  return request(`/api/passes/${encodeURIComponent(code)}/checkin`, {}).then((data) => data.order as PassTicket);
}

export function passQrValue(code: string) {
  return JSON.stringify({ v: 1, kind: "pass", code });
}
