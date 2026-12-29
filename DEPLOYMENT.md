# Fuji deployment

Redeployed on 29 December 2026 to Avalanche Fuji C-Chain (chain id 43113) so wallet-free guest check-in works. The previous contracts could not mint a ticket to a phone with no wallet.

The deployer private key is only in this environment's gitignored `.env`. It is not in git and it is not in this note.

## Deployer

| | |
| --- | --- |
| Address | `0x5dbc0C4E62706d1bBfAba7D67d4Bbf823c800B76` |
| Network | Avalanche Fuji C-Chain |
| Chain ID | 43113 |
| RPC | `https://api.avax-test.network/ext/bc/C/rpc` |
| Explorer | https://testnet.snowtrace.io/address/0x5dbc0C4E62706d1bBfAba7D67d4Bbf823c800B76 |
| Balance after redeploy and smoke test | 0.499492778253856355 AVAX |

## Current contracts

Deploy block: `63525479`. These addresses are also in `src/config/deployed.json` and `deployments/fuji.json`.

| Contract | Address | Explorer | Verification |
| --- | --- | --- | --- |
| CheckInEvents | `0x433c5606bb27c520D5d81a945E3b67B6c4749B7F` | https://testnet.snowtrace.io/address/0x433c5606bb27c520D5d81a945E3b67B6c4749B7F | Verified on Snowtrace / Routescan |
| CheckInTickets | `0x5DeD1bBd188CB2ea40a8491CeB3348F6329fbDd4` | https://testnet.snowtrace.io/address/0x5DeD1bBd188CB2ea40a8491CeB3348F6329fbDd4 | Verified on Snowtrace / Routescan |
| CheckInRewards | `0x7fDD9234CD77739a0fC0dE14C2A13B4745327ddd` | https://testnet.snowtrace.io/address/0x7fDD9234CD77739a0fC0dE14C2A13B4745327ddd | Verified on Snowtrace / Routescan |

CheckInTickets was constructed with the events address and the rewards address. Both registries point at the ticket contract, and the one-time wiring owner was renounced. `guestCheckInSupported()` returns true.

## Previous deployment

These contracts remain on Fuji, but the site no longer points at them. They cannot sponsor a wallet-free mint and check-in.

| Contract | Address | Explorer |
| --- | --- | --- |
| CheckInEvents | `0xa73dB4E4A3609D94433969C12815d0ABA80027f0` | https://testnet.snowtrace.io/address/0xa73dB4E4A3609D94433969C12815d0ABA80027f0 |
| CheckInTickets | `0xb90f9697e5B0eA8B341b7E41550CE8b905F245f3` | https://testnet.snowtrace.io/address/0xb90f9697e5B0eA8B341b7E41550CE8b905F245f3 |
| CheckInRewards | `0x59db728BfAaEA06A92e7825F8c1A5EEc855F57AE` | https://testnet.snowtrace.io/address/0x59db728BfAaEA06A92e7825F8c1A5EEc855F57AE |

Previous deploy block: `63495672`.

## Smoke test

The deployer created free event 1. A guest device key signed an EIP-712 `GuestCheckIn` claim. The organizer submitted `sponsorGuestCheckIn`, which minted ticket 1 to the guest key and checked it in. A second scan of the same claim reverted. The deployer then bought ticket 2 with the normal `buyTicket` path and checked it in.

| Step | Transaction |
| --- | --- |
| Create event | https://testnet.snowtrace.io/tx/0x07f5c984b544adb750de37bab3444d5c3b5613f34bcb254281eeeebbc80b7405 |
| Sponsored guest mint and check-in | https://testnet.snowtrace.io/tx/0x375f6836b3d07f9d0bf67937a9242c42dda21c7226359eb119714dd1cbc6e79f |
| Buy ticket | https://testnet.snowtrace.io/tx/0xc24e9b9a7dc06c563cf111326c132a0a00e928bcf63f9e60974ff10060967a22 |
| Wallet check-in | https://testnet.snowtrace.io/tx/0xdbb528dde1c9e342a386216ace7818d992101ded07d6d03eba88e77f80fb3d86 |

Guest ticket 1 is owned by `0x355b766613d1f24e15979EC9018622475862023d` and is checked in. The guest has 90 points. Wallet ticket 2 is owned by the deployer and is checked in.

## Demo

Use a Core wallet you control. Fund it with Fuji testnet AVAX, connect it, switch to Avalanche Testnet, and publish a free event. A phone with no wallet can tap **Get ticket without a wallet**. At the door, scan that QR with the organizer wallet.

## Frontend

The site reads Fuji from `src/config/network.ts` and the current addresses from `src/config/deployed.json`. Optional `VITE_CHECKIN_*` variables override those addresses.

```bash
npm run build
npm run preview
```

Display names and page-view counts need the local API (`npm run dev:all` or `npm run server`). Ticket purchase, guest check-in, and rewards talk to Fuji from the browser.
