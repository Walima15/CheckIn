import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { ethers } from "ethers";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const storePath = path.join(__dirname, "..", "data", "store.json");
const port = Number(process.env.PORT || 3001);

function emptyStore() {
  return { profiles: {}, views: {}, accounts: {}, sessions: {}, orders: {}, sales: {} };
}

function readStore() {
  try {
    const store = JSON.parse(fs.readFileSync(storePath, "utf8"));
    store.accounts ||= {};
    store.sessions ||= {};
    store.profiles ||= {};
    store.views ||= {};
    store.orders ||= {};
    store.sales ||= {};
    return store;
  } catch {
    return emptyStore();
  }
}

function writeStore(store) {
  fs.mkdirSync(path.dirname(storePath), { recursive: true });
  fs.writeFileSync(storePath, JSON.stringify(store, null, 2));
}

function profileMessage(address, displayName) {
  return `CheckIn profile\n${address.toLowerCase()}\n${displayName}`;
}

const app = express();
app.use(express.json({ limit: "32kb" }));

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 32).toString("hex");
  return { salt, hash };
}

function passwordMatches(password, salt, hash) {
  const next = crypto.scryptSync(password, salt, 32);
  const stored = Buffer.from(hash, "hex");
  if (next.length !== stored.length) return false;
  return crypto.timingSafeEqual(next, stored);
}

function publicAccount(account) {
  return { name: account.name, email: account.email, createdAt: account.createdAt };
}

function readBearer(req) {
  const header = String(req.headers.authorization || "");
  if (!header.startsWith("Bearer ")) return "";
  return header.slice(7).trim();
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "checkin-metadata" });
});

app.post("/api/auth/signup", (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  if (name.length < 2 || name.length > 40 || /[\r\n]/.test(name)) {
    res.status(400).json({ error: "Name must be 2-40 characters." });
    return;
  }
  if (!validEmail(email)) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  if (password.length < 8 || password.length > 100) {
    res.status(400).json({ error: "Password must be at least 8 characters." });
    return;
  }

  const store = readStore();
  if (store.accounts[email]) {
    res.status(409).json({ error: "An account with that email already exists. Log in instead." });
    return;
  }

  const { salt, hash } = hashPassword(password);
  store.accounts[email] = { name, email, passwordHash: hash, salt, createdAt: Date.now() };
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  store.sessions[tokenHash] = { email, createdAt: Date.now() };
  writeStore(store);
  res.status(201).json({ token, account: publicAccount(store.accounts[email]) });
});

app.post("/api/auth/login", (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const store = readStore();
  const account = store.accounts[email];
  if (!account || !passwordMatches(password, account.salt, account.passwordHash)) {
    res.status(401).json({ error: "Email or password is incorrect." });
    return;
  }
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  store.sessions[tokenHash] = { email, createdAt: Date.now() };
  writeStore(store);
  res.json({ token, account: publicAccount(account) });
});

app.get("/api/auth/me", (req, res) => {
  const token = readBearer(req);
  if (!token) {
    res.status(401).json({ error: "Log in to continue." });
    return;
  }
  const store = readStore();
  const session = store.sessions[crypto.createHash("sha256").update(token).digest("hex")];
  const account = session ? store.accounts[session.email] : null;
  if (!account) {
    res.status(401).json({ error: "Log in to continue." });
    return;
  }
  res.json({ account: publicAccount(account) });
});

app.post("/api/auth/logout", (req, res) => {
  const token = readBearer(req);
  if (token) {
    const store = readStore();
    delete store.sessions[crypto.createHash("sha256").update(token).digest("hex")];
    writeStore(store);
  }
  res.json({ ok: true });
});

app.get("/api/profile/:address", (req, res) => {
  const address = req.params.address.toLowerCase();
  if (!ethers.isAddress(address)) {
    res.status(400).json({ error: "Invalid address" });
    return;
  }
  const store = readStore();
  res.json({ profile: store.profiles[address] || null });
});

app.post("/api/profiles", (req, res) => {
  const addresses = Array.isArray(req.body?.addresses) ? req.body.addresses : [];
  const store = readStore();
  const profiles = {};
  for (const value of addresses.slice(0, 100)) {
    if (typeof value !== "string" || !ethers.isAddress(value)) continue;
    const key = value.toLowerCase();
    if (store.profiles[key]) profiles[key] = store.profiles[key];
  }
  res.json({ profiles });
});

