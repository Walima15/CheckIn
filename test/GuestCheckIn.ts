import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { expect } from "chai";
import { ethers } from "hardhat";

describe("Guest check-in", function () {
  async function deployFixture() {
    const [owner, organizer, buyer, other] = await ethers.getSigners();
    const guest = ethers.Wallet.createRandom().connect(ethers.provider);

    const events = await ethers.deployContract("CheckInEvents");
    const rewards = await ethers.deployContract("CheckInRewards");
    const tickets = await ethers.deployContract("CheckInTickets", [
      await events.getAddress(),
      await rewards.getAddress(),
    ]);

    await events.setTicketsContract(await tickets.getAddress());
    await rewards.setTicketsContract(await tickets.getAddress());

    return { events, rewards, tickets, owner, organizer, buyer, other, guest };
  }

  async function createEvent(
    events: Awaited<ReturnType<typeof deployFixture>>["events"],
    organizer: Awaited<ReturnType<typeof deployFixture>>["organizer"],
    overrides: Record<string, unknown> = {},
  ) {
    const now = (await ethers.provider.getBlock("latest"))!.timestamp;
    const input = {
      name: "Zambia Web3 Builders Meetup",
      description: "A demo builders meetup.",
      imageURI: "",
      startTime: now + 3600,
      endTime: now + 7200,
      venue: "Lusaka Innovation Hub",
      location: "Lusaka, Zambia",
      category: "Web3",
      priceWei: 0,
      maxSupply: 100,
      bonusPoints: 5,
      transfersAllowed: false,
      demo: true,
      ...overrides,
    };
    await events.connect(organizer).createEvent(input);
    return (await events.nextEventId()) - 1n;
  }

  async function signGuest(
    tickets: Awaited<ReturnType<typeof deployFixture>>["tickets"],
    guest: ethers.HDNodeWallet,
    eventId: bigint,
    deadline: number,
  ) {
    const network = await ethers.provider.getNetwork();
    return guest.signTypedData(
      {
        name: "CheckInTickets",
        version: "1",
        chainId: network.chainId,
        verifyingContract: await tickets.getAddress(),
      },
      {
        GuestCheckIn: [
          { name: "eventId", type: "uint256" },
          { name: "attendee", type: "address" },
          { name: "deadline", type: "uint256" },
        ],
      },
      { eventId, attendee: guest.address, deadline },
    );
  }

  it("lets an organizer sponsor a wallet-free check-in and keeps reports consistent", async function () {
    const { events, rewards, tickets, organizer, guest } = await loadFixture(deployFixture);
    const eventId = await createEvent(events, organizer);
    const deadline = (await ethers.provider.getBlock("latest"))!.timestamp + 3600;
    const signature = await signGuest(tickets, guest, eventId, deadline);

    await expect(tickets.connect(organizer).sponsorGuestCheckIn(eventId, guest.address, deadline, signature))
      .to.emit(tickets, "GuestTicketSponsored")
      .and.to.emit(tickets, "TicketCheckedIn")
      .and.to.emit(rewards, "ProofOfAttendanceCreated");

    const ticketId = 1n;
    expect(await tickets.ownerOf(ticketId)).to.equal(guest.address);
    expect(await tickets.guestTicketOf(eventId, guest.address)).to.equal(ticketId);

    const stored = await events.eventInfo(eventId);
    expect(stored.sold).to.equal(1n);
    expect(stored.checkedIn).to.equal(1n);

    const proof = await rewards.getProof(ticketId);
    expect(proof.valid).to.equal(true);
    expect(proof.attendee).to.equal(guest.address);
    expect(await rewards.points(guest.address)).to.equal(90n);

    const attendees = await tickets.getEventAttendees(eventId);
    expect(attendees.ids.length).to.equal(1);
    expect(attendees.owners[0]).to.equal(guest.address);
    expect(attendees.checkedIn[0]).to.equal(true);
  });

  it("rejects reused QR claims, forged signatures, paid events, and non-organizers", async function () {
    const { events, tickets, organizer, buyer, guest } = await loadFixture(deployFixture);
    const eventId = await createEvent(events, organizer, { maxSupply: 2 });
    const deadline = (await ethers.provider.getBlock("latest"))!.timestamp + 3600;
    const signature = await signGuest(tickets, guest, eventId, deadline);

    await expect(
      tickets.connect(buyer).sponsorGuestCheckIn(eventId, guest.address, deadline, signature),
    ).to.be.revertedWithCustomError(tickets, "NotOrganizer");

    await tickets.connect(organizer).sponsorGuestCheckIn(eventId, guest.address, deadline, signature);
    await expect(
      tickets.connect(organizer).sponsorGuestCheckIn(eventId, guest.address, deadline, signature),
    ).to.be.revertedWithCustomError(tickets, "AlreadyCheckedIn");

    const otherGuest = ethers.Wallet.createRandom().connect(ethers.provider);
    const forged = await signGuest(tickets, otherGuest, eventId, deadline);
    await expect(
      tickets.connect(organizer).sponsorGuestCheckIn(eventId, guest.address, deadline, forged),
    ).to.be.revertedWithCustomError(tickets, "InvalidSignature");

    const paidId = await createEvent(events, organizer, { priceWei: ethers.parseEther("0.01") });
    const paidSig = await signGuest(tickets, otherGuest, paidId, deadline);
    await expect(
      tickets.connect(organizer).sponsorGuestCheckIn(paidId, otherGuest.address, deadline, paidSig),
    ).to.be.revertedWithCustomError(tickets, "GuestPaidEvent");
  });

  it("does not consume supply until the organizer scans, and still respects sell-out", async function () {
    const { events, tickets, organizer, guest } = await loadFixture(deployFixture);
    const eventId = await createEvent(events, organizer, { maxSupply: 1 });
    expect((await events.eventInfo(eventId)).sold).to.equal(0n);

    const deadline = (await ethers.provider.getBlock("latest"))!.timestamp + 3600;
    const signature = await signGuest(tickets, guest, eventId, deadline);
    await tickets.connect(organizer).sponsorGuestCheckIn(eventId, guest.address, deadline, signature);

    const late = ethers.Wallet.createRandom().connect(ethers.provider);
    const lateSig = await signGuest(tickets, late, eventId, deadline);
    await expect(
      tickets.connect(organizer).sponsorGuestCheckIn(eventId, late.address, deadline, lateSig),
    ).to.be.revertedWithCustomError(events, "SoldOut");
  });

  it("lets a guest claim the ticket and points to a real wallet after check-in", async function () {
    const { events, rewards, tickets, organizer, buyer, guest } = await loadFixture(deployFixture);
    const eventId = await createEvent(events, organizer);
    const deadline = (await ethers.provider.getBlock("latest"))!.timestamp + 3600;
    const signature = await signGuest(tickets, guest, eventId, deadline);
    await tickets.connect(organizer).sponsorGuestCheckIn(eventId, guest.address, deadline, signature);

    const claimSig = await guest.signTypedData(
      {
        name: "CheckInTickets",
        version: "1",
        chainId: (await ethers.provider.getNetwork()).chainId,
        verifyingContract: await tickets.getAddress(),
      },
      {
        ClaimToWallet: [
          { name: "ticketId", type: "uint256" },
          { name: "from", type: "address" },
          { name: "to", type: "address" },
          { name: "deadline", type: "uint256" },
        ],
      },
      { ticketId: 1n, from: guest.address, to: buyer.address, deadline },
    );

    await expect(tickets.connect(buyer).claimToWallet(1n, buyer.address, deadline, claimSig))
      .to.emit(tickets, "TicketClaimed");

    expect(await tickets.ownerOf(1n)).to.equal(buyer.address);
    expect(await rewards.points(guest.address)).to.equal(0n);
    expect(await rewards.points(buyer.address)).to.equal(90n);
    expect((await rewards.getProof(1n)).attendee).to.equal(buyer.address);
    expect(await rewards.checkInCount(buyer.address)).to.equal(1n);
    expect(await tickets.guestTicketOf(eventId, buyer.address)).to.equal(1n);

    const attendees = await tickets.getEventAttendees(eventId);
    expect(attendees.owners[0]).to.equal(buyer.address);
    expect(attendees.checkedIn[0]).to.equal(true);
  });

  it("keeps the existing wallet purchase and check-in flow", async function () {
    const { events, tickets, organizer, buyer } = await loadFixture(deployFixture);
    const eventId = await createEvent(events, organizer, { priceWei: ethers.parseEther("0.01"), transfersAllowed: true });
    await tickets.connect(buyer).buyTicket(eventId, { value: ethers.parseEther("0.01") });
    await tickets.connect(organizer).checkIn(1n);
    expect(await tickets.ownerOf(1n)).to.equal(buyer.address);
    expect((await tickets.getTicket(1n)).checkedIn).to.equal(true);
  });
});
