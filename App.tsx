import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Bars, C, Card, Chart, Enter, Hero, Icon, Mascot, Pill, Stat, Tag } from './src/ui';
import { activity, check, perks as getPerks, portfolio } from './src/api';
import { enableAlerts } from './src/push';
import { connect, sendTransfer } from './src/wallet';

const short = (a?: string) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '');
const usd = (n: number | null | undefined) => (n == null ? '–' : '$' + n.toLocaleString('en', { maximumFractionDigits: 2 }));
const ago = (t: number) => { const x = Math.max(0, Date.now() / 1000 - t); return x < 3600 ? Math.round(x / 60) + 'm ago' : x < 86400 ? Math.round(x / 3600) + 'h ago' : Math.round(x / 86400) + 'd ago'; };
const LEVEL: any = { stop: C.brick, warn: C.amber, ok: C.moss, info: C.mute };
const MARK: any = { stop: '×', warn: '!', ok: '✓', info: 'i' };
const TITLE: any = { CLEAR: 'Looks good!', HOLD: 'Hold on…', STOP: 'Don’t send!' };
const BIG = ['connect', 'home', 'result', 'done'];
const NAV = ['home', 'send', 'receive', 'activity'];

export default function App() {
  const { width: W, height: H } = useWindowDimensions();
  const [screen, setScreen] = useState('connect');
  const [acct, setAcct] = useState<any>(null), [pf, setPf] = useState<any>(null), [res, setRes] = useState<any>(null), [pk, setPk] = useState<any>(null);
  const [f, setF] = useState({ to: '', name: '', amount: '' }), [tokIdx, setTokIdx] = useState(0), [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [sig, setSig] = useState(''), [ack, setAck] = useState(false), [memo, setMemo] = useState(true);
  const [act, setAct] = useState<any[]>([]), [payees, setPayees] = useState<any[]>([]), [amt, setAmt] = useState(''), [alerts, setAlerts] = useState(false), [stats, setStats] = useState({ safe: 0, blocked: 0 });
  const [perm, askPerm] = useCameraPermissions();
  const tokens: any[] = pf?.tokens || [], tok = tokens[tokIdx];
  const big = BIG.includes(screen);
  const mood = screen === 'result' ? (res?.verdict === 'CLEAR' ? 'happy' : res?.verdict === 'HOLD' ? 'worried' : 'alarm') : screen === 'done' ? 'happy' : 'idle';

  // hero height and mascot size animate between screens
  const target = H * (screen === 'connect' ? 0.56 : big ? 0.42 : 0.27);
  const hh = useRef(new Animated.Value(target)).current, mv = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(hh, { toValue: target, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    Animated.spring(mv, { toValue: big ? 1 : 0, friction: 8, useNativeDriver: true }).start();
  }, [screen]);

  useEffect(() => { AsyncStorage.getItem('payees').then((v) => v && setPayees(JSON.parse(v))).catch(() => {}); AsyncStorage.getItem('stats').then((v) => v && setStats(JSON.parse(v))).catch(() => {}); }, []);
  useEffect(() => { if (screen === 'activity' && acct) activity(acct.address, pk?.tier === 'seeker' ? 40 : 15).then((r) => setAct(r.items)).catch((e) => setErr(e.message)); }, [screen]);
  const bump = (k: 'safe' | 'blocked') => { const n = { ...stats, [k]: stats[k] + 1 }; setStats(n); AsyncStorage.setItem('stats', JSON.stringify(n)).catch(() => {}); };
  const savePayee = (address: string, name: string) => { const n = [{ address, name: name || short(address) }, ...payees.filter((p) => p.address !== address)].slice(0, 8); setPayees(n); AsyncStorage.setItem('payees', JSON.stringify(n)).catch(() => {}); };

  const go = (s: string) => { setErr(''); setScreen(s); };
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
  const onScan = ({ data }: { data: string }) => { const to = data.replace(/^solana:/i, '').split('?')[0], a = /[?&]amount=([\d.]+)/.exec(data)?.[1]; setF((p) => ({ ...p, to, amount: a || p.amount })); setScreen('send'); };

  const canSend = res && (res.verdict === 'CLEAR' || (res.verdict === 'HOLD' && ack));
  const shown = tokens.filter((t) => showAll || t.listed), unlisted = tokens.filter((t) => !t.listed).length;
  const top = tokens.filter((t) => t.valueUsd).slice(0, 6), mx = Math.log10(1 + Math.max(1, ...top.map((t) => t.valueUsd)));
  const bars = top.map((t) => ({ label: t.symbol.slice(0, 4), v: Math.log10(1 + t.valueUsd) / mx }));
  const known = res?.reasons?.some((r: any) => /paid this address before/i.test(r.text));
  const tstat: any = { verified: 'Verified', native: 'SOL', impostor: 'Fake!', unlisted: 'Unlisted' };

  const wallets = (
    <Card>
      <Tag text="No wallet found" color={C.brick} />
      <Text style={st.body}>Vouch signs with a Solana wallet that supports Mobile Wallet Adapter. Install one, create or import a wallet, then come back and connect.</Text>
      <Text style={st.link} onPress={() => Linking.openURL('https://play.google.com/store/apps/details?id=com.solflare.mobile')}>Get Solflare</Text>
      <Text style={st.link} onPress={() => Linking.openURL('https://play.google.com/store/apps/details?id=app.phantom')}>Get Phantom</Text>
    </Card>
  );
  const errBox = err === 'NOWALLET' ? wallets : !!err && <Text style={st.err}>{err}</Text>;

  if (screen === 'scan') return (
    <View style={{ flex: 1, backgroundColor: C.deep }}>
      {perm?.granted ? <CameraView style={{ flex: 1 }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} /> :
        <View style={st.center}><Text style={st.body}>Vouch needs the camera to scan a payee’s QR code.</Text><Pill label="Allow camera" onPress={askPerm} /></View>}
      <View style={st.frame} pointerEvents="none" />
      <Pressable style={st.close} onPress={() => setScreen('send')}><Text style={{ color: C.cream, fontWeight: '800' }}>Cancel</Text></Pressable>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <StatusBar barStyle="light-content" />
      <Hero height={hh}>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -H * 0.09, left: -W * 0.15, transform: [{ translateY: mv.interpolate({ inputRange: [0, 1], outputRange: [-H * 0.03, 0] }) }, { scale: mv.interpolate({ inputRange: [0, 1], outputRange: [0.46, 1] }) }] }}>
          <Mascot mood={mood} width={W * 1.3} />
        </Animated.View>
        <View style={st.top}><Bars /><Text style={st.brand}>Vouch</Text>
          {pk?.tier === 'seeker' && <Text style={st.badge}>SEEKER{pk.sgt ? ' · GENESIS ✓' : ''}{pk.skr > 0 ? ' · SKR ' + pk.skr : ''}</Text>}</View>
        <Enter key={'h' + screen} style={st.heroT}>
          {screen === 'connect' && <Text style={st.h1}>Pay with a{'\n'}second look.</Text>}
          {screen === 'home' && <><Text style={st.hs}>Welcome back</Text><Text style={st.h1}>Hi, {short(acct?.address)}</Text></>}
          {screen === 'result' && <Text style={st.h1}>{TITLE[res?.verdict]}</Text>}
          {screen === 'done' && <Text style={st.h1}>Sent!</Text>}
        </Enter>
      </Hero>
      <Enter key={'s' + screen} style={st.sheet}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 130 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {screen === 'connect' && <>
            <Text style={st.body}>Banks confirm who you’re paying before money leaves. Vouch does it for Solana, then signs with your own wallet. Your keys never leave it.</Text>
            <Pill label={busy ? 'Connecting…' : 'Connect wallet'} onPress={doConnect} disabled={busy} />
            <View style={{ height: 14 }} />{errBox}
          </>}
          {screen === 'home' && <>
            <Card><Text style={st.cap}>Total balance</Text><Text style={st.big}>{usd(pf?.totalUsd)}</Text>{bars.length > 1 && <Chart data={bars} />}</Card>
            <View style={st.row3}><Stat icon="✓" value={stats.safe} label="Safe sends" color={C.moss} /><Stat icon="×" value={stats.blocked} label="Scams stopped" color={C.brick} /><Stat icon="#" value={tokens.length} label="Tokens" /></View>
            <Text style={st.sec}>Your tokens</Text>
            {shown.map((t: any, i: number) => (
              <Enter key={t.mint} delay={i * 60}><Card style={st.tokRow}>
                <View style={{ flex: 1 }}><Text style={st.tk}>{t.symbol}</Text><Text style={st.mute}>{t.amount} {t.name}{t.rwa ? ' · tokenized asset' : ''}</Text></View>
                <Text style={st.tk}>{usd(t.valueUsd)}</Text></Card></Enter>))}
            {unlisted > 0 && <Text style={[st.link, { marginBottom: 14 }]} onPress={() => setShowAll(!showAll)}>{showAll ? 'Hide' : 'Show'} {unlisted} unlisted tokens (often spam)</Text>}
            <Pill label="Send safely" onPress={() => go('send')} />
            <Text style={[st.mute, { marginTop: 14 }]} onPress={() => Linking.openURL('https://www.coingecko.com/en/api')}>Price data by CoinGecko</Text>
          </>}
          {screen === 'send' && <>
            <Card><Tag text="Pay to" />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <TextInput style={[st.bigIn, { flex: 1 }]} value={f.to} onChangeText={(to) => setF({ ...f, to })} placeholder="Address or name.sol" placeholderTextColor="#9AAA94" autoCapitalize="none" autoCorrect={false} />
                <Pressable style={st.qr} onPress={() => go('scan')}><Text style={{ color: C.cream, fontWeight: '900' }}>QR</Text></Pressable>
              </View>
              {!!payees.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>{payees.map((p) => <Pressable key={p.address} onPress={() => setF({ ...f, to: p.address, name: p.name })} style={st.chip}><Text style={{ color: C.deep, fontWeight: '800' }}>{p.name}</Text></Pressable>)}</ScrollView>}
            </Card>
            <Card><Tag text="Name on the invoice · optional" /><TextInput style={st.midIn} value={f.name} onChangeText={(name) => setF({ ...f, name })} placeholder="Acme Supplies" placeholderTextColor="#9AAA94" /></Card>
            <Card><Tag text="Token" />
              {[...tokens].sort((a, b) => Number(b.listed) - Number(a.listed)).slice(0, 6).map((t: any, n: number) => { const i = tokens.indexOf(t), on = i === tokIdx; return (
                <Pressable key={t.mint} onPress={() => setTokIdx(i)} style={[st.opt, on && { backgroundColor: C.moss + '22', borderColor: C.moss }]}>
                  <View style={[st.num, on && { backgroundColor: C.moss }]}><Text style={{ color: on ? C.cream : C.mute, fontWeight: '900', fontSize: 12 }}>{n + 1}</Text></View>
                  <Text style={[st.tk, { flex: 1 }]}>{t.symbol} <Text style={st.mute}>{t.amount}</Text></Text>{on && <Text style={{ color: C.moss, fontWeight: '900' }}>✓</Text>}
                </Pressable>); })}
            </Card>
            <Card><Tag text="Amount" /><TextInput style={st.bigIn} value={f.amount} onChangeText={(amount) => setF({ ...f, amount })} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor="#9AAA94" /></Card>
            <Pill label={busy ? 'Checking…' : 'Vouch it'} onPress={doCheck} disabled={busy || !f.to || !f.amount || !tok} />
            <View style={{ height: 12 }} />{errBox}
          </>}
          {screen === 'result' && res && <>
            <View style={[st.row3, { marginTop: -58 }]}>
              <Stat icon="$" value={res.valueUsd ? usd(res.valueUsd) : '–'} label="Sending" />
              <Stat icon="@" value={known ? 'Known' : 'New'} label="Payee" color={known ? C.moss : C.amber} />
              <Stat icon="◆" value={tstat[res.asset?.status] || '–'} label="Token" color={res.asset?.status === 'impostor' ? C.brick : C.moss} />
            </View>
            <View style={{ height: 12 }} />
            {res.lookalike && <Card><Tag text="Forgery suspected" color={C.brick} /><Text style={st.cl}>You paid before</Text><Text style={st.mono}>{res.lookalike.address}</Text><Text style={st.cl}>You’re about to pay</Text><Text style={st.mono}>{res.to}</Text></Card>}
            <Card><Tag text="Inspector’s notes" />
              {res.reasons.map((r: any, i: number) => (<Enter key={i} delay={120 + i * 80}><View style={st.reason}><Text style={[st.mk, { color: LEVEL[r.level] }]}>{MARK[r.level]}</Text><Text style={st.rt}>{r.text}</Text></View></Enter>))}
            </Card>
            {res.verdict === 'HOLD' && <Pressable onPress={() => setAck(!ack)} style={st.ack}><Text style={st.rt}>{ack ? '☑' : '☐'} I’ve checked this another way</Text></Pressable>}
            {res.verdict !== 'STOP' && <Pressable onPress={() => setMemo(!memo)} style={st.ack}><Text style={st.rt}>{memo ? '☑' : '☐'} Attach an onchain Vouch receipt</Text></Pressable>}
            {res.verdict !== 'STOP' ? <Pill label={busy ? 'Waiting for wallet…' : 'Sign & send'} onPress={doSend} disabled={busy || !canSend} /> : <Pill label="Back, do not send" onPress={() => go('send')} />}
            <View style={{ height: 12 }} />{errBox}
            <Text style={[st.mute, { marginTop: 8 }]} onPress={() => Linking.openURL('https://www.coingecko.com/en/api')}>Token data by CoinGecko</Text>
          </>}
          {screen === 'receive' && acct && <>
            <Card style={{ alignItems: 'center' }}><Tag text="Your address" />
              <QRCode value={'solana:' + acct.address + (amt ? '?amount=' + amt : '')} size={200} color={C.deep} backgroundColor={C.card} />
              <Text style={[st.mono, { marginTop: 14, textAlign: 'center' }]}>{acct.address}</Text></Card>
            <Card><Tag text="Request an amount · optional" /><TextInput style={st.midIn} value={amt} onChangeText={setAmt} keyboardType="decimal-pad" placeholder="Any amount" placeholderTextColor="#9AAA94" /></Card>
            <Pill label="Copy address" onPress={() => Clipboard.setStringAsync(acct.address)} />
            <Text style={[st.mute, { marginTop: 12 }]}>Anyone who scans this with Vouch gets the same checks before they pay you.</Text>
          </>}
          {screen === 'activity' && <>
            <Pill label={alerts ? 'Alerts are on' : 'Turn on dust & scam alerts'} onPress={() => run(async () => { await enableAlerts(acct.address); setAlerts(true); })} disabled={alerts || busy} tone="amber" />
            <View style={{ height: 12 }} />{errBox}
            <Text style={st.sec}>Recent activity</Text>
            {act.map((x: any, i: number) => (
              <Enter key={x.sig + i} delay={i * 50}><Card style={[st.tokRow, x.flag && { borderLeftWidth: 5, borderLeftColor: C.brick }]}>
                <Text style={[st.mk, { color: x.dir === 'in' ? C.moss : C.deep, fontSize: 22 }]}>{x.dir === 'in' ? '↓' : '↑'}</Text>
                <View style={{ flex: 1 }}><Text style={st.tk}>{x.dir === 'in' ? 'From' : 'To'} {short(x.counterparty)}</Text><Text style={st.mute}>{x.amount} {x.symbol} · {ago(x.time)}</Text>
                  {!!x.flag && <Text style={{ color: C.brick, fontSize: 13, fontWeight: '700', marginTop: 4 }}>{x.flag}</Text>}</View></Card></Enter>))}
            {!act.length && <Text style={st.body}>No recent transfers.</Text>}
            <Text style={st.mute} onPress={() => Linking.openURL('https://www.coingecko.com/en/api')}>Token data by CoinGecko</Text>
          </>}
          {screen === 'done' && <>
            <Card><Tag text="Signed in your wallet" /><Text style={st.body}>Sent. Signature {short(sig)}{memo ? ', with a Vouch receipt memo on the transaction.' : '.'}</Text></Card>
            <Pill label="Back to wallet" onPress={() => { setF({ to: '', name: '', amount: '' }); go('home'); }} />
          </>}
        </ScrollView>
      </Enter>
      {NAV.includes(screen) && (
        <View style={st.nav}>{NAV.map((k) => (
          <Pressable key={k} onPress={() => go(k)} style={[st.navB, screen === k && { backgroundColor: C.amber }]}><Icon name={k} color={screen === k ? C.deep : C.cream} /></Pressable>))}
        </View>)}
    </View>
  );
}