app.put("/api/profile/:address", (req, res) => {
  const address = req.params.address;
  const displayName = String(req.body?.displayName || "").trim();
  const signature = String(req.body?.signature || "");

  if (!ethers.isAddress(address)) {
    res.status(400).json({ error: "Invalid address" });
    return;
  }
  if (displayName.length < 2 || displayName.length > 32 || /[\r\n]/.test(displayName)) {
    res.status(400).json({ error: "Display name must be 2-32 characters." });
    return;
  }

  let recovered;
  try {
    recovered = ethers.verifyMessage(profileMessage(address, displayName), signature);
  } catch {
    res.status(400).json({ error: "Invalid signature" });
    return;
  }

  if (recovered.toLowerCase() !== address.toLowerCase()) {
    res.status(401).json({ error: "Signature does not match this wallet." });
    return;
  }

  const store = readStore();
  const key = address.toLowerCase();
  store.profiles[key] = { displayName, updatedAt: Date.now() };
  writeStore(store);
  res.json({ profile: store.profiles[key] });
});

app.post("/api/analytics/view", (req, res) => {
  const eventId = String(req.body?.eventId || "");
  if (!/^\d+$/.test(eventId)) {
    res.status(400).json({ error: "Invalid event id" });
    return;
  }
  const store = readStore();
  store.views[eventId] = (store.views[eventId] || 0) + 1;
  writeStore(store);
  res.json({ views: store.views[eventId] });
});

app.get("/api/analytics", (_req, res) => {
  res.json(readStore().views || {});
});

const paymentMethods = {
  card: { label: "Debit or credit card", phone: false },
  apple: { label: "Apple Pay", phone: false },
  google: { label: "Google Pay", phone: false },
  paypal: { label: "PayPal", phone: false },
  mpesa: { label: "M-Pesa", phone: true },
  momo: { label: "MTN MoMo", phone: true },
  airtel: { label: "Airtel Money", phone: true },
};

const demoPath = path.join(__dirname, "..", "data", "demo-events.json");
let avaxQuote = { at: 0, usd: 0 };

function accountFrom(req) {
  const token = readBearer(req);
  if (!token) return null;
  const store = readStore();
  const session = store.sessions[crypto.createHash("sha256").update(token).digest("hex")];
  return session ? store.accounts[session.email] || null : null;
}

function sampleListing(eventKey) {
  const match = /^sample:(\d+)$/.exec(eventKey);
  if (!match) return null;
  const list = JSON.parse(fs.readFileSync(demoPath, "utf8"));
  const item = list[Number(match[1])];
  if (!item) return null;
  const start = new Date(Date.now() + item.daysFromNow * 24 * 60 * 60 * 1000);
  start.setHours(item.durationHours >= 6 ? 9 : 18, 0, 0, 0);
  return {
    eventKey,
    eventName: item.name,
    venue: item.venue,
    location: item.location,
    startsAt: Math.floor(start.getTime() / 1000),
    priceAvax: String(item.priceAvax),
    maxSupply: item.maxSupply,
  };
}

function listingFrom(body) {
  const eventKey = String(body?.eventKey || "");
  if (!/^(sample:\d+|chain:\d+)$/.test(eventKey)) {
    return { status: 400, error: "Unknown event." };
  }
  if (eventKey.startsWith("sample:")) {
    const sample = sampleListing(eventKey);
    if (!sample) return { status: 404, error: "Event not found." };
    return { listing: sample };
  }
  const eventName = String(body?.eventName || "").trim();
  const priceAvax = String(body?.priceAvax || "");
  const maxSupply = Number(body?.maxSupply);
  if (eventName.length < 1 || eventName.length > 100) return { status: 400, error: "Event name is missing." };
  if (!/^\d+(\.\d{1,6})?$/.test(priceAvax) || Number(priceAvax) <= 0 || Number(priceAvax) > 100) {
    return { status: 400, error: "Ticket price is not valid." };
  }
  if (!Number.isInteger(maxSupply) || maxSupply < 1 || maxSupply > 100000) {
    return { status: 400, error: "Ticket supply is not valid." };
  }
  return {
    listing: {
      eventKey,
      eventName,
      venue: String(body?.venue || "").slice(0, 120),
      location: String(body?.location || "").slice(0, 120),
      startsAt: Number(body?.startsAt) || 0,
      priceAvax,
      maxSupply,
    },
  };
}

async function avaxUsd() {
  if (avaxQuote.usd > 0 && Date.now() - avaxQuote.at < 10 * 60 * 1000) {
    return { usdPerAvax: avaxQuote.usd, rateSource: "market" };
  }
  try {
    const response = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=avalanche-2&vs_currencies=usd");
    const data = await response.json();
    const usd = Number(data?.["avalanche-2"]?.usd);
    if (usd > 0) {
      avaxQuote = { at: Date.now(), usd };
      return { usdPerAvax: usd, rateSource: "market" };
    }
  } catch {
    // The checkout still works with the reference rate below.
  }
  return { usdPerAvax: 35, rateSource: "reference" };
}

