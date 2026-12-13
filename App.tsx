import React, { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Bars, Btn, C, Cap, Card, Enter, Icon, Logo, Money, Row, StatCard } from './src/ui';
import { activity, check, markets as getMarkets, perks as getPerks, portfolio } from './src/api';
import { enableAlerts } from './src/push';
import { connect, sendTransfer } from './src/wallet';

const short = (a?: string) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '');
const usd = (n: number | null | undefined) => (n == null ? '–' : '$' + n.toLocaleString('en', { maximumFractionDigits: 2 }));
const px = (n: number | null | undefined) => (n == null ? '–' : n >= 1 ? '$' + n.toLocaleString('en', { maximumFractionDigits: 2 }) : '$' + Number(n.toPrecision(2)));
const pct = (n: number | null | undefined) => (n == null ? '' : (n >= 0 ? '+' : '') + n.toFixed(2) + '%');
const ago = (t: number) => { const x = Math.max(0, Date.now() / 1000 - t); return x < 3600 ? Math.round(x / 60) + 'm ago' : x < 86400 ? Math.round(x / 3600) + 'h ago' : Math.round(x / 86400) + 'd ago'; };
const isAddr = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) || /\.sol$/i.test(s);
const VCOL: any = { CLEAR: C.up, HOLD: C.amber, STOP: C.down };
const VICON: any = { CLEAR: 'check', HOLD: 'activity', STOP: 'close' };
const VTITLE: any = { CLEAR: 'Looks good', HOLD: 'Hold on', STOP: 'Don’t send' };
const LEVEL: any = { stop: C.down, warn: C.amber, ok: C.up, info: C.muteDark };
const MARK: any = { stop: '×', warn: '!', ok: '✓', info: 'i' };
const NAV = ['home', 'send', 'receive', 'activity'];