const st = StyleSheet.create({
  top: { position: 'absolute', top: 44, left: 22, right: 22, flexDirection: 'row', alignItems: 'center', gap: 12 },
  brand: { color: C.cream, fontSize: 17, fontWeight: '900', letterSpacing: 1.2 },
  badge: { marginLeft: 'auto', color: C.deep, backgroundColor: C.amber, fontSize: 10, fontWeight: '900', letterSpacing: 1, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, overflow: 'hidden' },
  heroT: { position: 'absolute', left: 22, right: 22, bottom: 50 },
  h1: { color: '#FFFFFF', fontSize: 46, lineHeight: 47, fontWeight: '900', letterSpacing: -2.2 },
  hs: { color: C.cream, opacity: 0.9, fontSize: 16, fontWeight: '700', marginBottom: 2 },
  sheet: { flex: 1, marginTop: -30, backgroundColor: C.cream, borderTopLeftRadius: 34, borderTopRightRadius: 34 },
  body: { color: C.deep, fontSize: 16, lineHeight: 23, marginBottom: 18 },
  link: { color: C.moss, fontSize: 15, fontWeight: '800', textDecorationLine: 'underline', marginTop: 6 },
  cap: { color: C.mute, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  big: { color: C.deep, fontSize: 40, fontWeight: '900', letterSpacing: -2 },
  row3: { flexDirection: 'row', gap: 10, marginBottom: 6 },
  sec: { color: C.deep, fontSize: 18, fontWeight: '900', marginTop: 14, marginBottom: 10 },
  tokRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 10 },
  tk: { color: C.deep, fontSize: 17, fontWeight: '900' }, mute: { color: C.mute, fontSize: 13 },
  bigIn: { color: C.deep, fontSize: 24, fontWeight: '900', letterSpacing: -0.8, paddingVertical: 4 },
  midIn: { color: C.deep, fontSize: 18, fontWeight: '700', paddingVertical: 4 },
  qr: { backgroundColor: C.deep, borderRadius: 16, width: 54, height: 54, alignItems: 'center', justifyContent: 'center' },
  chip: { backgroundColor: C.cream, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: C.line, borderRadius: 16, padding: 12, marginBottom: 8 },
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  cl: { color: C.mute, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginTop: 4 },
  mono: { color: C.deep, fontFamily: 'monospace', fontSize: 12 },
  reason: { flexDirection: 'row', gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.line },
  mk: { width: 20, fontSize: 18, fontWeight: '900' }, rt: { flex: 1, color: C.deep, fontSize: 15, lineHeight: 21 },
  ack: { paddingVertical: 10 }, err: { color: C.brick, fontWeight: '700' },
  nav: { position: 'absolute', bottom: 24, alignSelf: 'center', flexDirection: 'row', backgroundColor: C.deep, borderRadius: 36, padding: 6, gap: 6, elevation: 10 },
  navB: { width: 62, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  frame: { position: 'absolute', top: '28%', alignSelf: 'center', width: 250, height: 250, borderWidth: 3, borderColor: C.amber, borderRadius: 28 },
  close: { position: 'absolute', top: 50, right: 22, backgroundColor: '#0B2D1BCC', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 },
});
