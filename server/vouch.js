#!/usr/bin/env node
// VOUCH: Confirmation of Payee for Solana. One file, no dependencies, Node 18+.
//   node vouch.js                      start the app on :3000 (sample data until you set a key)
//   node vouch.js check --from W --to ADDR [--name N] [--amount 250] [--mint M] [--expect USDC]
//                                      CLI for AI agents: prints CLEAR/HOLD/STOP, exits 0/2/3
//   node vouch.js test                 self-test of the decision logic
// Env: COINGECKO_API_KEY, CG_PLAN (pro|demo), SOLANA_RPC (use a Helius URL), PORT, DEMO=1
// Agent rule: STOP = do not sign. HOLD = get explicit user confirmation. Never retry with changed inputs for a better verdict.
'use strict';
const http = require('http'), fs = require('fs');

// ---------- core: pure logic ----------
const isAddress = (s) => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
const short = (a, h = 4, t = 4) => (a.length <= h + t + 1 ? a : a.slice(0, h) + '…' + a.slice(-t));
const shared = (a, b, end) => { let n = 0; while (n < a.length && n < b.length && a[end ? a.length - 1 - n : n] === b[end ? b.length - 1 - n : n]) n++; return n; };
// Base58 is case-sensitive: a random address matches 3 leading + 3 trailing characters about 1 in 58^6 (38 billion).
function findLookalikes(target, known, minP = 3, minS = 3) {
  if (!isAddress(target)) return [];
  return known.filter((k) => isAddress(k.address) && k.address !== target)
    .map((k) => ({ ...k, p: shared(target, k.address, false), s: shared(target, k.address, true) }))
    .filter((k) => k.p >= minP && k.s >= minS).sort((x, y) => y.p + y.s - x.p - x.s);
}
const LEGAL = /\b(ltd|limited|llc|inc|incorporated|corp|corporation|plc|gmbh|co|company|sa|nv|bv)\b/g;
const norm = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(LEGAL, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
function jw(a, b) {
  if (a === b) return 1; if (!a || !b) return 0;
  const r = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1), am = Array(a.length).fill(false), bm = Array(b.length).fill(false);
  let m = 0;
  for (let i = 0; i < a.length; i++) for (let j = Math.max(0, i - r); j < Math.min(b.length, i + r + 1); j++) if (!bm[j] && a[i] === b[j]) { am[i] = bm[j] = true; m++; break; }
  if (!m) return 0;
  let t = 0, k = 0;
  for (let i = 0; i < a.length; i++) { if (!am[i]) continue; while (!bm[k]) k++; if (a[i] !== b[k]) t++; k++; }
  const s = (m / a.length + m / b.length + (m - t / 2) / m) / 3; let l = 0;
  while (l < 4 && a[l] && a[l] === b[l]) l++;
  return s + l * 0.1 * (1 - s);
}
const compareNames = (x, y) => { const a = norm(x), b = norm(y), s = a === b ? 1 : jw(a, b); return s === 1 ? 'MATCH' : s >= 0.9 ? 'CLOSE_MATCH' : 'NO_MATCH'; };

const KIND = { paid: 'an address you’ve paid before', saved: 'one of your saved payees', own: 'your own wallet address', seen: 'an address that has sent you funds' };
function decide(f) {
  const R = [], add = (level, text) => R.push({ level, text }), a = f.address, s = f.asset;
  if (!a.valid) add('stop', 'That doesn’t look like a valid Solana address.');
  else {
    if (a.lookalikes.length) { const k = a.lookalikes[0]; add('stop', `Forgery suspected. This copies ${k.p} characters at the start and ${k.s} at the end of ${short(k.address)}, ${KIND[k.kind] || 'an address you know'}. That is how address poisoning works.`); }
    if (a.onlyInbound) add('stop', 'This address has only ever sent you funds and you have never paid it. Unsolicited dust from a stranger is a common poisoning trick.');
    if (a.nameVerdict === 'NO_MATCH') add('stop', `The name you entered doesn’t match “${a.registered}”, the name tied to this address.`);
    else if (a.nameVerdict === 'CLOSE_MATCH') add('warn', `Close, not exact: this address is tied to “${a.registered}”. Confirm that is who you mean.`);
    else if (a.nameVerdict === 'UNVERIFIED') add('warn', 'No public name is tied to this address, so the name you entered can’t be confirmed. Check it another way.');
    else if (a.nameVerdict === 'MATCH') add('ok', `The name matches “${a.registered}”.`);
    if (a.known) add('ok', 'You have paid this address before.'); else if (!a.lookalikes.length) add('info', 'First payment to this address.');
  }
  if (s.status === 'impostor') add('stop', `Counterfeit currency. This isn’t the real ${s.expected}; the genuine mint is ${short(s.canonical, 6, 6)}.`);
  else if (s.status === 'unlisted') add('warn', 'CoinGecko doesn’t list this token, so there is nothing to verify it against.');
  else if (s.status === 'verified') add('ok', `${s.name} (${s.symbol}) is listed on CoinGecko${s.rank ? ', market cap rank ' + s.rank : ''}.`);
  else if (s.status === 'native') add('info', 'Sending SOL, the native coin.');
  if (s.xray) s.xray.flags.forEach((x) => add(x.level, x.text));
  if (s.rwa) add('warn', 'Tokenized real-world asset. Most only track the price, carry no shareholder rights, and can drift from the real price when markets are closed.');
  if (f.valueUsd >= 1000 && !a.known) add('warn', `About $${Math.round(f.valueUsd).toLocaleString('en')} to a first-time address. Send a small test amount first.`);
  return { verdict: R.some((r) => r.level === 'stop') ? 'STOP' : R.some((r) => r.level === 'warn') ? 'HOLD' : 'CLEAR', reasons: R };
}