export default function App() {
  const { width: W, height: H } = useWindowDimensions();
  const [screen, setScreen] = useState('connect');
  const [acct, setAcct] = useState<any>(null), [pf, setPf] = useState<any>(null), [res, setRes] = useState<any>(null), [pk, setPk] = useState<any>(null), [mk, setMk] = useState<any>(null);
  const [f, setF] = useState({ to: '', name: '', amount: '' }), [tokIdx, setTokIdx] = useState(0), [showAll, setShowAll] = useState(false), [allMk, setAllMk] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [sig, setSig] = useState(''), [ack, setAck] = useState(false), [memo, setMemo] = useState(true);
  const [act, setAct] = useState<any[]>([]), [payees, setPayees] = useState<any[]>([]), [amt, setAmt] = useState(''), [alerts, setAlerts] = useState(''), [stats, setStats] = useState({ safe: 0, blocked: 0 });
  const [perm, askPerm] = useCameraPermissions(), [torch, setTorch] = useState(false), [scanMsg, setScanMsg] = useState(''), lock = useRef(false);
  const tokens: any[] = pf?.tokens || [], tok = tokens[tokIdx];

  useEffect(() => { const l = () => getMarkets().then(setMk).catch(() => {}); l(); const t = setInterval(l, 60000); return () => clearInterval(t); }, []);
  useEffect(() => { AsyncStorage.getItem('payees').then((v) => v && setPayees(JSON.parse(v))).catch(() => {}); AsyncStorage.getItem('stats').then((v) => v && setStats(JSON.parse(v))).catch(() => {}); }, []);
  useEffect(() => { if (screen === 'activity' && acct) activity(acct.address, pk?.tier === 'seeker' ? 40 : 15).then((r) => setAct(r.items)).catch((e: any) => setErr(e.message)); }, [screen]);
  const bump = (k: 'safe' | 'blocked') => { const n = { ...stats, [k]: stats[k] + 1 }; setStats(n); AsyncStorage.setItem('stats', JSON.stringify(n)).catch(() => {}); };
  const savePayee = (address: string, name: string) => { const n = [{ address, name: name || short(address) }, ...payees.filter((p) => p.address !== address)].slice(0, 8); setPayees(n); AsyncStorage.setItem('payees', JSON.stringify(n)).catch(() => {}); };

  const go = (s: string) => { setErr(''); setScanMsg(''); lock.current = false; setScreen(s); };
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn(); } catch (e: any) { const m = String(e?.message || ''); setErr(/no installed wallet|found no installed/i.test(m) ? 'NOWALLET' : m || 'Something went wrong'); } setBusy(false); };
  const doConnect = () => run(async () => { const a = await connect(); setAcct(a); const [p, k] = await Promise.all([portfolio(a.address), getPerks(a.address)]); setPf(p); setPk(k); setScreen('home'); });
  const doCheck = () => run(async () => {
    const native = !tok || tok.mint === 'SOL';
    const r = await check({ from: acct.address, to: f.to.trim(), name: f.name, amount: f.amount, mint: native ? '' : tok.mint, expect: native || !tok.listed ? '' : tok.symbol });
    setRes(r); setAck(false); if (r.verdict === 'STOP') bump('blocked'); setScreen('result');
  });
  const doSend = () => run(async () => {
    const s = await sendTransfer({ authToken: acct.authToken, from: acct.address, to: res.to, mint: tok?.mint, amount: Number(f.amount), decimals: tok?.decimals ?? 9, memo: memo ? 'vouch:v1:' + res.verdict : undefined });
    setSig(s); savePayee(res.to, f.name); bump('safe'); setScreen('done'); setPf(await portfolio(acct.address));
  });
  const accept = (raw: string) => {
    const t = raw.trim(), to = t.replace(/^solana:/i, '').split('?')[0], a = /[?&]amount=([\d.]+)/.exec(t)?.[1];
    if (!isAddr(to)) { setScanMsg('That isn’t a Solana address'); setTimeout(() => { lock.current = false; setScanMsg(''); }, 1600); return; }
    setF((p) => ({ ...p, to, amount: a || p.amount })); go('send');
  };
  const onScan = ({ data }: { data: string }) => { if (lock.current) return; lock.current = true; accept(data); };

  const imgBy: any = {}; [...(mk?.hero || []), ...(mk?.chains || []), ...(mk?.tokens || [])].forEach((m: any) => { if (m.image) imgBy[m.symbol] = m.image; });
  const sol = mk?.hero?.[0], shown = tokens.filter((t) => showAll || t.listed), unlisted = tokens.filter((t) => !t.listed).length;
  const known = res?.reasons?.some((r: any) => /paid this address before/i.test(r.text));
  const canSend = res && (res.verdict === 'CLEAR' || (res.verdict === 'HOLD' && ack));
  const enable = () => run(async () => { setAlerts(await enableAlerts(acct.address)); });

  const mkRow = (m: any) => <Row key={m.id} logo={<Logo uri={m.image} label={m.symbol} />} title={m.name} sub={m.symbol} right={px(m.price)} rightSub={pct(m.change24h)} rightColor={m.change24h >= 0 ? C.up : C.down} />;
  const sec = (title: string, action?: string, onAction?: () => void) => (
    <View style={st.secRow}><Text style={st.sec}>{title}</Text>{!!action && <Pressable onPress={onAction} style={st.seeAll}><Text style={st.seeAllT}>{action}</Text></Pressable>}</View>);
  const top = (
    <View style={st.topRow}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Bars dark /><Text style={st.brand}>Vouch</Text></View>
      {pk?.tier === 'seeker' ? <Text style={st.badge}>SEEKER{pk.sgt ? ' · GENESIS ✓' : ''}</Text> : acct ? <Pressable style={st.circle} onPress={() => { setAcct(null); setPf(null); go('connect'); }}><Icon name="menu" color={C.ink} size={20} /></Pressable> : null}
    </View>);
  const wallets = (
    <Card style={{ marginTop: 14 }}>
      <Text style={st.cardT}>No wallet found</Text>
      <Text style={st.body}>Vouch signs with a Solana wallet that supports Mobile Wallet Adapter. Install one, create or import a wallet, then come back and connect.</Text>
      <Text style={st.link} onPress={() => Linking.openURL('https://play.google.com/store/apps/details?id=com.solflare.mobile')}>Get Solflare</Text>
      <Text style={st.link} onPress={() => Linking.openURL('https://play.google.com/store/apps/details?id=app.phantom')}>Get Phantom</Text>
    </Card>);
  const errBox = err === 'NOWALLET' ? wallets : !!err && <Text style={st.err}>{err}</Text>;
  const cg = <Text style={st.attr} onPress={() => Linking.openURL('https://www.coingecko.com/en/api')}>Price data by CoinGecko</Text>;
  const shell = (light: any, dark: any) => (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 130 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={st.light}>{top}{light}</View><View style={st.darkBody}>{dark}</View>
    </ScrollView>);

  if (screen === 'scan') {
    const F = 260, fy = (H - F) / 2 - 30, dim = 'rgba(0,0,0,0.58)';
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <StatusBar barStyle="light-content" />
        {perm?.granted ? <>
          <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
          <View style={[st.dim, { top: 0, left: 0, right: 0, height: fy, backgroundColor: dim }]} />
          <View style={[st.dim, { top: fy + F, left: 0, right: 0, bottom: 0, backgroundColor: dim }]} />
          <View style={[st.dim, { top: fy, height: F, left: 0, width: (W - F) / 2, backgroundColor: dim }]} />
          <View style={[st.dim, { top: fy, height: F, right: 0, width: (W - F) / 2, backgroundColor: dim }]} />
          <View pointerEvents="none" style={{ position: 'absolute', top: fy, left: (W - F) / 2, width: F, height: F }}>
            {[{ top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 22 }, { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 22 }, { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 22 }, { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 22 }].map((c, i) => <View key={i} style={[st.corner, c]} />)}
          </View>
          <Text style={[st.scanHint, { top: fy + F + 26 }]}>{scanMsg || 'Point at a Solana address or Solana Pay QR'}</Text>
          <View style={{ position: 'absolute', bottom: 48, alignSelf: 'center' }}><Btn kind="light" icon="paste" label="Paste from clipboard" onPress={async () => accept(await Clipboard.getStringAsync())} /></View>
        </> : (
          <View style={st.center}>
            <Icon name="scan" color="#fff" size={44} />
            <Text style={[st.scanHint, { position: 'relative', marginVertical: 18 }]}>{perm && !perm.canAskAgain ? 'Camera access is off. Turn it on in Settings to scan QR codes.' : 'Vouch uses the camera only to read a payee’s QR code.'}</Text>
            {perm && !perm.canAskAgain ? <Btn kind="light" label="Open Settings" onPress={() => Linking.openSettings()} /> : <Btn kind="light" label="Allow camera" onPress={askPerm} />}
          </View>)}
        <Pressable style={[st.roundBtn, { left: 20 }]} onPress={() => go('send')}><Icon name="close" color="#fff" size={20} /></Pressable>
        {perm?.granted && <Pressable style={[st.roundBtn, { right: 20, backgroundColor: torch ? C.amber : '#00000099' }]} onPress={() => setTorch(!torch)}><Icon name="flash" color={torch ? C.deep : '#fff'} size={20} /></Pressable>}
      </View>);
  }

  let body: any = null;
  if (screen === 'connect') body = shell(<>
    <Text style={st.hero}>Pay with a{'\n'}second look.</Text>
    <Text style={st.sub}>Vouch checks who you’re paying and what you’re sending, then signs with your own wallet.</Text>
    <View style={st.row2}>{(mk?.hero || [null, null]).map((m: any, i: number) => (
      <View key={i} style={[st.mcard, i === 1 && { backgroundColor: C.deep }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Logo uri={m?.image} label={m?.symbol || '·'} size={34} /><Text style={{ color: i === 1 ? C.onDark : C.mute, fontSize: 14, fontWeight: '600' }}>{m ? (m.symbol === 'SKR' ? 'Seeker' : m.name) : '…'}</Text></View>
        <View><Text style={{ color: i === 1 ? '#fff' : C.ink, fontSize: 24, fontWeight: '700', letterSpacing: -0.8 }}>{m ? px(m.price) : '–'}</Text><Text style={{ color: m?.change24h >= 0 ? C.up : C.down, fontWeight: '700', fontSize: 13 }}>{m ? pct(m.change24h) : ' '}</Text></View>
      </View>))}</View>
    <View style={{ height: 18 }} /><Btn full label={busy ? 'Connecting…' : 'Connect wallet'} onPress={doConnect} disabled={busy} />{errBox}
  </>, <>
    {sec('Chains', mk ? 'Live' : '')}{mk?.chains?.map(mkRow)}
    {sec('Solana tokens')}{mk?.tokens?.map(mkRow)}
    {!mk && <Text style={st.mutedD}>Loading live prices…</Text>}{cg}
  </>);
  if (screen === 'home') body = shell(<>
    <Text style={st.greet}>Hi, {short(acct?.address)}{'\n'}Let’s pay safely</Text>
    <Cap style={{ marginTop: 22 }}>Total balance</Cap><Money v={pf?.totalUsd} />
    {!!sol && <Text style={{ color: sol.change24h >= 0 ? C.up : C.down, fontSize: 16, fontWeight: '600', marginTop: 4 }}>{pct(sol.change24h)} <Text style={{ color: C.mute, fontWeight: '500' }}>SOL today</Text></Text>}
    <View style={[st.row2, { marginVertical: 20 }]}><Btn icon="up" label="Send" onPress={() => go('send')} /><Btn kind="light" icon="down" label="Receive" onPress={() => go('receive')} /><Btn kind="light" icon="activity" label="Activity" onPress={() => go('activity')} /></View>
    <View style={st.row2}><StatCard icon="up" color={C.up} label="Safe sends" value={stats.safe} /><StatCard icon="down" color={C.down} label="Scams stopped" value={stats.blocked} /></View>
  </>, <>
    {sec('Your tokens', unlisted ? (showAll ? 'Hide spam' : `+${unlisted} unlisted`) : undefined, () => setShowAll(!showAll))}
    {shown.map((t: any) => <Row key={t.mint} logo={<Logo uri={imgBy[t.symbol]} label={t.symbol} />} title={t.symbol} sub={`${t.amount} · ${t.name}`} right={usd(t.valueUsd)} rightSub={t.rwa ? 'Tokenized asset' : !t.listed ? 'Unlisted' : ''} rightColor={t.listed ? C.muteDark : C.amber} />)}
    {sec('Markets', allMk ? 'Less' : 'See all', () => setAllMk(!allMk))}
    {[...(mk?.chains || []), ...(allMk ? mk?.tokens || [] : [])].slice(0, allMk ? 40 : 4).map(mkRow)}{cg}
  </>);
  if (screen === 'send') body = shell(<>
    <Text style={st.hero}>Send</Text>
    <Card style={{ marginTop: 16 }}><Cap>Pay to</Cap>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <TextInput style={[st.bigIn, { flex: 1 }]} value={f.to} onChangeText={(to) => setF({ ...f, to })} placeholder="Address or name.sol" placeholderTextColor="#B5BBB5" autoCapitalize="none" autoCorrect={false} />
        <Pressable style={st.circleDark} onPress={() => go('scan')}><Icon name="scan" color="#fff" size={22} /></Pressable>
      </View></Card>
    <Card><Cap>Name on the invoice (optional)</Cap><TextInput style={st.midIn} value={f.name} onChangeText={(name) => setF({ ...f, name })} placeholder="Acme Supplies" placeholderTextColor="#B5BBB5" /></Card>
    <Card><Cap>Token</Cap>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>{[...tokens].sort((a, b) => Number(b.listed) - Number(a.listed)).slice(0, 8).map((t: any) => { const i = tokens.indexOf(t), on = i === tokIdx; return (
        <Pressable key={t.mint} onPress={() => setTokIdx(i)} style={[st.chip, on && { backgroundColor: C.deep }]}><Logo uri={imgBy[t.symbol]} label={t.symbol} size={22} /><Text style={{ color: on ? '#fff' : C.ink, fontWeight: '700' }}>{t.symbol}</Text></Pressable>); })}</ScrollView>
      {!!tok && <Text style={[st.cap2, { marginTop: 10 }]}>You have {tok.amount} {tok.symbol}</Text>}</Card>
    <Card><Cap>Amount</Cap><TextInput style={st.bigIn} value={f.amount} onChangeText={(amount) => setF({ ...f, amount })} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor="#B5BBB5" /></Card>
    <Btn full label={busy ? 'Checking…' : 'Vouch it'} onPress={doCheck} disabled={busy || !f.to || !f.amount || !tok} />{errBox}
  </>, <>
    {sec('Saved payees')}
    {payees.map((p) => <Row key={p.address} onPress={() => setF({ ...f, to: p.address, name: p.name })} logo={<Logo label={p.name} />} title={p.name} sub={short(p.address)} right="Use" />)}
    {!payees.length && <Text style={st.mutedD}>Payees you’ve sent to safely show up here.</Text>}
  </>);
  if (screen === 'result' && res) body = shell(<>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 6 }}>
      <View style={[st.verd, { backgroundColor: VCOL[res.verdict] }]}><Icon name={VICON[res.verdict]} color="#fff" size={28} /></View>
      <Text style={[st.hero, { fontSize: 34, color: VCOL[res.verdict] }]}>{VTITLE[res.verdict]}</Text>
    </View>
    <View style={[st.row2, { marginTop: 18 }]}>
      <StatCard icon="up" color={C.ink} label="Sending" value={res.valueUsd ? usd(res.valueUsd) : '–'} />
      <StatCard icon="check" color={known ? C.up : C.amber} label="Payee" value={known ? 'Known' : 'New'} />
    </View>
    <View style={{ height: 16 }} />
    {res.verdict === 'HOLD' && <Pressable onPress={() => setAck(!ack)} style={st.tick}><Text style={st.body}>{ack ? '☑' : '☐'}  I’ve checked this another way</Text></Pressable>}
    {res.verdict !== 'STOP' && <Pressable onPress={() => setMemo(!memo)} style={st.tick}><Text style={st.body}>{memo ? '☑' : '☐'}  Attach an onchain Vouch receipt</Text></Pressable>}
    {res.verdict !== 'STOP' ? <Btn full label={busy ? 'Waiting for wallet…' : 'Sign & send'} onPress={doSend} disabled={busy || !canSend} /> : <Btn full kind="dark" label="Back, do not send" onPress={() => go('send')} />}{errBox}
  </>, <>
    {res.lookalike && <><Text style={st.sec}>Forgery suspected</Text><Text style={st.mono}>You paid before{'\n'}{res.lookalike.address}</Text><Text style={[st.mono, { marginTop: 10, color: C.down }]}>About to pay{'\n'}{res.to}</Text></>}
    {sec('Inspector’s notes')}
    {res.reasons.map((r: any, i: number) => (<Enter key={i} delay={100 + i * 70}><View style={st.note}><View style={[st.dot, { backgroundColor: LEVEL[r.level] + '33' }]}><Text style={{ color: LEVEL[r.level], fontWeight: '900' }}>{MARK[r.level]}</Text></View><Text style={st.noteT}>{r.text}</Text></View></Enter>))}{cg}
  </>);
  if (screen === 'receive' && acct) body = shell(<>
    <Text style={st.hero}>Receive</Text>
    <Card style={{ alignItems: 'center', marginTop: 16 }}><QRCode value={'solana:' + acct.address + (amt ? '?amount=' + amt : '')} size={200} color={C.deep} backgroundColor="#fff" /><Text style={[st.monoL, { marginTop: 14, textAlign: 'center' }]}>{acct.address}</Text></Card>
    <Card><Cap>Request an amount (optional)</Cap><TextInput style={st.midIn} value={amt} onChangeText={setAmt} keyboardType="decimal-pad" placeholder="Any amount" placeholderTextColor="#B5BBB5" /></Card>
    <Btn full label="Copy address" onPress={() => Clipboard.setStringAsync(acct.address)} />
  </>, <Text style={st.mutedD}>Anyone who scans this with Vouch gets the same checks before they pay you.</Text>);
  if (screen === 'activity') body = shell(<>
    <Text style={st.hero}>Activity</Text><View style={{ height: 14 }} />
    <Btn full kind={alerts ? 'light' : 'amber'} icon="activity" label={alerts === 'local' ? 'Watching while the app is open' : alerts ? 'Alerts are on' : 'Turn on dust & scam alerts'} onPress={enable} disabled={!!alerts || busy} />{errBox}
  </>, <>
    {sec('Recent transfers')}
    {act.map((x: any, i: number) => <Row key={x.sig + i} logo={<View style={[st.dot, { width: 42, height: 42, borderRadius: 21, backgroundColor: x.flag ? C.down + '33' : '#2A352E' }]}><Icon name={x.dir === 'in' ? 'down' : 'up'} color={x.flag ? C.down : C.onDark} size={20} /></View>} title={`${x.dir === 'in' ? 'From' : 'To'} ${short(x.counterparty)}`} sub={x.flag || ago(x.time)} right={`${x.amount} ${x.symbol}`} rightSub={ago(x.time)} />)}
    {!act.length && <Text style={st.mutedD}>No recent transfers.</Text>}{cg}
  </>);
  if (screen === 'done') body = shell(<>
    <View style={[st.verd, { backgroundColor: C.up, marginTop: 10 }]}><Icon name="check" color="#fff" size={28} /></View>
    <Text style={[st.hero, { marginTop: 14 }]}>Sent</Text><Text style={st.sub}>Signed in your wallet. Signature {short(sig)}{memo ? ', with a Vouch receipt on the transaction.' : '.'}</Text>
    <Btn full label="Back to wallet" onPress={() => { setF({ to: '', name: '', amount: '' }); go('home'); }} />
  </>, <Text style={st.mutedD}>Safe sends so far: {stats.safe}</Text>);

  return (
    <View style={{ flex: 1, backgroundColor: C.dark }}>
      <StatusBar barStyle="dark-content" />
      <Enter key={screen} style={{ flex: 1 }}>{body}</Enter>
      {NAV.includes(screen) && <View style={st.nav}>{NAV.map((k) => (
        <Pressable key={k} onPress={() => go(k)} style={[st.navB, screen === k && { backgroundColor: C.amber }]}><Icon name={k} color={screen === k ? C.deep : C.onDark} /></Pressable>))}</View>}
    </View>
  );
}

