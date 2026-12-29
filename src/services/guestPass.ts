import { ethers } from "ethers";
import { addresses, FUJI_CHAIN_ID } from "@/config/network";
import { ticketsContract } from "@/services/contracts";

export const GUEST_DEVICE_KEY = "checkin.guest.device";
export const GUEST_CLAIMS_KEY = "checkin.guest.claims";
export const GUEST_CLAIM_GRACE_SECONDS = 7 * 24 * 60 * 60;

export type GuestDevice = {
  address: string;
  privateKey: string;
  createdAt: number;
};

export type GuestClaimRecord = {
  eventId: string;
  eventName: string;
  venue: string;
  location: string;
  startTime: number;
  endTime: number;
  attendee: string;
  deadline: number;
  signature: string;
  createdAt: number;
};

export type GuestQrPayload = {
  v: 2;
  kind: "guest";
  network: "avalanche-testnet";
  chainId: number;
  tickets: string;
  eventId: string;
  attendee: string;
  deadline: number;
  signature: string;
};

const guestCheckInTypes = {
  GuestCheckIn: [
    { name: "eventId", type: "uint256" },
    { name: "attendee", type: "address" },
    { name: "deadline", type: "uint256" },
  ],
};

const claimToWalletTypes = {
  ClaimToWallet: [
    { name: "ticketId", type: "uint256" },
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "deadline", type: "uint256" },
  ],
};

export function guestEip712Domain(ticketsAddress = addresses.tickets) {
  return {
    name: "CheckInTickets",
    version: "1",
    chainId: FUJI_CHAIN_ID,
    verifyingContract: ticketsAddress,
  };
}

export function claimDeadline(endTime: bigint | number) {
  return Number(endTime) + GUEST_CLAIM_GRACE_SECONDS;
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function readGuestDevice(): GuestDevice | null {
  const stored = readJson<GuestDevice>(GUEST_DEVICE_KEY);
  if (!stored?.privateKey || !stored.address) return null;
  try {
    const wallet = new ethers.Wallet(stored.privateKey);
    if (wallet.address.toLowerCase() !== stored.address.toLowerCase()) return null;
    return { address: wallet.address, privateKey: stored.privateKey, createdAt: stored.createdAt || Date.now() };
  } catch {
    return null;
  }
}

function createDeviceWallet() {
  for (let attempt = 0; attempt < 8; attempt++) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    try {
      return new ethers.Wallet(ethers.hexlify(bytes));
    } catch {
      // Retry if the random bytes are not a valid secp256k1 key.
    }
  }
  throw new Error("Could not create a ticket key on this phone.");
}

export function getOrCreateGuestDevice(): GuestDevice {
  const existing = readGuestDevice();
  if (existing) return existing;
  const wallet = createDeviceWallet();
  const device: GuestDevice = {
    address: wallet.address,
    privateKey: wallet.privateKey,
    createdAt: Date.now(),
  };
  localStorage.setItem(GUEST_DEVICE_KEY, JSON.stringify(device));
  return device;
}

export function guestWallet(device = getOrCreateGuestDevice()) {
  return new ethers.Wallet(device.privateKey);
}

export function readGuestClaims(): GuestClaimRecord[] {
  const stored = readJson<GuestClaimRecord[]>(GUEST_CLAIMS_KEY);
  return Array.isArray(stored) ? stored : [];
}

export function readGuestClaim(eventId: string) {
  return readGuestClaims().find((claim) => claim.eventId === eventId) ?? null;
}

function writeGuestClaims(claims: GuestClaimRecord[]) {
  localStorage.setItem(GUEST_CLAIMS_KEY, JSON.stringify(claims));
}

export async function signGuestCheckIn(options: {
  eventId: bigint | string;
  attendee: string;
  deadline: number;
  privateKey: string;
  ticketsAddress?: string;
}) {
  const wallet = new ethers.Wallet(options.privateKey);
  if (wallet.address.toLowerCase() !== options.attendee.toLowerCase()) {
    throw new Error("This ticket belongs to a different device key.");
  }
  return wallet.signTypedData(guestEip712Domain(options.ticketsAddress), guestCheckInTypes, {
    eventId: BigInt(options.eventId),
    attendee: ethers.getAddress(options.attendee),
    deadline: options.deadline,
  });
}

export async function signClaimToWallet(options: {
  ticketId: bigint | string;
  from: string;
  to: string;
  deadline: number;
  privateKey: string;
  ticketsAddress?: string;
}) {
  const wallet = new ethers.Wallet(options.privateKey);
  if (wallet.address.toLowerCase() !== options.from.toLowerCase()) {
    throw new Error("Connect this phone's ticket before moving it to another wallet.");
  }
  return wallet.signTypedData(guestEip712Domain(options.ticketsAddress), claimToWalletTypes, {
    ticketId: BigInt(options.ticketId),
    from: ethers.getAddress(options.from),
    to: ethers.getAddress(options.to),
    deadline: options.deadline,
  });
}

