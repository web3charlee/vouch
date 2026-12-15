import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, useColorScheme, useWindowDimensions } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Backdrop, Bars, Btn, DARK, Enter, Glass, Group, Icon, LIGHT, Logo, Money, Row, Skel, StatCard, TabBar, TCtx, useT } from './src/ui';
import { activity, check, markets as getMarkets, nameCheck, nameClaim, nameOf, perks as getPerks, portfolio, xray } from './src/api';
import { enableAlerts } from './src/push';
import { connect, registerName, sendTransfer } from './src/wallet';

const short = (a?: string) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '');
const usd = (n: number | null | undefined) => (n == null ? '–' : '$' + n.toLocaleString('en', { maximumFractionDigits: 2 }));
const px = (n: number | null | undefined) => (n == null ? '–' : n >= 1 ? '$' + n.toLocaleString('en', { maximumFractionDigits: 2 }) : '$' + Number(n.toPrecision(2)));
const pct = (n: number | null | undefined) => (n == null ? '' : (n >= 0 ? '+' : '') + n.toFixed(2) + '%');
const ago = (t: number) => { const x = Math.max(0, Date.now() / 1000 - t); return x < 3600 ? Math.round(x / 60) + 'm ago' : x < 86400 ? Math.round(x / 3600) + 'h ago' : Math.round(x / 86400) + 'd ago'; };
const isAddr = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) || /\.(sol|vouch)$/i.test(s);
const live = (v: any) => !!v && !/^(no|none|false|revoked)$/i.test(String(v));
const nice = (m: string) => /no installed wallet|found no installed/i.test(m) ? 'NOWALLET'
  : /cancel|java\.|exception|declin|reject|user abort/i.test(m) ? 'The wallet closed before signing. Nothing was sent. Try again.'
  : /insufficient/i.test(m) ? 'Not enough SOL to cover the network fee.'
  : /network request failed|failed to fetch/i.test(m) ? 'Can’t reach the Vouch server. It may be waking up, try again in a few seconds.' : m || 'Something went wrong';
const TABS = [{ k: 'home', icon: 'home', label: 'Wallet' }, { k: 'send', icon: 'send', label: 'Send' }, { k: 'receive', icon: 'receive', label: 'Receive' }, { k: 'activity', icon: 'activity', label: 'Activity' }, { k: 'profile', icon: 'user', label: 'You' }];

export default function Root() {
  const sc = useColorScheme();
  return <TCtx.Provider value={sc === 'dark' ? DARK : LIGHT}><AppInner /></TCtx.Provider>;
}