// ---------- data: Solana RPC, SNS, CoinGecko ----------
const RPC = process.env.SOLANA_RPC || 'https://api.mainnet-beta.solana.com';
const KEY = process.env.COINGECKO_API_KEY, PRO = (process.env.CG_PLAN || 'pro').toLowerCase() !== 'demo';
const CG = PRO ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
const DEMO = !KEY || process.env.DEMO === '1';
const SNS = 'https://sns-sdk-proxy.bonfida.workers.dev'; // community proxy; verify it is up or swap in @bonfida/spl-name-service
const rpc = async (method, params) => {
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json(); if (j.error) throw new Error(method + ': ' + j.error.message); return j.result;
};
const cg = async (p) => {
  const r = await fetch(CG + p, { headers: { accept: 'application/json', [PRO ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key']: KEY } });
  if (r.status === 404) return null; if (!r.ok) throw new Error('CoinGecko ' + p.split('?')[0] + ' returned ' + r.status); return r.json();
};
const sns = async (p) => { try { const j = await (await fetch(SNS + p)).json(); return j.s === 'ok' ? j.result : null; } catch { return null; } };

async function history(from) { // who this wallet paid (sent), and who only ever sent it funds (seen)
  const sigs = (await rpc('getSignaturesForAddress', [from, { limit: 25 }])).filter((s) => !s.err);
  const txs = await Promise.all(sigs.map((s) => rpc('getTransaction', [s.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]).catch(() => null)));
  const sent = new Set(), seen = new Set();
  for (const t of txs) {
    if (!t) continue;
    const keys = t.transaction.message.accountKeys.map((k) => k.pubkey || k), owner = {};
    for (const b of [...(t.meta?.preTokenBalances || []), ...(t.meta?.postTokenBalances || [])]) owner[keys[b.accountIndex]] = b.owner;
    for (const i of [...t.transaction.message.instructions, ...(t.meta?.innerInstructions || []).flatMap((x) => x.instructions)]) {
      const p = i.parsed?.info; if (!p) continue;
      if (i.program === 'system' && i.parsed.type === 'transfer') { if (p.source === from) sent.add(p.destination); else if (p.destination === from) seen.add(p.source); }
      else if (i.program === 'spl-token' && /^transfer/.test(i.parsed.type)) { const d = owner[p.destination], s = owner[p.source]; if (p.authority === from && d) sent.add(d); else if (d === from && s) seen.add(s); }
    }
  }
  return { sent: [...sent], seen: [...seen].filter((a) => !sent.has(a)) };
}
async function canonicalMint(symbol) { // CoinGecko is the registry of what the real asset is
  const hit = ((await cg('/search?query=' + encodeURIComponent(symbol)))?.coins || []).filter((c) => c.symbol.toLowerCase() === symbol.toLowerCase()).sort((a, b) => (a.market_cap_rank || 1e9) - (b.market_cap_rank || 1e9))[0];
  if (!hit) return null;
  return (await cg('/coins/' + hit.id + '?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false'))?.platforms?.solana || null;
}
async function asset(mint, expect) {
  if (!mint || mint.toUpperCase() === 'SOL') return { status: 'native', name: 'Solana', symbol: 'SOL', price: (await cg('/simple/price?ids=solana&vs_currencies=usd'))?.solana?.usd };
  const c = await cg('/coins/solana/contract/' + mint), out = { mint, status: c ? 'verified' : 'unlisted' };
  if (c) Object.assign(out, { name: c.name, symbol: (c.symbol || '').toUpperCase(), price: c.market_data?.current_price?.usd, rank: c.market_cap_rank, rwa: (c.categories || []).some((x) => /tokenized|real.world|rwa/i.test(x)) });
  if (expect) { const canon = await canonicalMint(expect); if (canon && canon !== mint) Object.assign(out, { status: 'impostor', expected: expect.toUpperCase(), canonical: canon }); }
  return out;
}
// sample data so the UI and demo video work with no keys (illustrative, not real)
const D = { from: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', payee: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU', poison: '7xKXPq8vN3mZc2YtRk5HwJdLfB9aXeU6sTnG4yVugAsU', usdc: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', stock: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB' };
const demoAsset = (m, e) => !m || m.toUpperCase() === 'SOL' ? { status: 'native', name: 'Solana', symbol: 'SOL', price: 142.3 }
  : m === D.usdc ? { mint: m, status: 'verified', name: 'USDC', symbol: 'USDC', price: 1, rank: 7 }
  : m === D.stock ? { mint: m, status: 'verified', name: 'Sample tokenized stock', symbol: 'STOCKx', price: 402.7, rank: 900, rwa: true }
  : e ? { mint: m, status: 'impostor', expected: e.toUpperCase(), canonical: D.usdc } : { mint: m, status: 'unlisted' };

async function check({ from, to, name, mint, expect, amount, saved }) {
  let target = (to || '').trim(), via = null;
  if (/\.sol$/i.test(target)) { via = target; target = DEMO ? (target.toLowerCase() === 'acme.sol' ? D.payee : '') : await sns('/resolve/' + target.replace(/\.sol$/i, '')) || ''; }
  else if (/\.vouch$/i.test(target)) { via = target; target = (await resolveName(target.toLowerCase().replace(/\.vouch$/, ''))) || ''; }
  if (!isAddress(from)) throw Object.assign(new Error('Enter your own wallet address in “Bearer wallet”.'), { status: 400 });
  const valid = isAddress(target), savedList = String(saved || '').split(',').filter(isAddress);
  const [h, a0] = await Promise.all([DEMO ? { sent: [D.payee], seen: [D.poison] } : history(from), DEMO ? demoAsset(mint, expect) : asset(mint, expect)]);
  const a = a0.status === 'unlisted' && mint ? { ...a0, xray: await xray(mint).catch(() => null) } : a0;
  const vname = valid ? await nameOf(target) : null;
  const registered = !valid ? null : vname ? vname + '.vouch' : DEMO ? (target === D.payee ? 'Acme Supplies Ltd' : null) : await sns('/favorite-domain/' + target).then((d) => (d ? (d.reverse || d) + '.sol' : null));
  const refs = new Map();
  [...savedList.map((x) => [x, 'saved']), ...h.sent.map((x) => [x, 'paid']), [from, 'own'], ...h.seen.map((x) => [x, 'seen'])].forEach(([x, k]) => { if (!refs.has(x)) refs.set(x, k); });
  const known = h.sent.includes(target) || savedList.includes(target);
  const lookalikes = valid && !known ? findLookalikes(target, [...refs].map(([address, kind]) => ({ address, kind }))) : [];
  const facts = { valueUsd: (Number(amount) || 0) * (a.price || 0), asset: a, address: { valid, known, registered, lookalikes, nameVerdict: name ? (registered ? compareNames(name, registered.replace(/\.(sol|vouch)$/i, '')) : 'UNVERIFIED') : null, onlyInbound: valid && !known && h.seen.includes(target) } };
  return { ...decide(facts), to: target, via, asset: a, valueUsd: facts.valueUsd, lookalike: lookalikes[0] || null, paid: h.sent.length, demo: DEMO };
}


// ---------- portfolio for the mobile app ----------
const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
const demoPortfolio = (address) => {
  const t = [
    { mint: 'SOL', symbol: 'SOL', name: 'Solana', amount: 4.2, decimals: 9, priceUsd: 142.3, valueUsd: 597.66, listed: true },
    { mint: D.usdc, symbol: 'USDC', name: 'USDC', amount: 250, decimals: 6, priceUsd: 1, valueUsd: 250, listed: true },
    { mint: D.stock, symbol: 'STOCKx', name: 'Sample tokenized stock', amount: 2, decimals: 8, priceUsd: 402.7, valueUsd: 805.4, listed: true, rwa: true },
    { mint: 'FakeUSDC1111111111111111111111111111111111', symbol: 'FakeUS…1111', name: 'Unknown token', amount: 1000, decimals: 6, priceUsd: null, valueUsd: null, listed: false },
  ];
  return { mode: 'demo', address, totalUsd: t.reduce((n, x) => n + (x.valueUsd || 0), 0), tokens: t };
};
async function portfolio(address) {
  if (!isAddress(address)) throw Object.assign(new Error('Invalid wallet address.'), { status: 400 });
  if (DEMO) return demoPortfolio(address);
  const [bal, ...accs] = await Promise.all([rpc('getBalance', [address]), ...TOKEN_PROGRAMS.map((p) => rpc('getTokenAccountsByOwner', [address, { programId: p }, { encoding: 'jsonParsed' }]))]);
  const by = {};
  for (const a of accs.flatMap((r) => r.value)) { const i = a.account.data.parsed.info, ta = i.tokenAmount; if (ta.uiAmount > 0) by[i.mint] = { amount: (by[i.mint]?.amount || 0) + ta.uiAmount, decimals: ta.decimals }; }
  const mints = Object.keys(by).slice(0, 25), sol = bal.value / 1e9;
  const solPrice = (await cg('/simple/price?ids=solana&vs_currencies=usd'))?.solana?.usd;
  const prices = mints.length ? (await cg('/simple/token_price/solana?contract_addresses=' + mints.join(',') + '&vs_currencies=usd')) || {} : {};
  const meta = await Promise.all(mints.map((m) => (prices[m]?.usd ? cg('/coins/solana/contract/' + m).catch(() => null) : null)));
  const tokens = mints.map((m, i) => {
    const p = prices[m]?.usd ?? null, c = meta[i];
    return { mint: m, symbol: c ? (c.symbol || '').toUpperCase() : short(m), name: c ? c.name : 'Unknown token', amount: +by[m].amount.toFixed(6), decimals: by[m].decimals, priceUsd: p, valueUsd: p == null ? null : p * by[m].amount, listed: p != null, rwa: !!c && (c.categories || []).some((x) => /tokenized|real.world|rwa/i.test(x)) };
  }).sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));
  tokens.unshift({ mint: 'SOL', symbol: 'SOL', name: 'Solana', amount: +sol.toFixed(6), decimals: 9, priceUsd: solPrice ?? null, valueUsd: solPrice ? sol * solPrice : null, listed: true });
  return { mode: 'live', address, totalUsd: tokens.reduce((n, x) => n + (x.valueUsd || 0), 0), tokens };
}


// ---------- Seeker perks, activity feed, push alerts ----------
const SGT = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te', SGT_AUTH = 'GT2zuHVaZQYZSyQMgJPLzvkmyztfyXg2NJunqFp4p3A4'; // from the Solana Mobile docs
let skrMint = null;
async function isSGT(mint) { // a real Seeker Genesis Token: Token-2022, right mint authority, right metadata pointer, right group
  try {
    const i = (await rpc('getAccountInfo', [mint, { encoding: 'jsonParsed' }]))?.value?.data?.parsed?.info, ex = i?.extensions || [];
    const gm = ex.find((e) => e.extension === 'tokenGroupMember')?.state, mp = ex.find((e) => e.extension === 'metadataPointer')?.state;
    return i?.mintAuthority === SGT_AUTH && gm?.group === SGT && mp?.metadataAddress === SGT;
  } catch { return false; }
}
async function perks(address) {
  if (!isAddress(address)) throw Object.assign(new Error('Invalid wallet address.'), { status: 400 });
  if (DEMO) return { sgt: true, skr: 0, tier: 'seeker', demo: true };
  const r = await rpc('getTokenAccountsByOwner', [address, { programId: TOKEN_PROGRAMS[1] }, { encoding: 'jsonParsed' }]);
  let sgt = false;
  for (const a of r.value) { const i = a.account.data.parsed.info; if (i.tokenAmount.decimals === 0 && i.tokenAmount.uiAmount === 1 && await isSGT(i.mint)) { sgt = true; break; } }
  skrMint = skrMint || (await canonicalMint('SKR').catch(() => null)); // SKR mint comes from CoinGecko's listing
  let skr = 0;
  if (skrMint) { const t = await rpc('getTokenAccountsByOwner', [address, { mint: skrMint }, { encoding: 'jsonParsed' }]).catch(() => null); skr = (t?.value || []).reduce((n, a) => n + (a.account.data.parsed.info.tokenAmount.uiAmount || 0), 0); }
  return { sgt, skr, tier: sgt || skr > 0 ? 'seeker' : 'standard' };
}
const now = () => Math.floor(Date.now() / 1000);
const demoActivity = () => ({ mode: 'demo', items: [
  { sig: 'd1', time: now() - 3600, dir: 'out', counterparty: D.payee, amount: 250, mint: D.usdc, symbol: 'USDC', flag: null },
  { sig: 'd2', time: now() - 1800, dir: 'in', counterparty: D.poison, amount: 0.000001, mint: D.usdc, symbol: 'USDC', flag: 'Lookalike of an address you paid: possible poisoning.' },
  { sig: 'd3', time: now() - 600, dir: 'in', counterparty: '3Qm9Xk2VtYdR7bNfLhJcE5wUaZpGs8KvTnH4yBrCqDeW', amount: 1000, mint: 'FakeUSDC1111111111111111111111111111111111', symbol: 'Unknown token', flag: 'Unlisted token from a stranger: likely dust or a scam.' },
] });
async function activity(address, limit = 15) {
  if (!isAddress(address)) throw Object.assign(new Error('Invalid wallet address.'), { status: 400 });
  if (DEMO) return demoActivity();
  const sigs = (await rpc('getSignaturesForAddress', [address, { limit: Math.min(+limit || 15, 40) }])).filter((s) => !s.err);
  const txs = await Promise.all(sigs.map((s) => rpc('getTransaction', [s.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]).catch(() => null)));
  const items = [];
  txs.forEach((t, n) => {
    if (!t) return;
    const keys = t.transaction.message.accountKeys.map((k) => k.pubkey || k), owner = {}, mintOf = {};
    for (const b of [...(t.meta?.preTokenBalances || []), ...(t.meta?.postTokenBalances || [])]) { owner[keys[b.accountIndex]] = b.owner; mintOf[keys[b.accountIndex]] = b.mint; }
    for (const i of [...t.transaction.message.instructions, ...(t.meta?.innerInstructions || []).flatMap((x) => x.instructions)]) {
      const p = i.parsed?.info; if (!p) continue; let it = null;
      if (i.program === 'system' && i.parsed.type === 'transfer') it = { from: p.source, to: p.destination, amount: p.lamports / 1e9, mint: 'SOL' };
      else if (i.program === 'spl-token' && /^transfer/.test(i.parsed.type)) it = { from: owner[p.source], to: owner[p.destination], amount: p.tokenAmount?.uiAmount ?? Number(p.amount), mint: p.mint || mintOf[p.source] || mintOf[p.destination] };
      if (it && (it.from === address || it.to === address)) items.push({ sig: sigs[n].signature, time: sigs[n].blockTime, dir: it.from === address ? 'out' : 'in', counterparty: it.from === address ? it.to : it.from, amount: it.amount, mint: it.mint });
    }
  });
  const sent = new Set(items.filter((x) => x.dir === 'out').map((x) => x.counterparty)), meta = {};
  await Promise.all([...new Set(items.map((x) => x.mint).filter((m) => m && m !== 'SOL'))].slice(0, 8).map(async (m) => { meta[m] = await cg('/coins/solana/contract/' + m).catch(() => null); }));
  for (const x of items) {
    x.symbol = x.mint === 'SOL' ? 'SOL' : meta[x.mint] ? (meta[x.mint].symbol || '').toUpperCase() : 'Unknown token'; x.flag = null;
    if (x.dir === 'in' && !sent.has(x.counterparty)) {
      if (findLookalikes(x.counterparty, [...sent].map((a) => ({ address: a }))).length) x.flag = 'Lookalike of an address you paid: possible poisoning.';
      else if (x.mint !== 'SOL' && x.mint in meta && !meta[x.mint]) x.flag = 'Unlisted token from a stranger: likely dust or a scam.';
    }
  }
  return { mode: 'live', items };
}
const watchers = new Map(); // address -> { tokens:Set, seen:Set|null } (in memory: re-register after a restart)
async function pushTo(tokens, title, body) {
  await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify([...tokens].map((to) => ({ to, title, body, sound: 'default' }))) }).catch(() => {});
}
function register(address, token) {
  if (!isAddress(address) || !/^Expo(nent)?PushToken\[/.test(token || '')) throw Object.assign(new Error('Bad registration.'), { status: 400 });
  const w = watchers.get(address) || { tokens: new Set(), seen: null }; w.tokens.add(token); watchers.set(address, w);
  return { ok: true, watching: watchers.size };
}
if (!DEMO) setInterval(async () => {
  for (const [address, w] of watchers) {
    try {
      const { items } = await activity(address, 10);
      if (w.seen) for (const x of items) if (x.flag && !w.seen.has(x.sig)) await pushTo(w.tokens, 'Vouch alert', x.flag + ' From ' + short(x.counterparty) + '.');
      w.seen = new Set(items.map((x) => x.sig));
    } catch {}
  }
}, 60000);


// ---------- live markets for the landing page ----------
const CHAINS = ['solana', 'ethereum', 'bitcoin', 'binancecoin', 'avalanche-2', 'sui', 'tron', 'the-open-network'];
const SOLTOK = ['jupiter-exchange-solana', 'bonk', 'dogwifcoin', 'pyth-network', 'jito-governance-token', 'raydium'];
let skrId = null, mcache = { t: 0, body: null };
const demoMarkets = () => {
  const r = (id, symbol, name, price, change24h) => ({ id, symbol, name, image: null, price, change24h });
  const sol = r('solana', 'SOL', 'Solana', 142.3, 2.4), skr = r('seeker', 'SKR', 'Seeker', 0.021, -1.2);
  return { mode: 'demo', updated: Date.now(), hero: [sol, skr], chains: [sol, r('ethereum', 'ETH', 'Ethereum', 3180, 1.1), r('bitcoin', 'BTC', 'Bitcoin', 98400, 0.6), r('binancecoin', 'BNB', 'BNB', 702, -0.4), r('avalanche-2', 'AVAX', 'Avalanche', 38.2, 3.2), r('sui', 'SUI', 'Sui', 4.1, -2.2), r('tron', 'TRX', 'TRON', 0.27, 0.3), r('the-open-network', 'TON', 'Toncoin', 5.9, 1.5)], tokens: [skr, r('jupiter-exchange-solana', 'JUP', 'Jupiter', 0.82, 4.2), r('bonk', 'BONK', 'Bonk', 0.000028, -3.1), r('dogwifcoin', 'WIF', 'dogwifhat', 1.9, 2.7), r('pyth-network', 'PYTH', 'Pyth', 0.31, 1.9), r('raydium', 'RAY', 'Raydium', 2.6, 0.8)] };
};
async function markets(force) {
  if (DEMO) return demoMarkets();
  if (!force && mcache.body && Date.now() - mcache.t < 60000) return mcache.body;
  if (skrId === null) {
    const c = ((await cg('/search?query=SKR').catch(() => null))?.coins || []).filter((x) => (x.symbol || '').toUpperCase() === 'SKR');
    skrId = (c.find((x) => /seeker/i.test(x.name)) || c.sort((a, b) => (a.market_cap_rank || 1e9) - (b.market_cap_rank || 1e9))[0])?.id || '';
  }
  const ids = [...CHAINS, ...(skrId ? [skrId] : []), ...SOLTOK];
  const rows = (await cg('/coins/markets?vs_currency=usd&per_page=50&price_change_percentage=24h&ids=' + ids.join(','))) || [];
  const by = Object.fromEntries(rows.map((x) => [x.id, { id: x.id, symbol: (x.symbol || '').toUpperCase(), name: x.name, image: x.image, price: x.current_price, change24h: x.price_change_percentage_24h }]));
  const pick = (l) => l.map((i) => by[i]).filter(Boolean);
  const body = { mode: 'live', updated: Date.now(), hero: pick(['solana', skrId]), chains: pick(CHAINS), tokens: pick([skrId, ...SOLTOK]) };
  mcache = { t: Date.now(), body };
  return body;
}


// ---------- Vouch names: a wallet signs a memo claiming a name, the proxy verifies it onchain ----------
const NAME_RE = /^[a-z0-9][a-z0-9-]{1,18}[a-z0-9]$/, RESERVED = new Set(['vouch', 'admin', 'solana', 'seeker', 'coingecko', 'support', 'team', 'official', 'wallet', 'bank', 'superteam', 'solflare', 'phantom']);
const KV_URL = process.env.UPSTASH_REDIS_REST_URL, KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN, MEM = new Map(); // set the Upstash vars so names survive restarts
async function kv(cmd) {
  if (!KV_URL) { const [op, k, v, nx] = cmd; if (op === 'GET') return MEM.get(k) ?? null; if (nx === 'NX' && MEM.has(k)) return null; MEM.set(k, v); return 'OK'; }
  const r = await fetch(KV_URL, { method: 'POST', headers: { authorization: 'Bearer ' + KV_TOKEN }, body: JSON.stringify(cmd) });
  return (await r.json()).result;
}
const nameOf = async (address) => (isAddress(address) ? kv(['GET', 'addr:' + address]) : null);
const resolveName = (name) => kv(['GET', 'name:' + name]);
async function nameCheck(raw) {
  const name = String(raw || '').trim().toLowerCase().replace(/\.vouch$/, '');
  if (!NAME_RE.test(name)) return { name, valid: false, available: false, reason: 'Use 3 to 20 letters, numbers or hyphens.' };
  if (RESERVED.has(name)) return { name, valid: true, available: false, reason: 'That name is reserved.' };
  const owner = await resolveName(name);
  return { name, valid: true, available: !owner, owner: owner || null };
}
async function claimName(raw, address, sig) {
  const c = await nameCheck(raw), name = c.name;
  if (!c.valid || !c.available) throw Object.assign(new Error(c.reason || 'That name is taken.'), { status: 409 });
  if (!isAddress(address) || !sig) throw Object.assign(new Error('Bad claim.'), { status: 400 });
  if (await nameOf(address)) throw Object.assign(new Error('This wallet already has a name.'), { status: 409 });
  if (!DEMO) {
    let ok = false;
    for (let i = 0; i < 10; i++) {
      const t = await rpc('getTransaction', [sig, { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }]).catch(() => null);
      if (t) { ok = !t.meta?.err && t.transaction.message.accountKeys.some((k) => k.signer && k.pubkey === address) && t.transaction.message.instructions.some((x) => x.program === 'spl-memo' && x.parsed === 'vouch:name:v1:' + name); break; }
      await new Promise((r) => setTimeout(r, 2000));
    }
    if (!ok) throw Object.assign(new Error('Couldn’t verify the registration transaction yet. Try again in a moment.'), { status: 422 });
  }
  if (!(await kv(['SET', 'name:' + name, address, 'NX']))) throw Object.assign(new Error('That name was just taken.'), { status: 409 });
  await kv(['SET', 'addr:' + address, name]);
  return { ok: true, name: name + '.vouch' };
}

// ---------- token X-ray from CoinGecko's onchain data ----------
const demoXray = (mint) => ({ mint, name: 'Unknown token', symbol: null, image: null, priceUsd: null, liquidityUsd: 3200, poolAgeDays: 2, holders: 41, top10Pct: 88, mintAuthority: 'active', freezeAuthority: null, gtScore: 12, flags: [{ level: 'warn', text: 'Very thin liquidity: about $3,200 across its pools.' }, { level: 'warn', text: 'Brand new: its first pool is only 2 days old.' }, { level: 'warn', text: 'Concentrated: the top 10 holders own 88% of the supply.' }, { level: 'warn', text: 'The creator can still mint more of this token.' }] });
async function xray(mint) {
  if (!isAddress(mint)) throw Object.assign(new Error('Invalid token address.'), { status: 400 });
  if (DEMO) return demoXray(mint);
  const [info, tok, pools] = await Promise.all(['/info', '', '/pools?page=1'].map((x) => cg('/onchain/networks/solana/tokens/' + mint + x).catch(() => null)));
  const ia = info?.data?.attributes || {}, ta = tok?.data?.attributes || {}, pa = (pools?.data || []).map((p) => p.attributes || {});
  const liq = Number(ta.total_reserve_in_usd) || pa.reduce((n, p) => n + (Number(p.reserve_in_usd) || 0), 0) || null;
  const created = pa.map((p) => Date.parse(p.pool_created_at)).filter(Boolean).sort((a, b) => a - b)[0];
  const ageDays = created ? Math.floor((Date.now() - created) / 864e5) : null;
  const top10 = ia.holders?.distribution_percentage?.top_10 != null ? Number(ia.holders.distribution_percentage.top_10) : null;
  const act = (v) => !!v && !/^(no|none|false|revoked)$/i.test(String(v));
  const out = { mint, name: ia.name || ta.name || null, symbol: ia.symbol || ta.symbol || null, image: ia.image_url || null, priceUsd: Number(ta.price_usd) || null, liquidityUsd: liq, poolAgeDays: ageDays, holders: ia.holders?.count ?? null, top10Pct: top10, mintAuthority: ia.mint_authority ?? null, freezeAuthority: ia.freeze_authority ?? null, gtScore: ia.gt_score ?? null, flags: [] };
  const add = (level, text) => out.flags.push({ level, text });
  if (!out.name && !liq) add('warn', 'CoinGecko has no market data for this token.');
  if (liq != null && liq < 10000) add('warn', `Very thin liquidity: about $${Math.round(liq).toLocaleString('en')} across its pools.`);
  if (ageDays != null && ageDays < 7) add('warn', `Brand new: its first pool is only ${ageDays} day${ageDays === 1 ? '' : 's'} old.`);
  if (top10 != null && top10 >= 60) add('warn', `Concentrated: the top 10 holders own ${Math.round(top10)}% of the supply.`);
  if (act(out.mintAuthority)) add('warn', 'The creator can still mint more of this token.');
  if (act(out.freezeAuthority)) add('warn', 'The creator can freeze your balance.');
  return out;
}
if (!DEMO) { markets(true).catch(() => {}); setInterval(() => markets(true).catch(() => {}), 55000); } // keep live prices warm so the app never waits on CoinGecko

// ---------- entry points ----------
const html = () => { const s = fs.readFileSync(__filename, 'utf8'), a = '/*' + 'HTML', b = 'HTML' + '*/'; return s.slice(s.lastIndexOf(a) + a.length, s.lastIndexOf(b)); };
const [, , cmd, ...rest] = process.argv;
if (cmd === 'test') {
  const assert = require('assert'), P = D.payee, X = D.poison, ok = { status: 'verified', name: 'USDC', symbol: 'USDC' };
  assert.equal(findLookalikes(X, [{ address: P }]).length, 1); assert.equal(findLookalikes(P, [{ address: P }]).length, 0);
  assert.equal(compareNames('Acme Supplies', 'Acme Supplies Ltd'), 'MATCH'); assert.equal(compareNames('Acme Supplies', 'Zenith Traders'), 'NO_MATCH');
  assert.equal(decide({ valueUsd: 1, asset: ok, address: { valid: true, known: false, lookalikes: [{ address: P, p: 4, s: 4 }] } }).verdict, 'STOP');
  assert.equal(decide({ valueUsd: 1, asset: ok, address: { valid: true, known: true, lookalikes: [] } }).verdict, 'CLEAR');
  assert.equal(decide({ valueUsd: 1, address: { valid: true, known: true, lookalikes: [] }, asset: { status: 'impostor', expected: 'USDC', canonical: P } }).verdict, 'STOP');
  assert.equal(decide({ valueUsd: 1, address: { valid: true, known: true, lookalikes: [] }, asset: { status: 'unlisted' } }).verdict, 'HOLD');
  console.log('all tests passed');
} else if (cmd === 'check') {
  const arg = {}; for (let i = 0; i < rest.length; i += 2) arg[rest[i].replace(/^--/, '')] = rest[i + 1];
  check(arg).then((r) => { console.log(r.verdict + (r.demo ? ' (sample data)' : '')); r.reasons.forEach((x) => console.log('- [' + x.level + '] ' + x.text)); process.exit({ CLEAR: 0, HOLD: 2, STOP: 3 }[r.verdict]); }).catch((e) => { console.error(e.message); process.exit(1); });
} else {
  const json = (res, c, b) => { res.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(b)); };
  http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    try {
      if (u.pathname === '/api/check') return json(res, 200, await check(Object.fromEntries(u.searchParams)));
      if (u.pathname === '/api/portfolio') return json(res, 200, await portfolio(u.searchParams.get('address')));
      if (u.pathname === '/api/activity') return json(res, 200, await activity(u.searchParams.get('address'), u.searchParams.get('limit')));
      if (u.pathname === '/api/perks') return json(res, 200, await perks(u.searchParams.get('address')));
      if (u.pathname === '/api/register') return json(res, 200, register(u.searchParams.get('address'), u.searchParams.get('token')));
      if (u.pathname === '/api/push-test' && process.env.PUSH_TEST === '1') { const w = watchers.get(u.searchParams.get('address')); if (w) await pushTo(w.tokens, 'Vouch alert', 'Test alert: if you can read this, alerts work.'); return json(res, 200, { sent: !!w }); }
      if (u.pathname === '/api/markets') return json(res, 200, await markets());
      if (u.pathname === '/api/xray') return json(res, 200, await xray(u.searchParams.get('mint')));
      if (u.pathname === '/api/name/check') return json(res, 200, await nameCheck(u.searchParams.get('name')));
      if (u.pathname === '/api/name/claim') return json(res, 200, await claimName(u.searchParams.get('name'), u.searchParams.get('address'), u.searchParams.get('sig')));
      if (u.pathname === '/api/name/of') return json(res, 200, { name: (await nameOf(u.searchParams.get('address'))) || null });
      if (u.pathname === '/api/health') return json(res, 200, { ok: true, mode: DEMO ? 'demo' : 'live', names: KV_URL ? 'persistent' : 'memory' });
      if (u.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(html()); }
      res.writeHead(404).end('Not found');
    } catch (e) { json(res, e.status || 502, { error: e.message }); }
  }).listen(process.env.PORT || 3000, () => console.log('Vouch on :' + (process.env.PORT || 3000) + (DEMO ? ' (sample data; set COINGECKO_API_KEY for live)' : ' (live)')));
}
/*HTML
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vouch: payee control for Solana</title>
<style>
:root{--desk:#17292a;--paper:#e8f0e7;--ink:#10231f;--fade:#4d6a62;--line:#9bb5a8;--admit:#1f6b45;--held:#a8600a;--deny:#b3261e;--seal:#4b2e83}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;color:#e8f0e7;background:var(--desk) repeating-linear-gradient(135deg,#ffffff06 0 2px,transparent 2px 9px);font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:1080px;margin:0 auto;padding:36px 20px 60px}
.top{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;margin-bottom:6px}
h1{margin:0;font:700 34px/1 Georgia,'Times New Roman',serif;letter-spacing:.2em;text-transform:uppercase}
.tag{color:#a9c4b9;max-width:52ch;margin:4px 0 26px}
.desk{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.95fr);gap:30px;align-items:start}
.doc,.insp{color:var(--ink);background:var(--paper);position:relative;box-shadow:0 14px 30px #0006;border-radius:3px}
.doc{padding:20px 22px 18px;background-image:repeating-radial-gradient(circle at 0 100%,transparent 0 11px,#2d6a5214 11px 12px),repeating-radial-gradient(circle at 100% 0,transparent 0 13px,#2d6a5210 13px 14px)}
.hd{display:flex;justify-content:space-between;border-bottom:2px solid var(--ink);padding-bottom:6px;margin-bottom:14px;font:700 12px/1.2 Georgia,serif;letter-spacing:.16em;text-transform:uppercase}
label{display:block;margin:0 0 12px;font:600 10px/1 system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--fade)}
input{display:block;width:100%;margin-top:4px;padding:4px 0 5px;border:0;border-bottom:1.5px dashed var(--line);background:transparent;color:var(--ink);font:15px ui-monospace,Menlo,Consolas,monospace;border-radius:0}
input:focus{outline:none;border-bottom:1.5px solid var(--ink);background:#ffffff55}
.row{display:grid;grid-template-columns:1fr 1.4fr;gap:16px}
.mrz{margin:6px -22px -18px;padding:10px 22px;background:#fff9;border-top:1px solid var(--line);font:13px/1.35 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.07em;overflow:hidden;white-space:nowrap}
button{font:inherit;cursor:pointer}
.go{width:100%;margin:6px 0 14px;padding:11px;border:0;background:var(--ink);color:var(--paper);font-weight:700;letter-spacing:.12em;text-transform:uppercase}
.go:hover{background:#1c3a33}
.go:focus-visible,input:focus-visible,.lnk:focus-visible{outline:2px solid var(--seal);outline-offset:2px}
.sam{font-size:13px;color:var(--fade);display:flex;flex-wrap:wrap;gap:4px 14px;margin-bottom:14px}
.lnk{background:none;border:0;border-bottom:1px solid var(--fade);padding:0;color:var(--ink);font-size:13px}
.insp{padding:20px 22px;min-height:340px}
.insp h2{margin:0 0 12px;font:700 12px/1.2 Georgia,serif;letter-spacing:.16em;text-transform:uppercase;border-bottom:2px solid var(--ink);padding-bottom:6px}
.muted{color:var(--fade)}
.seal{float:right;margin:0 0 8px 10px;width:176px;height:176px;border:4px double currentColor;border-radius:50%;display:grid;place-content:center;text-align:center;transform:rotate(-11deg);opacity:.93;background:radial-gradient(circle,transparent 62%,#ffffff22 63% 64%,transparent 65%)}
.seal small{font:700 9px/1.2 system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase}
.seal b{display:block;font:800 25px/1.05 Georgia,serif;letter-spacing:.08em;text-transform:uppercase;margin:5px 0}
.CLEAR{color:var(--admit)}.HOLD{color:var(--held)}.STOP{color:var(--deny)}
@media(prefers-reduced-motion:no-preference){.seal{animation:thud .3s ease-out}}
@keyframes thud{from{transform:rotate(-11deg) scale(1.7);opacity:0}to{transform:rotate(-11deg) scale(1);opacity:.93}}
.cmp{clear:both;margin:6px 0 14px;font:12.5px/1.45 ui-monospace,Menlo,Consolas,monospace;word-break:break-all}
.cmp div{padding:5px 8px;background:#fff8;border-left:3px solid var(--line);margin-bottom:5px}
.cmp small{display:block;font:700 9px/1.6 system-ui,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:var(--fade)}
.cmp i{font-style:normal;background:#b3261e;color:#fff;padding:0 1px}
.line{clear:both;font:13px ui-monospace,Menlo,Consolas,monospace;color:var(--fade);margin:0 0 8px}
ul{list-style:none;padding:0;margin:0 0 12px;clear:both}
li{position:relative;padding:7px 0 7px 26px;border-top:1px solid var(--line)}
li::before{position:absolute;left:3px;top:7px;font-weight:800}
li.stop::before{content:'×';color:var(--deny)}li.warn::before{content:'!';color:var(--held)}li.ok::before{content:'✓';color:var(--admit)}li.info::before{content:'i';color:var(--fade)}
#foot{margin-top:24px;font-size:13px;color:#a9c4b9;max-width:72ch}
@media(max-width:800px){.desk{grid-template-columns:1fr}.row{grid-template-columns:1fr}}
</style>
</head>
<body>
<main>
  <div class="top"><h1>Vouch</h1></div>
  <p class="tag">Banks confirm the payee before money leaves. Solana doesn’t. Present your payment at the window and it comes back stamped.</p>
  <div class="desk">
    <form class="doc" id="f" autocomplete="off">
      <div class="hd"><span>Payment document</span><span>Sol / Mainnet</span></div>
      <label>Bearer wallet (from)<input id="from" required spellcheck="false"></label>
      <label>Payee address or name.sol (to)<input id="to" required spellcheck="false"></label>
      <label>Name on the invoice (optional)<input id="name"></label>
      <div class="row">
        <label>Amount<input id="amount" inputmode="decimal" placeholder="250"></label>
        <label>Token mint (blank = SOL)<input id="mint" spellcheck="false"></label>
      </div>
      <label>Token you expect (e.g. USDC)<input id="expect"></label>
      <button class="go" type="submit">Present at the window</button>
      <div class="sam" id="sam"><span>Sample travellers:</span></div>
      <div class="mrz" id="mrz" aria-hidden="true"></div>
    </form>
    <section class="insp" id="res" aria-live="polite"><h2>Inspection</h2><p class="muted">The window is open. Present a document and the inspector will stamp it.</p></section>
  </div>
  <p id="foot"></p>
</main>
<script>
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short=a=>a&&a.length>12?a.slice(0,4)+'…'+a.slice(-4):a;
const W='9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM',PAYEE='7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',POISON='7xKXPq8vN3mZc2YtRk5HwJdLfB9aXeU6sTnG4yVugAsU',USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SC={
 'Known payee':{to:PAYEE,name:'Acme Supplies',amount:'250',mint:USDC,expect:'USDC'},
 'Forged address':{to:POISON,name:'Acme Supplies',amount:'250',mint:USDC,expect:'USDC'},
 'Counterfeit USDC':{to:PAYEE,name:'Acme Supplies',amount:'250',mint:'FakeUSDC1111111111111111111111111111111111',expect:'USDC'},
 'Tokenized stock':{to:PAYEE,name:'',amount:'2',mint:'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB',expect:''}
};
const F=['from','to','name','amount','mint','expect'];
$('#sam').insertAdjacentHTML('beforeend',Object.keys(SC).map(k=>'<button type="button" class="lnk" data-sc="'+esc(k)+'">'+esc(k)+'</button>').join(''));
function mrz(){
  const n=($('#name').value||'UNNAMED').toUpperCase().replace(/[^A-Z0-9]+/g,'<');
  const l1=('P<SOL'+n).padEnd(44,'<').slice(0,44), l2=($('#to').value||'').replace(/[^A-Za-z0-9]/g,'<').padEnd(44,'<').slice(0,44);
  $('#mrz').innerHTML=esc(l1)+'<br>'+esc(l2);
}
F.forEach(k=>$('#'+k).addEventListener('input',mrz));mrz();
function diff(real,shown){return shown.split('').map((c,i)=>real[i]===c?esc(c):'<i>'+esc(c)+'</i>').join('')}
const WORD={CLEAR:'Admitted',HOLD:'Held',STOP:'Denied'};
const DATE=new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}).toUpperCase();
async function run(e){
  e&&e.preventDefault();
  const q=new URLSearchParams();F.forEach(k=>{const v=$('#'+k).value.trim();if(v)q.set(k,v)});
  $('#res').innerHTML='<h2>Inspection</h2><p class="muted">The inspector is looking at your document…</p>';
  try{
    const r=await fetch('/api/check?'+q),j=await r.json();
    if(!r.ok)throw new Error(j.error||r.status);
    const a=j.asset||{},cmp=[];
    if(j.lookalike)cmp.push('<div><small>On file: an address you paid</small>'+esc(j.lookalike.address)+'</div><div><small>Presented: differences in red</small>'+diff(j.lookalike.address,j.to)+'</div>');
    if(a.status==='impostor')cmp.push('<div><small>Genuine '+esc(a.expected)+' (CoinGecko)</small>'+esc(a.canonical)+'</div><div><small>Presented mint: differences in red</small>'+diff(a.canonical,a.mint)+'</div>');
    const val=j.valueUsd?' / about $'+Math.round(j.valueUsd).toLocaleString('en'):'';
    const sum='Vouch: '+WORD[j.verdict]+'. '+j.reasons.filter(x=>x.level==='stop'||x.level==='warn').map(x=>x.text).join(' ');
    $('#res').innerHTML='<h2>Inspection</h2><div class="seal '+j.verdict+'"><small>Vouch / payee control</small><b>'+WORD[j.verdict]+'</b><small>'+DATE+'</small></div>'+
      '<p class="line">To '+esc(short(j.to)||'?')+(j.via?' ('+esc(j.via)+')':'')+esc(val)+(a.symbol?' / '+esc(a.symbol)+(a.price?' at $'+Number(a.price).toLocaleString('en',{maximumFractionDigits:2}):''):'')+'</p>'+
      (cmp.length?'<div class="cmp">'+cmp.join('')+'</div>':'')+
      '<ul>'+j.reasons.map(x=>'<li class="'+x.level+'">'+esc(x.text)+'</li>').join('')+'</ul>'+
      '<p class="line">Checked against '+j.paid+' address'+(j.paid===1?'':'es')+' you have paid.</p><button type="button" class="lnk" id="cp">Copy summary</button>';
    $('#cp').onclick=()=>navigator.clipboard.writeText(sum).then(()=>{$('#cp').textContent='Copied'});
    $('#foot').textContent=j.demo?'Sample data: results come from built-in examples, not the live chain. Set COINGECKO_API_KEY on the server for live checks.':'';
  }catch(err){$('#res').innerHTML='<h2>Inspection</h2><p class="muted">The window is closed: '+esc(err.message)+'</p>'}
}
$('#f').addEventListener('submit',run);
$('#sam').addEventListener('click',e=>{const k=e.target.dataset.sc;if(!k)return;$('#from').value=W;F.slice(1).forEach(f=>$('#'+f).value=SC[k][f]||'');mrz();run()});
fetch('/api/health').then(r=>r.json()).then(h=>{if(h.mode==='demo')$('#foot').textContent='Sample data mode: use the sample travellers. Set COINGECKO_API_KEY on the server for live checks.'}).catch(()=>{});
</script>
</body>
</html>
HTML*/