export function recoverGuestSigner(payload: Pick<GuestQrPayload, "eventId" | "attendee" | "deadline" | "signature" | "tickets">) {
  return ethers.verifyTypedData(
    guestEip712Domain(payload.tickets),
    guestCheckInTypes,
    {
      eventId: BigInt(payload.eventId),
      attendee: ethers.getAddress(payload.attendee),
      deadline: payload.deadline,
    },
    payload.signature,
  );
}

export async function registerGuestClaim(options: {
  eventId: bigint | string;
  eventName: string;
  venue: string;
  location: string;
  startTime: bigint | number;
  endTime: bigint | number;
  priceWei: bigint;
}) {
  if (options.priceWei !== 0n) {
    throw new Error("Wallet-free tickets are available for free events. Paid events still need AVAX or the test checkout.");
  }
  const device = getOrCreateGuestDevice();
  const eventId = options.eventId.toString();
  const existing = readGuestClaim(eventId);
  if (existing && existing.attendee.toLowerCase() === device.address.toLowerCase()) {
    return existing;
  }

  const deadline = claimDeadline(options.endTime);
  const signature = await signGuestCheckIn({
    eventId,
    attendee: device.address,
    deadline,
    privateKey: device.privateKey,
  });
  const claim: GuestClaimRecord = {
    eventId,
    eventName: options.eventName,
    venue: options.venue,
    location: options.location,
    startTime: Number(options.startTime),
    endTime: Number(options.endTime),
    attendee: device.address,
    deadline,
    signature,
    createdAt: Date.now(),
  };
  writeGuestClaims([claim, ...readGuestClaims().filter((item) => item.eventId !== eventId)]);
  return claim;
}

export function guestQrValue(claim: GuestClaimRecord, ticketsAddress = addresses.tickets) {
  return [
    "CG1",
    String(FUJI_CHAIN_ID),
    ticketsAddress,
    claim.eventId,
    claim.attendee,
    String(claim.deadline),
    claim.signature,
  ].join("|");
}

function guestPayloadFromUnknown(data: Partial<GuestQrPayload>): { claim?: GuestQrPayload; error?: string } {
  if (data.chainId !== FUJI_CHAIN_ID) return { error: "This QR code is not for Avalanche Testnet." };
  if (!data.tickets || data.tickets.toLowerCase() !== addresses.tickets.toLowerCase()) {
    return { error: "This QR code belongs to a different ticket contract." };
  }
  if (!data.eventId || !/^\d+$/.test(data.eventId)) return { error: "This guest ticket is missing an event." };
  if (!data.attendee || !ethers.isAddress(data.attendee)) return { error: "This guest ticket is missing an attendee." };
  if (!data.deadline || !data.signature) return { error: "This guest ticket is incomplete." };
  return {
    claim: {
      v: 2,
      kind: "guest",
      network: "avalanche-testnet",
      chainId: FUJI_CHAIN_ID,
      tickets: data.tickets,
      eventId: data.eventId,
      attendee: ethers.getAddress(data.attendee),
      deadline: Number(data.deadline),
      signature: data.signature,
    },
  };
}

export function parseGuestQr(raw: string): { claim?: GuestQrPayload; error?: string } {
  const trimmed = raw.trim();
  let parsed: { claim?: GuestQrPayload; error?: string } = {};
  if (trimmed.startsWith("CG1|")) {
    const parts = trimmed.split("|");
    if (parts.length !== 7) return { error: "This guest ticket is incomplete." };
    parsed = guestPayloadFromUnknown({
      chainId: Number(parts[1]),
      tickets: parts[2],
      eventId: parts[3],
      attendee: parts[4],
      deadline: Number(parts[5]),
      signature: parts[6],
    });
  } else if (trimmed.startsWith("{")) {
    try {
      const data = JSON.parse(trimmed) as Partial<GuestQrPayload>;
      if (data.kind !== "guest") return {};
      parsed = guestPayloadFromUnknown(data);
    } catch {
      return { error: "This QR code could not be read." };
    }
  } else {
    return {};
  }
  if (parsed.error || !parsed.claim) return parsed;
  try {
    const claim = parsed.claim;
    const recovered = recoverGuestSigner(claim);
    if (recovered.toLowerCase() !== claim.attendee.toLowerCase()) {
      return { error: "This guest ticket signature is not valid." };
    }
    if (claim.deadline * 1000 < Date.now()) {
      return { error: "This guest ticket has expired." };
    }
    return { claim };
  } catch {
    return { error: "This QR code could not be read." };
  }
}

export async function guestCheckInAvailable() {
  try {
    return Boolean(await ticketsContract().guestCheckInSupported());
  } catch {
    return false;
  }
}

export async function loadGuestTicketId(eventId: bigint, attendee: string) {
  try {
    const ticketId = BigInt(await ticketsContract().guestTicketOf(eventId, attendee));
    return ticketId > 0n ? ticketId : null;
  } catch {
    return null;
  }
}