function AppInner() {
  const t = useT(), s = useMemo(() => mk(t), [t]), { width: W, height: H } = useWindowDimensions();
  const [screen, setScreen] = useState('connect');
  const [acct, setAcct] = useState<any>(null), [pf, setPf] = useState<any>(null), [res, setRes] = useState<any>(null), [pk, setPk] = useState<any>(null), [mkt, setMkt] = useState<any>(null), [myName, setMyName] = useState('');
  const [f, setF] = useState({ to: '', name: '', amount: '' }), [tokIdx, setTokIdx] = useState(0), [showAll, setShowAll] = useState(false), [allMk, setAllMk] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [info, setInfo] = useState(''), [sig, setSig] = useState(''), [ack, setAck] = useState(false), [memo, setMemo] = useState(true);
  const [act, setAct] = useState<any[]>([]), [payees, setPayees] = useState<any[]>([]), [amt, setAmt] = useState(''), [alerts, setAlerts] = useState(''), [stats, setStats] = useState({ safe: 0, blocked: 0 });
  const [nameIn, setNameIn] = useState(''), [nameSt, setNameSt] = useState<any>(null), [xr, setXr] = useState<any>(null), [xTok, setXTok] = useState<any>(null);
  const [perm, askPerm] = useCameraPermissions(), [torch, setTorch] = useState(false), [scanMsg, setScanMsg] = useState(''), lock = useRef(false);
  const tokens: any[] = pf?.tokens || [], tok = tokens[tokIdx];

  useEffect(() => {
    AsyncStorage.getItem('mk').then((v) => v && setMkt(JSON.parse(v))).catch(() => {});
    const l = () => getMarkets().then((m) => { setMkt(m); AsyncStorage.setItem('mk', JSON.stringify(m)).catch(() => {}); }).catch(() => {});
    l(); const i = setInterval(l, 60000); return () => clearInterval(i);
  }, []);
  useEffect(() => { AsyncStorage.getItem('payees').then((v) => v && setPayees(JSON.parse(v))).catch(() => {}); AsyncStorage.getItem('stats').then((v) => v && setStats(JSON.parse(v))).catch(() => {}); }, []);
  useEffect(() => { if (screen === 'activity' && acct) activity(acct.address, pk?.tier === 'seeker' ? 40 : 15).then((r) => setAct(r.items)).catch((e: any) => setErr(nice(e.message))); }, [screen]);
  const bump = (k: 'safe' | 'blocked') => { const n = { ...stats, [k]: stats[k] + 1 }; setStats(n); AsyncStorage.setItem('stats', JSON.stringify(n)).catch(() => {}); };
  const savePayee = (address: string, name: string) => { const n = [{ address, name: name || short(address) }, ...payees.filter((p) => p.address !== address)].slice(0, 8); setPayees(n); AsyncStorage.setItem('payees', JSON.stringify(n)).catch(() => {}); };

  const go = (x: string) => { setErr(''); setInfo(''); setScanMsg(''); lock.current = false; setScreen(x); };
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); setInfo(''); try { await fn(); } catch (e: any) { setErr(nice(String(e?.message || ''))); } setBusy(false); };
  const doConnect = () => run(async () => {
    const a = await connect(); setAcct(a); setPf(await portfolio(a.address)); setScreen('home');
    getPerks(a.address).then(setPk).catch(() => {}); nameOf(a.address).then((r) => r.name && setMyName(r.name + '.vouch')).catch(() => {});
  });
  const doCheck = () => run(async () => {
    const n = Number(f.amount), bal = tok?.amount ?? 0, solBal = tokens[0]?.amount ?? 0;
    if (!(n > 0)) throw new Error('Enter an amount.');
    if (n > bal) throw new Error('That’s more than you have.');
    if (tok.mint === 'SOL' && n > bal - 0.00002) throw new Error('Leave a little SOL for the network fee (about 0.00002), or send a smaller amount.');
    if (tok.mint !== 'SOL' && solBal < 0.00003) throw new Error('You need a little SOL in this wallet to pay the network fee.');
    const native = tok.mint === 'SOL';
    const r = await check({ from: acct.address, to: f.to.trim(), name: f.name, amount: f.amount, mint: native ? '' : tok.mint, expect: native || !tok.listed ? '' : tok.symbol, saved: payees.map((p) => p.address).join(',') });
    setRes(r); setAck(false); if (r.verdict === 'STOP') bump('blocked'); setScreen('result');
  });
  const doSend = () => run(async () => {
    const x = await sendTransfer({ authToken: acct.authToken, from: acct.address, to: res.to, mint: tok?.mint, amount: Number(f.amount), decimals: tok?.decimals ?? 9, memo: memo ? 'vouch:v1:' + res.verdict : undefined });
    setSig(x); savePayee(res.to, f.name); bump('safe'); setScreen('done'); setPf(await portfolio(acct.address));
  });
  const accept = (raw: string) => {
    const x = raw.trim(), to = x.replace(/^solana:/i, '').split('?')[0], a = /[?&]amount=([\d.]+)/.exec(x)?.[1];
    if (!isAddr(to)) { setScanMsg('That isn’t a Solana address'); setTimeout(() => { lock.current = false; setScanMsg(''); }, 1600); return; }
    setF((p) => ({ ...p, to, amount: a || p.amount })); go('send');
  };
  const onScan = ({ data }: { data: string }) => { if (lock.current) return; lock.current = true; accept(data); };
  const openXray = (x: any) => { if (x.mint === 'SOL') return; setXTok(x); setXr(null); setScreen('xray'); xray(x.mint).then(setXr).catch(() => setXr({ flags: [{ level: 'warn', text: 'Couldn’t load CoinGecko’s onchain data for this token.' }] })); };
  const cleanName = nameIn.trim().toLowerCase().replace(/\.vouch$/, '');
  const doNameCheck = () => run(async () => { setNameSt(await nameCheck(cleanName)); });
  const doRegister = () => run(async () => { const x = await registerName({ authToken: acct.authToken, address: acct.address, name: cleanName }); await nameClaim(cleanName, acct.address, x); setMyName(cleanName + '.vouch'); setNameSt(null); setInfo('Registered. Anyone can now pay ' + cleanName + '.vouch.'); });

  const imgBy: any = {}; [...(mkt?.hero || []), ...(mkt?.chains || []), ...(mkt?.tokens || [])].forEach((m: any) => { if (m.image) imgBy[m.symbol] = m.image; });
  const sol = mkt?.hero?.[0], shown = tokens.filter((x) => showAll || x.listed), unlisted = tokens.filter((x) => !x.listed).length;
  const known = res?.reasons?.some((r: any) => /paid this address before|saved payee/i.test(r.text));
  const canSend = res && (res.verdict === 'CLEAR' || (res.verdict === 'HOLD' && ack));
  const VCOL: any = { CLEAR: t.up, HOLD: t.amber, STOP: t.down }, VICON: any = { CLEAR: 'check', HOLD: 'activity', STOP: 'close' }, VT: any = { CLEAR: 'Looks good', HOLD: 'Hold on', STOP: 'Don’t send' };
  const LV: any = { stop: t.down, warn: t.amber, ok: t.up, info: t.mute }, MK: any = { stop: '×', warn: '!', ok: '✓', info: 'i' };

  const mkRow = (m: any) => <Row key={m.id} logo={<Logo uri={m.image} label={m.symbol} />} title={m.name} sub={m.symbol} right={px(m.price)} rightSub={pct(m.change24h)} rightColor={m.change24h >= 0 ? t.up : t.down} />;
  const cg = <Text style={s.attr} onPress={() => Linking.openURL('https://www.coingecko.com/en/api')}>Price and token data by CoinGecko</Text>;
  const wallets = (
    <Glass style={{ marginTop: 14 }}><Text style={s.cardT}>No wallet found</Text><Text style={s.body}>Vouch signs with a Solana wallet that supports Mobile Wallet Adapter. Install one, create or import a wallet, then come back and connect.</Text>
      <Text style={s.link} onPress={() => Linking.openURL('https://play.google.com/store/apps/details?id=com.solflare.mobile')}>Get Solflare</Text></Glass>);
  const errBox = err === 'NOWALLET' ? wallets : !!err && <Text style={s.err}>{err}</Text>;
  const sec = (title: string, action?: string, fn?: () => void) => <View style={s.secRow}><Text style={s.sec}>{title}</Text>{!!action && <Pressable onPress={fn}><Text style={s.act}>{action}</Text></Pressable>}</View>;
  const page = (title: string, sub: string | undefined, body: any) => (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 54, paddingHorizontal: 20, paddingBottom: 150 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={s.topRow}>
        <View style={s.brandRow}><Bars /><Text style={s.brand}>Vouch</Text>{pk?.tier === 'seeker' && <Text style={s.badge}>SEEKER{pk.sgt ? ' ✓' : ''}</Text>}</View>
        {acct && <Pressable style={s.avatar} onPress={() => go('profile')}>{myName ? <Text style={s.avT}>{myName[0].toUpperCase()}</Text> : <Icon name="user" color={t.ink} size={20} />}</Pressable>}
      </View>
      <Text style={s.title}>{title}</Text>{!!sub && <Text style={s.subt}>{sub}</Text>}<View style={{ height: 18 }} />{body}
    </ScrollView>);

  if (screen === 'scan') {
    const F = 260, fy = (H - F) / 2 - 30, dim = 'rgba(0,0,0,0.58)';
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}><StatusBar barStyle="light-content" />
        {perm?.granted ? <>
          <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
          <View style={[s.dim, { top: 0, left: 0, right: 0, height: fy, backgroundColor: dim }]} /><View style={[s.dim, { top: fy + F, left: 0, right: 0, bottom: 0, backgroundColor: dim }]} />
          <View style={[s.dim, { top: fy, height: F, left: 0, width: (W - F) / 2, backgroundColor: dim }]} /><View style={[s.dim, { top: fy, height: F, right: 0, width: (W - F) / 2, backgroundColor: dim }]} />
          <View pointerEvents="none" style={{ position: 'absolute', top: fy, left: (W - F) / 2, width: F, height: F }}>
            {[{ top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 24 }, { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 24 }, { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 24 }, { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 24 }].map((c, i) => <View key={i} style={[s.corner, c]} />)}
          </View>
          <Text style={[s.scanHint, { top: fy + F + 26 }]}>{scanMsg || 'Point at a Solana address, name.vouch or Solana Pay QR'}</Text>
          <View style={{ position: 'absolute', bottom: 48, alignSelf: 'center' }}><Btn kind="glass" icon="paste" label="Paste from clipboard" onPress={async () => accept(await Clipboard.getStringAsync())} /></View>
        </> : (
          <View style={s.center}><Icon name="scan" color="#fff" size={44} />
            <Text style={[s.scanHint, { position: 'relative', marginVertical: 18 }]}>{perm && !perm.canAskAgain ? 'Camera access is off. Turn it on in Settings to scan QR codes.' : 'Vouch uses the camera only to read a payee’s QR code.'}</Text>
            {perm && !perm.canAskAgain ? <Btn kind="amber" label="Open Settings" onPress={() => Linking.openSettings()} /> : <Btn kind="amber" label="Allow camera" onPress={askPerm} />}</View>)}
        <Pressable style={[s.roundBtn, { left: 20 }]} onPress={() => go('send')}><Icon name="close" color="#fff" size={20} /></Pressable>
        {perm?.granted && <Pressable style={[s.roundBtn, { right: 20, backgroundColor: torch ? t.amber : '#00000099' }]} onPress={() => setTorch(!torch)}><Icon name="flash" color={torch ? '#0B2D1B' : '#fff'} size={20} /></Pressable>}
      </View>);
  }

  let body: any = null;
  if (screen === 'connect') body = page('Pay with a second look.', 'Banks can verify who you send money to. Solana couldn’t. Vouch changes that.', <>
    <View style={s.row2}>{[0, 1].map((i) => { const m = mkt?.hero?.[i]; return (
      <Glass key={i} style={{ flex: 1, height: 138, marginBottom: 0, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Logo uri={m?.image} label={m?.symbol || '·'} size={34} /><Text style={{ color: t.mute, fontSize: 15, fontWeight: '600' }}>{m ? (m.symbol === 'SKR' ? 'Seeker' : m.name) : ' '}</Text></View>
        <View><Text style={{ color: t.ink, fontSize: 26, fontWeight: '700', letterSpacing: -1 }}>{m ? px(m.price) : '–'}</Text><Text style={{ color: m?.change24h >= 0 ? t.up : t.down, fontWeight: '700', fontSize: 14 }}>{m ? pct(m.change24h) : ' '}</Text></View>
      </Glass>); })}</View>
    <View style={{ height: 16 }} /><Btn full label={busy ? 'Connecting…' : 'Connect wallet'} onPress={doConnect} disabled={busy} />{errBox}
    {sec('Chains', mkt ? 'Live' : undefined)}{mkt ? <Group>{mkt.chains.map(mkRow)}</Group> : <Skel rows={4} />}
    {sec('Solana tokens')}{mkt ? <Group>{mkt.tokens.map(mkRow)}</Group> : <Skel rows={3} />}{cg}
  </>);
  if (screen === 'home') body = page(`Hi, ${myName ? myName.replace('.vouch', '') : short(acct?.address)}`, 'Let’s pay safely', <>
    <Text style={s.cap}>Total balance</Text><Money v={pf?.totalUsd} />
    {!!sol && <Text style={{ color: sol.change24h >= 0 ? t.up : t.down, fontSize: 16, fontWeight: '600', marginTop: 4 }}>{pct(sol.change24h)} <Text style={{ color: t.mute, fontWeight: '500' }}>SOL today</Text></Text>}
    <View style={[s.row2, { marginVertical: 18 }]}><Btn icon="up" label="Send" onPress={() => go('send')} /><Btn kind="glass" icon="down" label="Receive" onPress={() => go('receive')} /><Btn kind="glass" icon="user" label={myName ? 'My name' : 'Get a name'} onPress={() => go('profile')} /></View>
    <View style={s.row2}><StatCard icon="up" color={t.up} label="Safe sends" value={stats.safe} /><StatCard icon="down" color={t.down} label="Scams stopped" value={stats.blocked} /></View>
    {sec('Your tokens', unlisted ? (showAll ? 'Hide spam' : `+${unlisted} unlisted`) : undefined, () => setShowAll(!showAll))}
    <Group>{shown.map((x: any) => <Row key={x.mint} chev={x.mint !== 'SOL'} onPress={() => openXray(x)} logo={<Logo uri={imgBy[x.symbol]} label={x.symbol} />} title={x.symbol} sub={`${x.amount} · ${x.name}`} right={usd(x.valueUsd)} rightSub={x.rwa ? 'Tokenized asset' : !x.listed ? 'Tap for X-ray' : ''} rightColor={x.listed ? undefined : t.amber} />)}</Group>
    {sec('Markets', allMk ? 'Less' : 'See all', () => setAllMk(!allMk))}
    {mkt ? <Group>{[...mkt.chains, ...(allMk ? mkt.tokens : [])].slice(0, allMk ? 40 : 4).map(mkRow)}</Group> : <Skel rows={4} />}{cg}
  </>);
  if (screen === 'send') body = page('Send', 'Verified before it leaves your wallet', <>
    <Group inset={0}>
      <View style={s.field}><Text style={s.fl}>Pay to</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <TextInput style={[s.bigIn, { flex: 1 }]} value={f.to} onChangeText={(to) => setF({ ...f, to })} placeholder="Address, name.vouch or name.sol" placeholderTextColor={t.mute + '88'} autoCapitalize="none" autoCorrect={false} />
        <Pressable style={s.scanBtn} onPress={() => go('scan')}><Icon name="scan" color="#fff" size={20} /></Pressable></View></View>
      <View style={s.field}><Text style={s.fl}>Name on the invoice (optional)</Text><TextInput style={s.midIn} value={f.name} onChangeText={(name) => setF({ ...f, name })} placeholder="Acme Supplies" placeholderTextColor={t.mute + '88'} /></View>
      <View style={s.field}><Text style={s.fl}>Amount</Text><TextInput style={s.bigIn} value={f.amount} onChangeText={(amount) => setF({ ...f, amount })} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={t.mute + '88'} /></View>
    </Group>
    <Glass><Text style={s.fl}>Token</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
      {[...tokens].sort((a, b) => Number(b.listed) - Number(a.listed)).slice(0, 8).map((x: any) => { const i = tokens.indexOf(x), on = i === tokIdx; return (
        <Pressable key={x.mint} onPress={() => setTokIdx(i)} style={[s.chip, on && { backgroundColor: t.primary }]}><Logo uri={imgBy[x.symbol]} label={x.symbol} size={22} /><Text style={{ color: on ? '#fff' : t.ink, fontWeight: '700' }}>{x.symbol}</Text></Pressable>); })}</ScrollView>
      {!!tok && <Text style={[s.mute, { marginTop: 10 }]}>You have {tok.amount} {tok.symbol}</Text>}</Glass>
    <Btn full label={busy ? 'Checking…' : 'Vouch it'} onPress={doCheck} disabled={busy || !f.to || !f.amount || !tok} />{errBox}
    {sec('Saved payees')}
    {payees.length ? <Group>{payees.map((p) => <Row key={p.address} onPress={() => setF({ ...f, to: p.address, name: p.name })} logo={<Logo label={p.name} />} title={p.name} sub={short(p.address)} right="Use" />)}</Group> : <Text style={s.mute}>Payees you’ve sent to safely show up here, and Vouch watches for lookalikes of them.</Text>}
  </>);
  if (screen === 'result' && res) body = page(VT[res.verdict], undefined, <>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -8, marginBottom: 14 }}><View style={[s.verd, { backgroundColor: VCOL[res.verdict] }]}><Icon name={VICON[res.verdict]} color="#fff" size={26} /></View><Text style={s.mute}>To {short(res.to)}{res.via ? ` (${res.via})` : ''}</Text></View>
    <View style={s.row2}><StatCard icon="up" color={t.ink} label="Sending" value={res.valueUsd ? usd(res.valueUsd) : '–'} /><StatCard icon="check" color={known ? t.up : t.amber} label="Payee" value={known ? 'Known' : 'New'} /></View>
    {res.lookalike && <Glass style={{ marginTop: 12 }}><Text style={[s.fl, { color: t.down }]}>Forgery suspected</Text><Text style={s.mono}>The real one{'\n'}{res.lookalike.address}</Text><Text style={[s.mono, { marginTop: 10, color: t.down }]}>What you entered{'\n'}{res.to}</Text></Glass>}
    <Text style={s.sec}>Inspector’s notes</Text>
    <Group>{res.reasons.map((r: any, i: number) => <View key={i} style={s.note}><View style={[s.dot, { backgroundColor: LV[r.level] + '2E' }]}><Text style={{ color: LV[r.level], fontWeight: '900' }}>{MK[r.level]}</Text></View><Text style={s.noteT}>{r.text}</Text></View>)}</Group>
    {res.verdict === 'HOLD' && <Pressable onPress={() => setAck(!ack)} style={s.tick}><Text style={s.body}>{ack ? '☑' : '☐'}  I’ve checked this another way</Text></Pressable>}
    {res.verdict !== 'STOP' && <Pressable onPress={() => setMemo(!memo)} style={s.tick}><Text style={s.body}>{memo ? '☑' : '☐'}  Attach an onchain Vouch receipt</Text></Pressable>}
    {res.verdict !== 'STOP' ? <Btn full label={busy ? 'Waiting for wallet…' : 'Sign & send'} onPress={doSend} disabled={busy || !canSend} /> : <Btn full label="Back, do not send" onPress={() => go('send')} />}{errBox}{cg}
  </>);
  if (screen === 'receive' && acct) body = page('Receive', myName || 'Share your address or name', <>
    <Glass style={{ alignItems: 'center' }}><View style={{ backgroundColor: '#fff', padding: 14, borderRadius: 22 }}><QRCode value={'solana:' + acct.address + (amt ? '?amount=' + amt : '')} size={190} color="#0B2D1B" backgroundColor="#fff" /></View>
      {!!myName && <Text style={[s.cardT, { marginTop: 14 }]}>{myName}</Text>}<Text style={[s.mono, { marginTop: 8, textAlign: 'center' }]}>{acct.address}</Text></Glass>
    <Group inset={0}><View style={s.field}><Text style={s.fl}>Request an amount (optional)</Text><TextInput style={s.midIn} value={amt} onChangeText={setAmt} keyboardType="decimal-pad" placeholder="Any amount" placeholderTextColor={t.mute + '88'} /></View></Group>
    <Btn full label="Copy address" onPress={() => Clipboard.setStringAsync(acct.address)} /><Text style={[s.mute, { marginTop: 12 }]}>Anyone who scans this with Vouch gets the same checks before they pay you.</Text>
  </>);
  if (screen === 'activity') body = page('Activity', 'Incoming dust and lookalikes are flagged', <>
    <Btn full kind={alerts ? 'glass' : 'amber'} icon="activity" label={alerts === 'local' ? 'Watching while the app is open' : alerts ? 'Alerts are on' : 'Turn on dust & scam alerts'} onPress={() => run(async () => { setAlerts(await enableAlerts(acct.address)); })} disabled={!!alerts || busy} />{errBox}
    {sec('Recent transfers')}
    {act.length ? <Group>{act.map((x: any, i: number) => <Row key={x.sig + i} logo={<View style={[s.ico, { backgroundColor: x.flag ? t.down + '26' : t.chip }]}><Icon name={x.dir === 'in' ? 'down' : 'up'} color={x.flag ? t.down : t.ink} size={20} /></View>} title={`${x.dir === 'in' ? 'From' : 'To'} ${short(x.counterparty)}`} sub={x.flag || ago(x.time)} right={`${x.amount} ${x.symbol}`} rightSub={x.flag ? ago(x.time) : ''} />)}</Group> : <Text style={s.mute}>No recent transfers.</Text>}{cg}
  </>);
  if (screen === 'profile' && acct) body = page('You', short(acct.address), <>
    {myName ? <Glass style={{ alignItems: 'center', paddingVertical: 26 }}><View style={[s.verd, { backgroundColor: t.primary, width: 72, height: 72, borderRadius: 36 }]}><Text style={{ color: '#fff', fontSize: 30, fontWeight: '800' }}>{myName[0].toUpperCase()}</Text></View>
      <Text style={[s.title, { fontSize: 28, marginTop: 12 }]}>{myName}</Text><Text style={[s.mute, { textAlign: 'center', marginTop: 6 }]}>Anyone can pay this name. Vouch confirms the name matches before money moves.</Text></Glass> : <>
      <Glass><Text style={s.cardT}>Give your wallet a name</Text><Text style={[s.body, { marginBottom: 10 }]}>Banks confirm who you’re paying. Register a name once, signed by your wallet, and people can pay you at name.vouch instead of a long address.</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><TextInput style={[s.bigIn, { flex: 1 }]} value={nameIn} onChangeText={(x) => { setNameIn(x); setNameSt(null); }} placeholder="yourname" placeholderTextColor={t.mute + '88'} autoCapitalize="none" autoCorrect={false} /><Text style={s.suffix}>.vouch</Text></View>
        {!!nameSt && <Text style={[s.mute, { color: nameSt.available ? t.up : t.down, fontWeight: '700', marginTop: 6 }]}>{nameSt.available ? `${nameSt.name}.vouch is available` : nameSt.reason || `${nameSt.name}.vouch is taken`}</Text>}</Glass>
      {nameSt?.available ? <Btn full label={busy ? 'Waiting for wallet…' : `Register ${nameSt.name}.vouch`} onPress={doRegister} disabled={busy} /> : <Btn full kind="glass" icon="search" label={busy ? 'Checking…' : 'Check availability'} onPress={doNameCheck} disabled={busy || cleanName.length < 3} />}</>}
    {!!info && <Text style={[s.mute, { color: t.up, fontWeight: '700', marginTop: 10 }]}>{info}</Text>}{errBox}
    {pk?.tier === 'seeker' && <><Text style={s.sec}>Seeker</Text><Group><Row title="Seeker Genesis Token" sub={pk.sgt ? 'Verified onchain' : 'Not found'} right={pk.sgt ? '✓' : '–'} logo={<Logo uri={imgBy.SKR} label="S" />} /><Row title="SKR balance" sub="Longer activity history" right={String(pk.skr || 0)} logo={<Logo uri={imgBy.SKR} label="S" />} /></Group></>}
    <View style={{ height: 12 }} /><Btn full kind="glass" label="Disconnect wallet" onPress={() => { setAcct(null); setPf(null); setPk(null); setMyName(''); go('connect'); }} />
  </>);
  if (screen === 'xray') body = page(xTok?.symbol && xTok.listed ? xTok.symbol : 'Token X-ray', xTok ? short(xTok.mint) : undefined, <>
    {!xr ? <Skel rows={5} /> : <>
      <Group inset={0}>{[['Liquidity', xr.liquidityUsd != null ? '$' + Math.round(xr.liquidityUsd).toLocaleString('en') : 'Unknown', xr.liquidityUsd != null && xr.liquidityUsd < 10000], ['First pool', xr.poolAgeDays != null ? xr.poolAgeDays + ' days old' : 'Unknown', xr.poolAgeDays != null && xr.poolAgeDays < 7], ['Holders', xr.holders != null ? String(xr.holders) : 'Unknown', false], ['Top 10 own', xr.top10Pct != null ? Math.round(xr.top10Pct) + '%' : 'Unknown', xr.top10Pct >= 60], ['Mint authority', live(xr.mintAuthority) ? 'Active' : 'Revoked', live(xr.mintAuthority)], ['Freeze authority', live(xr.freezeAuthority) ? 'Active' : 'Revoked', live(xr.freezeAuthority)]].map(([k, v, bad]: any) => <View key={k} style={s.fact}><Text style={s.body}>{k}</Text><Text style={[s.body, { fontWeight: '700', color: bad ? t.down : t.ink }]}>{v}</Text></View>)}</Group>
      <Glass>{(xr.flags?.length ? xr.flags : [{ level: 'ok', text: 'Nothing unusual in CoinGecko’s onchain data.' }]).map((x: any, i: number) => <View key={i} style={s.note}><View style={[s.dot, { backgroundColor: LV[x.level] + '2E' }]}><Text style={{ color: LV[x.level], fontWeight: '900' }}>{MK[x.level]}</Text></View><Text style={s.noteT}>{x.text}</Text></View>)}</Glass></>}
    <Btn full kind="glass" label="Back" onPress={() => go('home')} />{cg}
  </>);
  if (screen === 'done') body = page('Sent', undefined, <>
    <View style={[s.verd, { backgroundColor: t.up, marginBottom: 14 }]}><Icon name="check" color="#fff" size={26} /></View>
    <Text style={[s.body, { marginBottom: 18 }]}>Signed in your wallet. Signature {short(sig)}{memo ? ', with a Vouch receipt on the transaction.' : '.'}</Text>
    <Btn full label="Back to wallet" onPress={() => { setF({ to: '', name: '', amount: '' }); go('home'); }} />
  </>);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg[1] }}>
      <StatusBar barStyle={t.dark ? 'light-content' : 'dark-content'} /><Backdrop />
      <Enter key={screen} style={{ flex: 1 }}>{body}</Enter>
      {['home', 'send', 'receive', 'activity', 'profile', 'xray'].includes(screen) && <TabBar items={TABS} active={screen === 'xray' ? 'home' : screen} onPress={go} />}
    </View>
  );
}

