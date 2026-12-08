import React, { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Bars, C, Enter, Hero, Pill, Seal, Vee, VC } from './src/ui';
import { check, portfolio } from './src/api';
import { connect, sendTransfer } from './src/wallet';

const short = (a?: string) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '');
const usd = (n: number | null | undefined) => (n == null ? '–' : '$' + n.toLocaleString('en', { maximumFractionDigits: 2 }));
const LEVEL: any = { stop: C.brick, warn: C.amber, ok: C.moss, info: C.mute };
const MARK: any = { stop: '×', warn: '!', ok: '✓', info: 'i' };

export default function App() {
  const [screen, setScreen] = useState('connect');
  const [acct, setAcct] = useState<any>(null), [pf, setPf] = useState<any>(null), [res, setRes] = useState<any>(null);
  const [f, setF] = useState({ to: '', name: '', amount: '' }), [tokIdx, setTokIdx] = useState(0);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [sig, setSig] = useState(''), [ack, setAck] = useState(false);
  const [perm, askPerm] = useCameraPermissions();
  const tok = pf?.tokens?.[tokIdx];
  const mood = screen === 'result' ? (res?.verdict === 'CLEAR' ? 'happy' : res?.verdict === 'HOLD' ? 'worried' : 'alarm') : screen === 'done' ? 'happy' : 'idle';

  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn(); } catch (e: any) { setErr(e?.message || 'Something went wrong'); } setBusy(false); };
  const doConnect = () => run(async () => { const a = await connect(); setAcct(a); setPf(await portfolio(a.address)); setScreen('home'); });
  const doCheck = () => run(async () => {
    const native = !tok || tok.mint === 'SOL';
    const r = await check({ from: acct.address, to: f.to.trim(), name: f.name, amount: f.amount, mint: native ? '' : tok.mint, expect: native || !tok.listed ? '' : tok.symbol });
    setRes(r); setAck(false); setScreen('result');
  });
  const doSend = () => run(async () => {
    const s = await sendTransfer({ authToken: acct.authToken, from: acct.address, to: res.to, mint: tok?.mint, amount: Number(f.amount), decimals: tok?.decimals ?? 9 });
    setSig(s); setScreen('done'); setPf(await portfolio(acct.address));
  });
  const onScan = ({ data }: { data: string }) => { // plain address or a Solana Pay link
    const m = data.replace(/^solana:/i, '').split('?'), amt = /[?&]amount=([\d.]+)/.exec(data)?.[1];
    setF((p) => ({ ...p, to: m[0], amount: amt || p.amount })); setScreen('send');
  };

  const canSend = res && (res.verdict === 'CLEAR' || (res.verdict === 'HOLD' && ack));
  const nav = screen === 'home' || screen === 'send';

  return (
    <View style={{ flex: 1, backgroundColor: C.deep }}>
      <StatusBar barStyle="light-content" />
      {screen === 'scan' ? (
        <View style={{ flex: 1 }}>
          {perm?.granted ? <CameraView style={{ flex: 1 }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} /> :
            <View style={st.center}><Text style={st.sub}>Vouch needs the camera to scan a payee’s QR code.</Text><Pill label="Allow camera" onPress={askPerm} /></View>}
          <Pressable style={st.close} onPress={() => setScreen('send')}><Text style={{ color: C.cream, fontWeight: '800' }}>Cancel</Text></Pressable>
        </View>
      ) : (
        <>
          <Hero tall={screen === 'connect' ? 0.6 : screen === 'home' ? 0.38 : 0.3}>
            <View style={st.top}><Bars /><Text style={st.brand}>Vouch</Text></View>
            <View style={{ position: 'absolute', alignSelf: 'center', top: screen === 'connect' ? 70 : 30, transform: [{ scale: screen === 'connect' ? 1.1 : 0.78 }] }}><Vee mood={mood as any} /></View>
            <Enter key={'h' + screen} style={st.heroT}>
              {screen === 'connect' && <Text style={st.h1}>Pay with a{'\n'}second look.</Text>}
              {screen === 'home' && <><Text style={st.hs}>Hi, {short(acct?.address)}</Text><Text style={st.h1}>{usd(pf?.totalUsd)}</Text></>}
              {screen === 'send' && <Text style={st.h1}>Send</Text>}
              {screen === 'result' && <Text style={st.h1}>{res?.verdict === 'CLEAR' ? 'Looks good.' : res?.verdict === 'HOLD' ? 'Hold on…' : 'Don’t send.'}</Text>}
              {screen === 'done' && <Text style={st.h1}>Sent!</Text>}
            </Enter>
          </Hero>
          <Enter key={'s' + screen} style={st.sheet}>
            <ScrollView contentContainerStyle={{ padding: 22, paddingBottom: 130 }} keyboardShouldPersistTaps="handled">
              {screen === 'connect' && <>
                <Text style={st.sub}>Banks confirm who you’re paying before money leaves. Vouch does it for Solana, then signs with your own wallet. Your keys never leave the Seed Vault.</Text>
                <Pill label={busy ? 'Connecting…' : 'Connect wallet'} onPress={doConnect} disabled={busy} />
              </>}
              {screen === 'home' && <>
                <Text style={st.label}>Your tokens</Text>
                {pf?.tokens?.map((t: any, i: number) => (
                  <Enter key={t.mint} delay={i * 70}><View style={st.row}>
                    <View style={{ flex: 1 }}><Text style={st.tk}>{t.symbol}{t.rwa ? '  · tokenized asset' : ''}{!t.listed ? '  · unlisted' : ''}</Text><Text style={st.mute}>{t.amount} {t.name}</Text></View>
                    <Text style={st.tk}>{usd(t.valueUsd)}</Text></View></Enter>))}
                {!pf?.tokens?.length && <Text style={st.sub}>Nothing here yet. Fund this wallet and pull to reload.</Text>}
                <Text style={[st.mute, { marginTop: 14 }]} onPress={() => Linking.openURL('https://www.coingecko.com/en/api')}>Price data by CoinGecko</Text>
              </>}
              {screen === 'send' && <>
                <Text style={st.label}>To</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TextInput style={[st.in, { flex: 1 }]} value={f.to} onChangeText={(to) => setF({ ...f, to })} placeholder="Address or name.sol" placeholderTextColor={C.mute} autoCapitalize="none" autoCorrect={false} />
                  <Pressable style={st.scan} onPress={() => setScreen('scan')}><Text style={{ color: C.cream, fontWeight: '800' }}>Scan</Text></Pressable>
                </View>
                <Text style={st.label}>Name on the invoice (optional)</Text>
                <TextInput style={st.in} value={f.name} onChangeText={(name) => setF({ ...f, name })} placeholder="Acme Supplies" placeholderTextColor={C.mute} />
                <Text style={st.label}>Token</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>{pf?.tokens?.map((t: any, i: number) => (
                  <Pressable key={t.mint} onPress={() => setTokIdx(i)} style={[st.chip, i === tokIdx && { backgroundColor: C.deep }]}><Text style={{ color: i === tokIdx ? C.cream : C.deep, fontWeight: '800' }}>{t.symbol}</Text></Pressable>))}</ScrollView>
                <Text style={st.label}>Amount{tok ? ` (you have ${tok.amount})` : ''}</Text>
                <TextInput style={st.in} value={f.amount} onChangeText={(amount) => setF({ ...f, amount })} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={C.mute} />
                <View style={{ height: 18 }} /><Pill label={busy ? 'Checking…' : 'Vouch it'} onPress={doCheck} disabled={busy || !f.to || !f.amount || !tok} tone="amber" />
              </>}
              {screen === 'result' && res && <>
                <View style={{ alignItems: 'center', marginTop: -70, marginBottom: 8 }}><Seal verdict={res.verdict} /></View>
                <Text style={st.mute}>To {short(res.to)}{res.via ? ` (${res.via})` : ''}{res.valueUsd ? ` · about ${usd(res.valueUsd)}` : ''}</Text>
                {res.lookalike && <View style={st.cmp}><Text style={st.cl}>You paid before</Text><Text style={st.mono}>{res.lookalike.address}</Text><Text style={st.cl}>You’re about to pay</Text><Text style={st.mono}>{res.to}</Text></View>}
                {res.reasons.map((r: any, i: number) => (
                  <Enter key={i} delay={120 + i * 80}><View style={st.reason}><Text style={[st.mk, { color: LEVEL[r.level] }]}>{MARK[r.level]}</Text><Text style={st.rt}>{r.text}</Text></View></Enter>))}
                {res.verdict === 'HOLD' && <Pressable onPress={() => setAck(!ack)} style={st.ack}><Text style={st.rt}>{ack ? '☑' : '☐'} I’ve checked this another way</Text></Pressable>}
                <View style={{ height: 14 }} />
                {res.verdict !== 'STOP' ? <Pill label={busy ? 'Waiting for wallet…' : 'Sign & send'} onPress={doSend} disabled={busy || !canSend} tone="amber" /> : <Pill label="Back, do not send" onPress={() => setScreen('send')} />}
                <Text style={[st.mute, { marginTop: 12 }]} onPress={() => Linking.openURL('https://www.coingecko.com/en/api')}>Token data by CoinGecko</Text>
              </>}
              {screen === 'done' && <>
                <Text style={st.sub}>Signed in your wallet and sent. Signature {short(sig)}.</Text>
                <Pill label="Back to wallet" onPress={() => { setF({ to: '', name: '', amount: '' }); setScreen('home'); }} />
              </>}
              {!!err && <Text style={st.err}>{err}</Text>}
            </ScrollView>
          </Enter>
          {nav && <View style={st.nav}>
            {['home', 'send'].map((k) => <Pressable key={k} onPress={() => setScreen(k)} style={[st.navB, screen === k && { backgroundColor: C.amber }]}><Text style={{ fontWeight: '800', color: screen === k ? C.deep : C.cream }}>{k === 'home' ? 'Wallet' : 'Send'}</Text></Pressable>)}
          </View>}
        </>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 46, paddingHorizontal: 22 },
  brand: { color: C.cream, fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  heroT: { position: 'absolute', left: 22, right: 22, bottom: 38 },
  h1: { color: C.cream, fontSize: 44, lineHeight: 46, fontWeight: '900', letterSpacing: -2 },
  hs: { color: C.cream, opacity: 0.85, fontSize: 16, fontWeight: '600', marginBottom: 2 },
  sheet: { flex: 1, marginTop: -28, backgroundColor: C.cream, borderTopLeftRadius: 30, borderTopRightRadius: 30 },
  sub: { color: C.deep, fontSize: 17, lineHeight: 24, marginBottom: 22 },
  label: { color: C.mute, fontSize: 12, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 16, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 18, padding: 16, marginBottom: 10 },
  tk: { color: C.deep, fontSize: 17, fontWeight: '800' }, mute: { color: C.mute, fontSize: 13 },
  in: { backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: C.deep },
  scan: { backgroundColor: C.deep, borderRadius: 16, paddingHorizontal: 18, justifyContent: 'center' },
  chip: { backgroundColor: C.card, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 10, marginRight: 8 },
  cmp: { backgroundColor: C.card, borderRadius: 14, padding: 14, marginVertical: 12 },
  cl: { color: C.mute, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginTop: 4 },
  mono: { color: C.deep, fontFamily: 'monospace', fontSize: 12 },
  reason: { flexDirection: 'row', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#C9D0A8' },
  mk: { width: 18, fontSize: 18, fontWeight: '900' }, rt: { flex: 1, color: C.deep, fontSize: 15, lineHeight: 21 },
  ack: { paddingVertical: 12 }, err: { color: C.brick, marginTop: 14, fontWeight: '700' },
  nav: { position: 'absolute', bottom: 26, alignSelf: 'center', flexDirection: 'row', backgroundColor: C.deep, borderRadius: 34, padding: 6, gap: 6, elevation: 8 },
  navB: { paddingHorizontal: 28, paddingVertical: 14, borderRadius: 28 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  close: { position: 'absolute', top: 50, right: 22, backgroundColor: '#0B2D1BCC', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 },
});