function usdAmount(priceAvax, usdPerAvax) {
  return (Math.round(Number(priceAvax) * usdPerAvax * 100) / 100).toFixed(2);
}

function publicOrder(order) {
  return {
    code: order.code,
    eventKey: order.eventKey,
    eventName: order.eventName,
    venue: order.venue,
    location: order.location,
    startsAt: order.startsAt,
    method: order.method,
    methodLabel: order.methodLabel,
    amountAvax: order.amountAvax,
    amountUsd: order.amountUsd,
    currency: "USD",
    holderName: order.holderName,
    phoneHint: order.phone ? `···${order.phone.slice(-4)}` : "",
    status: order.status,
    checkedInAt: order.checkedInAt || null,
    createdAt: order.createdAt,
  };
}

app.get("/api/checkout/quote", async (req, res) => {
  const resolved = listingFrom({
    eventKey: req.query.eventKey,
    eventName: req.query.eventName,
    priceAvax: req.query.priceAvax,
    maxSupply: req.query.maxSupply,
    venue: req.query.venue,
    location: req.query.location,
    startsAt: req.query.startsAt,
  });
  if (resolved.error) {
    res.status(resolved.status).json({ error: resolved.error });
    return;
  }
  const rate = await avaxUsd();
  const store = readStore();
  const sold = store.sales[resolved.listing.eventKey] || 0;
  res.json({
    ...rate,
    priceAvax: resolved.listing.priceAvax,
    amountUsd: usdAmount(resolved.listing.priceAvax, rate.usdPerAvax),
    currency: "USD",
    sold,
    remaining: Math.max(0, resolved.listing.maxSupply - sold),
    maxSupply: resolved.listing.maxSupply,
    testCheckout: true,
  });
});

app.post("/api/checkout", async (req, res) => {
  const account = accountFrom(req);
  if (!account) {
    res.status(401).json({ error: "Log in or create an account before paying with a card or mobile money." });
    return;
  }
  const method = paymentMethods[String(req.body?.method || "")];
  if (!method) {
    res.status(400).json({ error: "Choose a payment method." });
    return;
  }
  const phone = String(req.body?.phone || "").replace(/[^\d+]/g, "");
  if (method.phone && !/^\+?\d{8,15}$/.test(phone)) {
    res.status(400).json({ error: "Enter the mobile money number, including the country code." });
    return;
  }
  const resolved = listingFrom(req.body);
  if (resolved.error) {
    res.status(resolved.status).json({ error: resolved.error });
    return;
  }
  const store = readStore();
  const sold = store.sales[resolved.listing.eventKey] || 0;
  if (sold >= resolved.listing.maxSupply) {
    res.status(409).json({ error: "This event is sold out." });
    return;
  }
  const rate = await avaxUsd();
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(8);
  let suffix = "";
  for (const byte of bytes) suffix += alphabet[byte % alphabet.length];
  const code = `CI-${suffix}`;
  store.orders[code] = {
    code,
    ...resolved.listing,
    method: String(req.body.method),
    methodLabel: method.label,
    amountAvax: resolved.listing.priceAvax,
    amountUsd: usdAmount(resolved.listing.priceAvax, rate.usdPerAvax),
    holderName: account.name,
    holderEmail: account.email,
    phone: method.phone ? phone : "",
    status: "paid",
    createdAt: Date.now(),
  };
  store.sales[resolved.listing.eventKey] = sold + 1;
  writeStore(store);
  res.status(201).json({ order: publicOrder(store.orders[code]) });
});

app.get("/api/passes/mine", (req, res) => {
  const account = accountFrom(req);
  if (!account) {
    res.status(401).json({ error: "Log in to see tickets bought with card or mobile money." });
    return;
  }
  const store = readStore();
  const passes = Object.values(store.orders)
    .filter((order) => order.holderEmail === account.email)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(publicOrder);
  res.json({ passes });
});

app.get("/api/passes/:code", (req, res) => {
  const code = String(req.params.code || "").toUpperCase();
  const store = readStore();
  const order = store.orders[code];
  if (!order) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }
  res.json({ order: publicOrder(order) });
});

app.post("/api/passes/:code/checkin", (req, res) => {
  const code = String(req.params.code || "").toUpperCase();
  const store = readStore();
  const order = store.orders[code];
  if (!order) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }
  if (order.status === "checked-in") {
    res.status(409).json({ error: "This ticket has already been checked in.", order: publicOrder(order) });
    return;
  }
  order.status = "checked-in";
  order.checkedInAt = Date.now();
  writeStore(store);
  res.json({ order: publicOrder(order) });
});

app.listen(port, "127.0.0.1", () => {
  console.log(`CheckIn metadata server on http://127.0.0.1:${port}`);
});