const mk = (t: any) => StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 }, brand: { color: t.ink, fontSize: 17, fontWeight: '800', letterSpacing: 0.3 },
  badge: { color: '#0B2D1B', backgroundColor: t.amber, fontSize: 10, fontWeight: '900', letterSpacing: 0.8, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: t.glass, borderWidth: 1, borderColor: t.gborder, alignItems: 'center', justifyContent: 'center' }, avT: { color: t.ink, fontWeight: '800', fontSize: 17 },
  title: { color: t.ink, fontSize: 36, lineHeight: 39, fontWeight: '800', letterSpacing: -1.4 }, subt: { color: t.mute, fontSize: 17, lineHeight: 24, marginTop: 8 },
  row2: { flexDirection: 'row', gap: 10 }, cap: { color: t.mute, fontSize: 15, fontWeight: '500' },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 10 }, sec: { color: t.ink, fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
  act: { color: t.moss, fontSize: 15, fontWeight: '700' }, attr: { color: t.mute, fontSize: 13, marginTop: 14 },
  body: { color: t.ink, fontSize: 16, lineHeight: 23 }, mute: { color: t.mute, fontSize: 14, lineHeight: 20 }, cardT: { color: t.ink, fontSize: 19, fontWeight: '800', letterSpacing: -0.4, marginBottom: 6 },
  link: { color: t.moss, fontSize: 16, fontWeight: '800', marginTop: 8 }, err: { color: t.down, fontWeight: '700', marginTop: 12, lineHeight: 20 },
  field: { paddingVertical: 12 }, fl: { color: t.mute, fontSize: 13, fontWeight: '600', letterSpacing: 0.2 },
  bigIn: { color: t.ink, fontSize: 22, fontWeight: '700', letterSpacing: -0.6, paddingVertical: 4 }, midIn: { color: t.ink, fontSize: 18, fontWeight: '600', paddingVertical: 4 }, suffix: { color: t.mute, fontSize: 18, fontWeight: '700' },
  scanBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.chip, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 9, marginRight: 8 },
  verd: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }, tick: { paddingVertical: 9 },
  note: { flexDirection: 'row', gap: 12, paddingVertical: 12, alignItems: 'flex-start' }, dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, noteT: { flex: 1, color: t.ink, fontSize: 15, lineHeight: 21 },
  fact: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 13 }, ico: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  mono: { color: t.ink, fontFamily: 'monospace', fontSize: 12, lineHeight: 18, marginTop: 6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 34 }, dim: { position: 'absolute' }, corner: { position: 'absolute', width: 44, height: 44, borderColor: '#D9A652' },
  scanHint: { position: 'absolute', alignSelf: 'center', color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center', paddingHorizontal: 30 },
  roundBtn: { position: 'absolute', top: 52, width: 44, height: 44, borderRadius: 22, backgroundColor: '#00000099', alignItems: 'center', justifyContent: 'center' },
});
