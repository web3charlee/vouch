// All CoinGecko and Solana lookups go through your Vouch proxy, so no API key ships in the APK.
const BASE = process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:3000'; // 10.0.2.2 = your computer, seen from the Android emulator
async function get(path: string, q: Record<string, any> = {}) {
  const qs = new URLSearchParams(Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== ''))).toString();
  const r = await fetch(BASE + path + '?' + qs);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
}
export const portfolio = (address: string) => get('/api/portfolio', { address });
export const check = (q: Record<string, any>) => get('/api/check', q);
export const activity = (address: string, limit = 15) => get('/api/activity', { address, limit });
export const perks = (address: string) => get('/api/perks', { address });
export const registerPush = (address: string, token: string) => get('/api/register', { address, token });
export const markets = () => get('/api/markets');
export const xray = (mint: string) => get('/api/xray', { mint });
export const nameCheck = (name: string) => get('/api/name/check', { name });
export const nameClaim = (name: string, address: string, sig: string) => get('/api/name/claim', { name, address, sig });
export const nameOf = (address: string) => get('/api/name/of', { address });
