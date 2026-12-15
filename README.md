# Vouch

Banks can verify who you send money to. Solana can't. Vouch changes that.

Vouch is a native Android app that brings bank-style Confirmation of Payee to Solana: give your wallet a name, verify who you're paying before you sign, and avoid address poisoning and fake tokens. It sits between you and your wallet, shows a verdict, and only then asks your wallet to sign. Keys never enter the app; they stay in the Seed Vault on a Seeker or in whichever wallet you connect.

[Download the APK](https://github.com/web3charlee/vouch/releases/latest)

## What it does

- **Names for wallets.** Register a name like `yourname.vouch`, signed by your wallet. People can pay the name instead of a long address, and Vouch confirms the name matches the invoice before money moves.
- **Checks the recipient.** Flags addresses that copy the start and end of your own address, a saved payee, an address you have paid, or one that has sent you funds (address poisoning), addresses that have only ever sent you funds, and an invoice name that doesn't match the name tied to the address.
- **Checks the token.** Catches impostor tokens (a fake "USDC"), shows the USD value you are moving, and warns on tokenized real-world assets.
- **Token X-ray.** For any token, shows CoinGecko onchain data: liquidity, how old its first pool is, number of holders, how much the top 10 own, and whether the creator can still mint or freeze. For unlisted tokens this feeds straight into the verdict.
- **Gives a verdict before signing.** Cleared, Hold on or Don't send, with plain-English notes. A forged address is shown side by side with the real one. Don't send cannot be signed; Hold needs an explicit confirmation.
- **Live markets before you connect.** The landing page shows live CoinGecko prices with logos for SOL, Seeker (SKR), the major chains and popular Solana tokens.
- **Scans.** A full-screen QR scanner that accepts only Solana addresses, names and Solana Pay links, with paste from clipboard and a torch.
- **Wallet screens.** Holdings priced in USD with spam tokens hidden behind a toggle, Receive with a QR code and optional requested amount, saved payees, and safe-send and scams-stopped counters.
- **Watches incoming activity.** An activity feed flags lookalike senders and unlisted tokens from strangers, with alerts when one arrives.
- **Leaves an onchain receipt.** Optionally attaches a memo to the transfer recording the verdict it was sent under.
- **Seeker extras.** Detects a Seeker Genesis Token (verified by mint authority, metadata pointer and group membership) and SKR holdings, shows a Seeker badge and gives a longer activity history.
- **Made for iOS-style calm on Android.** Translucent glass cards, large titles and light and dark themes that follow your phone.
- **Works with any Mobile Wallet Adapter wallet,** such as Solflare, the Seed Vault on a Seeker, or the Solana Mobile Fake Wallet.

## Screenshots
<p align="center">
  <img src="01-landing.png" width="180" alt="Landing" />
  <img src="03-wallet.png" width="180" alt="Wallet" />
  <img src="04-send.png" width="180" alt="Send" />
  <img src="05-receive.png" width="180" alt="Receive" />
  <img src="02-you-name.png" width="180" alt="Your .vouch name" />
</p>
<!-- 2-4 screenshots or GIFs -->

## How CoinGecko API is used

- Live markets: prices, 24h change and logos for SOL, SKR, the major chains and Solana tokens (coins markets endpoint). SKR is resolved through CoinGecko's search.
- Token prices and USD values for every holding and for the amount being sent (simple price and token price endpoints).
- Verifying a token is the real one: coin-by-contract lookup and symbol search, then the coin's Solana address, so a counterfeit mint is caught.
- Token X-ray: CoinGecko onchain token info, token data and pools for Solana, used for liquidity, pool age, holder distribution and mint and freeze authority.
- Category data to flag tokenized real-world assets.
- Listing status, to flag unlisted tokens from strangers in the activity feed.

All calls go through a small proxy in `server/`, so no API key ships in the APK. Price and token data by CoinGecko.

## How Solana Mobile is used

- Mobile Wallet Adapter to authorize and to sign and send SOL and SPL token transfers (including Token-2022), and to sign name registrations, built in the app.
- Seed Vault signing on a Seeker, so private keys never reach the app.
- Seeker Genesis Token and SKR detection for the Seeker badge and perks.
- Camera QR scanning of addresses, names and Solana Pay links, and Android notifications.

## Project layout

- The repository root is the native Android app (Expo, React Native, TypeScript): `App.tsx` and `src/`.
- `server/`: the proxy that holds the CoinGecko key and the Solana RPC, and exposes the checks, portfolio, markets, X-ray, names, activity and Seeker perk endpoints.

## Run
1. Install the APK from the latest release, then connect with Solflare or the Solana Mobile Fake Wallet.
2. To run from source: in server/, run COINGECKO_API_KEY=... SOLANA_RPC=... node vouch.js. In the app root, copy .env.example to .env, set EXPO_PUBLIC_API_URL, then run npx expo run:android.
