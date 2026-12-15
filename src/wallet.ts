import { Buffer } from 'buffer';
import { transact, Web3MobileWallet } from '@solana-mobile/mobile-wallet-adapter-protocol-web3js';
import { Connection, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, getAssociatedTokenAddressSync } from '@solana/spl-token';

const RPC = process.env.EXPO_PUBLIC_SOLANA_RPC || 'https://api.mainnet-beta.solana.com';
const ID = { name: 'Vouch', uri: 'https://vouch.example', icon: 'favicon.ico' }; // set your real URI
const CHAIN = 'solana:mainnet'; // use 'solana:devnet' while testing

// Keys never touch this app: the Seed Vault (Seeker) or the Fake Wallet holds them and signs.
export const connect = () => transact(async (w: Web3MobileWallet) => {
  const a = await w.authorize({ chain: CHAIN, identity: ID });
  return { address: new PublicKey(Buffer.from(a.accounts[0].address, 'base64')).toBase58(), authToken: a.auth_token };
});

export async function sendTransfer(p: { authToken: string; from: string; to: string; mint?: string; amount: number; decimals: number; memo?: string }) {
  const conn = new Connection(RPC, 'confirmed'), from = new PublicKey(p.from), to = new PublicKey(p.to), ixs: any[] = [];
  if (!p.mint || p.mint === 'SOL') ixs.push(SystemProgram.transfer({ fromPubkey: from, toPubkey: to, lamports: Math.round(p.amount * LAMPORTS_PER_SOL) }));
  else {
    const mint = new PublicKey(p.mint), prog = (await conn.getAccountInfo(mint))!.owner; // classic Token or Token-2022
    const src = getAssociatedTokenAddressSync(mint, from, false, prog), dst = getAssociatedTokenAddressSync(mint, to, true, prog);
    ixs.push(createAssociatedTokenAccountIdempotentInstruction(from, dst, to, mint, prog),
      createTransferCheckedInstruction(src, mint, dst, from, BigInt(Math.round(p.amount * 10 ** p.decimals)), p.decimals, [], prog));
  }
  if (p.memo) ixs.push(new TransactionInstruction({ programId: new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'), keys: [], data: Buffer.from(p.memo) })); // onchain Vouch receipt
  const { blockhash } = await conn.getLatestBlockhash();
  const tx = new Transaction({ feePayer: from, recentBlockhash: blockhash }).add(...ixs);
  return transact(async (w: Web3MobileWallet) => {
    await w.authorize({ chain: CHAIN, identity: ID, auth_token: p.authToken });
    const [sig] = await w.signAndSendTransactions({ transactions: [tx] });
    return sig;
  });
}

// Registers a Vouch name: the wallet signs a memo that says "this address claims this name". The proxy verifies it onchain.
export async function registerName(p: { authToken: string; address: string; name: string }) {
  const conn = new Connection(RPC, 'confirmed'), owner = new PublicKey(p.address);
  const ix = new TransactionInstruction({ programId: new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'), keys: [{ pubkey: owner, isSigner: true, isWritable: false }], data: Buffer.from('vouch:name:v1:' + p.name) });
  const { blockhash } = await conn.getLatestBlockhash();
  const tx = new Transaction({ feePayer: owner, recentBlockhash: blockhash }).add(ix);
  return transact(async (w: Web3MobileWallet) => {
    await w.authorize({ chain: CHAIN, identity: ID, auth_token: p.authToken });
    const [sig] = await w.signAndSendTransactions({ transactions: [tx] });
    return sig;
  });
}