const st = StyleSheet.create({
  light: { backgroundColor: C.light, borderBottomLeftRadius: 38, borderBottomRightRadius: 38, paddingTop: 52, paddingHorizontal: 22, paddingBottom: 26 },
  darkBody: { paddingHorizontal: 22, paddingTop: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  brand: { color: C.ink, fontSize: 18, fontWeight: '800', letterSpacing: 0.4 },
  badge: { color: C.deep, backgroundColor: C.amber, fontSize: 10, fontWeight: '900', letterSpacing: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, overflow: 'hidden' },
  circle: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  circleDark: { width: 50, height: 50, borderRadius: 25, backgroundColor: C.deep, alignItems: 'center', justifyContent: 'center' },
  hero: { color: C.ink, fontSize: 38, lineHeight: 41, fontWeight: '800', letterSpacing: -1.6 },
  greet: { color: C.ink, fontSize: 26, lineHeight: 31, fontWeight: '600', letterSpacing: -0.6 },
  sub: { color: C.mute, fontSize: 16, lineHeight: 23, marginTop: 10, marginBottom: 20 },
  row2: { flexDirection: 'row', gap: 10 },
  mcard: { flex: 1, height: 132, backgroundColor: '#fff', borderRadius: 26, padding: 16, justifyContent: 'space-between' },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 6 },
  sec: { color: C.onDark, fontSize: 22, fontWeight: '600', letterSpacing: -0.5 },
  seeAll: { backgroundColor: '#ffffff1f', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7 }, seeAllT: { color: '#cfd6d0', fontSize: 14, fontWeight: '600' },
  mutedD: { color: C.muteDark, fontSize: 15, lineHeight: 22, marginTop: 12 }, attr: { color: C.muteDark, fontSize: 13, marginTop: 22, marginBottom: 10 },
  body: { color: C.ink, fontSize: 16, lineHeight: 23 }, cardT: { color: C.ink, fontSize: 18, fontWeight: '800', marginBottom: 6 },
  link: { color: C.moss, fontSize: 16, fontWeight: '800', marginTop: 8, textDecorationLine: 'underline' },
  err: { color: C.down, fontWeight: '700', marginTop: 12 },
  bigIn: { color: C.ink, fontSize: 24, fontWeight: '700', letterSpacing: -0.6, paddingVertical: 6 }, midIn: { color: C.ink, fontSize: 18, fontWeight: '600', paddingVertical: 6 },
  cap2: { color: C.mute, fontSize: 13 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.light, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 9, marginRight: 8 },
  verd: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  tick: { paddingVertical: 9 },
  note: { flexDirection: 'row', gap: 12, paddingVertical: 11, alignItems: 'flex-start' }, dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, noteT: { flex: 1, color: C.onDark, fontSize: 15, lineHeight: 21 },
  mono: { color: C.onDark, fontFamily: 'monospace', fontSize: 12, lineHeight: 18, marginTop: 6 }, monoL: { color: C.ink, fontFamily: 'monospace', fontSize: 12 },
  nav: { position: 'absolute', bottom: 24, alignSelf: 'center', flexDirection: 'row', backgroundColor: C.deep, borderRadius: 36, padding: 6, gap: 6, elevation: 10 },
  navB: { width: 62, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 34 },
  dim: { position: 'absolute' }, corner: { position: 'absolute', width: 44, height: 44, borderColor: C.amber },
  scanHint: { position: 'absolute', alignSelf: 'center', color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center', paddingHorizontal: 30 },
  roundBtn: { position: 'absolute', top: 52, width: 44, height: 44, borderRadius: 22, backgroundColor: '#00000099', alignItems: 'center', justifyContent: 'center' },
});
