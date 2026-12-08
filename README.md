# Vouch

Confirmation of Payee for Solana, as a native Android app. Banks confirm who a payment is going to before the money leaves. Solana doesn't, and address poisoning and fake tokens exploit that. Vouch sits between you and your wallet: it checks the recipient and the token, shows a verdict, and only then asks your wallet to sign. Keys never enter the app; they stay in the Seed Vault on a Seeker or in whichever wallet you connect.

## What it does

- **Checks the recipient.** Flags addresses that copy the start and end of one you have paid (address poisoning), addresses that have only ever sent you funds, and an invoice name that doesn't match the name tied to the address.
- **Checks the token.** Catches impostor tokens (a fake "USDC"), shows the USD value you are moving, and warns on tokenized real-world assets.
- **Gives a verdict before signing.** Cleared, Hold up or Denied, with plain-English reasons. Denied cannot be sent; Hold needs an explicit confirmation.
- **Scans.** Point the camera at a payee's QR code or a Solana Pay link.
- **Wallet screens.** Holdings priced in USD, Receive with a QR code and optional requested amount, and saved payees.
- **Watches your incoming activity.** An activity feed flags lookalike senders and unlisted tokens from strangers, and push alerts tell you when one arrives.
- **Leaves an onchain receipt.** Optionally attaches a memo to the transfer recording the verdict it was sent under.
- **Seeker extras.** Detects a Seeker Genesis Token (verified by mint authority, metadata pointer and group membership) and SKR holdings, shows a Seeker badge and gives a longer activity history.

## How CoinGecko API is used

- Token prices and USD values for every holding and for the amount being sent (simple price and token price endpoints).
- Verifying a token is the real one: coin-by-contract lookup and symbol search, then the coin's Solana address, so a counterfeit mint is caught.
- Category data to flag tokenized real-world assets.
- Listing status, to flag unlisted tokens from strangers in the activity feed.
- SKR's mint address is resolved from CoinGecko's listing.

All calls go through a small proxy, so no API key ships in the app. Price and token data by CoinGecko.

## How Solana Mobile is used

- Mobile Wallet Adapter to authorize and to sign and send SOL and SPL token transfers (including Token-2022), built in the app.
- Seed Vault signing on a Seeker, so private keys never reach the app.
- Seeker Genesis Token and SKR detection for the Seeker badge and perks.
- Camera QR scanning of addresses and Solana Pay links, and Android push notifications.

## Credits

The name-matching logic is adapted from QVault, an earlier unfinished project by the same author. Everything else is new.
