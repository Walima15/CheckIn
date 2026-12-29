# Fuji deployment

## Current live addresses (keep these)

These are the contracts verified on Fuji and wired into the live site. Wallet purchase and organizer check-in still use them. They cannot mint a ticket to a phone that has no wallet or AVAX.

| Contract | Address |
| --- | --- |
| CheckInEvents | `0xa73dB4E4A3609D94433969C12815d0ABA80027f0` |
| CheckInTickets | `0xb90f9697e5B0eA8B341b7E41550CE8b905F245f3` |
| CheckInRewards | `0x59db728BfAaEA06A92e7825F8c1A5EEc855F57AE` |

Deploy block: `63495672`. Deployer: `0x5dbc0C4E62706d1bBfAba7D67d4Bbf823c800B76`.

Wallet-free check-in needs a **new deploy of all three contracts**. Events and Rewards already point at the live ticket contract, and wiring ownership was renounced, so the ticket contract cannot be upgraded in place. This environment does not have the deployer key, so the new contracts were not deployed and `src/config/deployed.json` still points at the live addresses above.

To enable wallet-free check-in later: put the deployer `PRIVATE_KEY` in `.env`, run `npm run contracts:deploy`, verify the new addresses, update `src/config/deployed.json`, and keep the table above as the previous deployment.

## Original deploy notes

Deployed on 29 December 2026 to Avalanche Fuji C-Chain (chain id 43113).

The deployer private key is only in this environment's gitignored `.env`. It is not in git and it is not in this note.

## Deployer

| | |
| --- | --- |
| Address | `0x5dbc0C4E62706d1bBfAba7D67d4Bbf823c800B76` |
| Network | Avalanche Fuji C-Chain |
| Chain ID | 43113 |
| RPC | `https://api.avax-test.network/ext/bc/C/rpc` |
| Explorer | https://testnet.snowtrace.io/address/0x5dbc0C4E62706d1bBfAba7D67d4Bbf823c800B76 |
| Balance after deploy and smoke test | 0.49949277986991856 AVAX |

## Contracts

Deploy block: `63495672`. These addresses are also in `src/config/deployed.json` and `deployments/fuji.json`.

| Contract | Address | Explorer | Verification |
| --- | --- | --- | --- |
| CheckInEvents | `0xa73dB4E4A3609D94433969C12815d0ABA80027f0` | https://testnet.snowtrace.io/address/0xa73dB4E4A3609D94433969C12815d0ABA80027f0 | Verified on Snowtrace / Routescan |
| CheckInRewards | `0x59db728BfAaEA06A92e7825F8c1A5EEc855F57AE` | https://testnet.snowtrace.io/address/0x59db728BfAaEA06A92e7825F8c1A5EEc855F57AE | Verified on Snowtrace / Routescan |
| CheckInTickets | `0xb90f9697e5B0eA8B341b7E41550CE8b905F245f3` | https://testnet.snowtrace.io/address/0xb90f9697e5B0eA8B341b7E41550CE8b905F245f3 | Verified on Snowtrace / Routescan |

CheckInTickets was constructed with the events address and the rewards address. Both registries point at the ticket contract, and the one-time wiring owner was renounced (`owner()` is the zero address).

Sourcify was not used. The installed Hardhat verify plugin still calls Sourcify API v1, which has been removed.

## Smoke test

The deployer created a free event, bought ticket `CHK-000001`, and checked it in.

| Step | Transaction |
| --- | --- |
| Create event | https://testnet.snowtrace.io/tx/0xb4ddca65b5a0536703ed5b1a6fd202c00c474bef2d7017a5aed31846f9741cb7 |
| Buy ticket | https://testnet.snowtrace.io/tx/0x6cdedb5939992fcd5a3e25034a6f3a2c3dc144758e7adec8212e4621ca0324af |
| Check in | https://testnet.snowtrace.io/tx/0xfab663a77187f401aa4b0b35fdd411974b45bcd62eb5e94d349a5a7fc7de722f |

The ticket is checked in and the deployer has 90 points (10 purchase + 50 check-in + 25 participation + 5 event bonus).

That smoke-test event is organized by the deployer. A reviewer checking in a new ticket needs to be the organizer of the event they created.

## Demo

Use a Core wallet you control. Fund it with Fuji testnet AVAX, connect it, switch to Avalanche Testnet, and publish an event from **Events → Preview sample**. You are the organizer of events that wallet creates, so check-in works.

## Frontend

The site reads Fuji from `src/config/network.ts` and the addresses above from `src/config/deployed.json`. Optional `VITE_CHECKIN_*` variables override those addresses.

```bash
npm run build
npm run preview
```

Display names and page-view counts need the local API (`npm run dev:all` or `npm run server`). Ticket purchase, check-in, and rewards talk to Fuji from the browser wallet.
