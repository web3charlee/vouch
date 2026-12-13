Vouch

Confirmation of Payee for Solana, as a native Android app. Banks confirm who a payment is going to before the money leaves. Solana doesn't, and address poisoning and fake tokens exploit that. Vouch sits between you and your wallet: it checks the recipient and the token, shows a verdict, and only then asks your wallet to sign. Keys never enter the app; they stay in the Seed Vault on a Seeker or in whichever wallet you connect.

Download the APK

What it does
Live markets before you connect. The landing page shows live CoinGecko prices with logos for SOL, Seeker (SKR), the major chains (BTC, ETH, BNB, AVAX, SUI, TRX, TON) and popular Solana tokens.
Checks the recipient. Flags addresses that copy the start and end of one you have paid (address poisoning), addresses that have only ever sent you funds, and an invoice name that doesn't match the name tied to the address.
Checks the token. Catches impostor tokens (a fake "USDC"), shows the USD value you are moving, and warns on tokenized real-world assets.
Gives a verdict before signing. Cleared, Hold on or Don't send, with plain-English notes. A forged address is shown side by side with the real one. Don't send cannot be signed; Hold needs an explicit confirmation.
Scans. A full-screen QR scanner that only accepts Solana addresses and Solana Pay links, with paste from clipboard and a torch.
Wallet screens. Holdings priced in USD with spam tokens hidden behind a toggle, Receive with a QR code and optional requested amount, saved payees, and safe-send and scams-stopped counters.
Watches incoming activity. An activity feed flags lookalike senders and unlisted tokens from strangers, with alerts when one arrives.
Leaves an onchain receipt. Optionally attaches a memo to the transfer recording the verdict it was sent under.
Seeker extras. Detects a Seeker Genesis Token (verified by mint authority, metadata pointer and group membership) and SKR holdings, shows a Seeker badge and gives a longer activity history.
Works with any Mobile Wallet Adapter wallet, such as Solflare, the Seed Vault on a Seeker, or the Solana Mobile Fake Wallet.
Screenshots
<!-- 2-4 screenshots or GIFs -->
How CoinGecko API is used
Live markets: prices, 24h change and logos for SOL, SKR, the major chains and Solana tokens (coins markets endpoint). SKR is resolved through CoinGecko's search.
Token prices and USD values for every holding and for the amount being sent (simple price and token price endpoints).
Verifying a token is the real one: coin-by-contract lookup and symbol search, then the coin's Solana address, so a counterfeit mint is caught.
Category data to flag tokenized real-world assets.
Listing status, to flag unlisted tokens from strangers in the activity feed.

All calls go through a small proxy in server/, so no API key ships in the APK. Price and token data by CoinGecko.

How Solana Mobile is used
Mobile Wallet Adapter to authorize and to sign and send SOL and SPL token transfers (including Token-2022), built in the app.
Seed Vault signing on a Seeker, so private keys never reach the app.
Seeker Genesis Token and SKR detection for the Seeker badge and perks.
Camera QR scanning of addresses and Solana Pay links, and Android notifications.
Project layout
The repository root is the native Android app (Expo, React Native, TypeScript): App.tsx and src/.
server/: the proxy that holds the CoinGecko key and the Solana RPC, and exposes the checks, portfolio, markets, activity and Seeker perk endpoints.