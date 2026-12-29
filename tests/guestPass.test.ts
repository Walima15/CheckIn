import { afterEach, describe, expect, it } from "vitest";
import { ethers } from "ethers";
import { addresses } from "@/config/network";
import {
  GUEST_DEVICE_KEY,
  getOrCreateGuestDevice,
  guestQrValue,
  parseGuestQr,
  readGuestDevice,
  registerGuestClaim,
  signGuestCheckIn,
} from "@/services/guestPass";
import { parseTicketQr } from "@/services/contracts";

afterEach(() => {
  localStorage.clear();
});

describe("guest pass", () => {
  it("creates a device key on this phone and never needs a seed phrase", async () => {
    const first = getOrCreateGuestDevice();
    const second = getOrCreateGuestDevice();
    expect(first.address).to.equal(second.address);
    expect(readGuestDevice()?.privateKey).to.equal(first.privateKey);
    expect(localStorage.getItem(GUEST_DEVICE_KEY)).to.include(first.privateKey);
    expect(ethers.isAddress(first.address)).to.equal(true);
  });

  it("registers one free claim per event and builds a signed QR", async () => {
    const claim = await registerGuestClaim({
      eventId: 7n,
      eventName: "Lusaka Meetup",
      venue: "Hub",
      location: "Lusaka",
      startTime: 1_800_000_000,
      endTime: 1_900_000_000,
      priceWei: 0n,
    });
    const again = await registerGuestClaim({
      eventId: 7n,
      eventName: "Lusaka Meetup",
      venue: "Hub",
      location: "Lusaka",
      startTime: 1_800_000_000,
      endTime: 1_900_000_000,
      priceWei: 0n,
    });
    expect(again.signature).to.equal(claim.signature);

    const qr = guestQrValue(claim);
    const parsed = parseTicketQr(qr);
    expect(parsed.guest?.eventId).to.equal("7");
    expect(parseGuestQr(qr).claim?.attendee).to.equal(claim.attendee);
  });

  it("rejects a forged guest QR and paid-event registration", async () => {
    await expect(
      registerGuestClaim({
        eventId: 1n,
        eventName: "Paid",
        venue: "Hub",
        location: "Lusaka",
        startTime: 1,
        endTime: 2,
        priceWei: 1n,
      }),
    ).rejects.toThrow(/free events/);

    const device = getOrCreateGuestDevice();
    const deadline = 1_900_000_000;
    const signature = await signGuestCheckIn({
      eventId: 3,
      attendee: device.address,
      deadline,
      privateKey: device.privateKey,
    });
    const forged = JSON.stringify({
      v: 2,
      kind: "guest",
      network: "avalanche-testnet",
      chainId: 43113,
      tickets: addresses.tickets,
      eventId: "3",
      attendee: device.address,
      deadline,
      signature: signature.replace(/[0-9a-f]$/, (char) => (char === "a" ? "b" : "a")),
    });
    expect(parseGuestQr(forged).error).to.match(/signature|could not be read/i);
  });
});
