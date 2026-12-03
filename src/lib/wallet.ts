// Wallet: balance, history and withdrawals (all checked on the server).
import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export type Wallet = { balance: number; currency: string; pending: number; withdrawing: number; total_earned: number; min_withdrawal: number };
export type WalletTx = {
  id: string;
  type: 'credit' | 'debit';
  amount: number;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
  description: string | null;
  payout_method: string | null;
  reservation_id: string | null;
  route: string | null;
  created_at: string;
  note: string | null;
};

export type PayoutCountry = { code: string; name: string; flag: string; dial: string };
const CI: PayoutCountry = { code: 'CI', name: 'Côte d’Ivoire', flag: '🇨🇮', dial: '225' };
const SN: PayoutCountry = { code: 'SN', name: 'Sénégal', flag: '🇸🇳', dial: '221' };
const BF: PayoutCountry = { code: 'BF', name: 'Burkina Faso', flag: '🇧🇫', dial: '226' };
const BJ: PayoutCountry = { code: 'BJ', name: 'Bénin', flag: '🇧🇯', dial: '229' };
const TG: PayoutCountry = { code: 'TG', name: 'Togo', flag: '🇹🇬', dial: '228' };
const CG: PayoutCountry = { code: 'CG', name: 'Congo', flag: '🇨🇬', dial: '242' };

/** Mobile-money operators we can pay out to automatically (FeexPay), with their countries. */
export const PAYOUT_METHODS: { key: string; label: string; kind: 'phone'; logo: number; bg: string; hint: string; countries: PayoutCountry[] }[] = [
  { key: 'wave', label: 'Wave', kind: 'phone', logo: require('@/assets/images/payout/wave.png'), bg: '#1DC8FF', hint: 'Côte d’Ivoire, Sénégal, Burkina', countries: [CI, SN, BF] },
  { key: 'orange_money', label: 'Orange Money', kind: 'phone', logo: require('@/assets/images/payout/orange.png'), bg: '#FF7900', hint: 'Côte d’Ivoire, Sénégal, Burkina', countries: [CI, SN, BF] },
  { key: 'mtn_momo', label: 'MTN Mobile Money', kind: 'phone', logo: require('@/assets/images/payout/mtn.png'), bg: '#FFCB05', hint: 'Côte d’Ivoire, Bénin, Congo', countries: [CI, BJ, CG] },
  { key: 'moov_money', label: 'Moov Money', kind: 'phone', logo: require('@/assets/images/payout/moov.png'), bg: '#0066B3', hint: 'Côte d’Ivoire, Bénin, Togo, Burkina', countries: [CI, BJ, TG, BF] },
];
const OLD_LABELS: Record<string, string> = { bank_transfer: 'Virement bancaire', interac: 'Interac', free_money: 'Free Money' };
export const methodLabel = (k?: string | null) => PAYOUT_METHODS.find((m) => m.key === k)?.label ?? (k ? OLD_LABELS[k] ?? k : '');

const ERR: [string, string][] = [
  ['insufficient balance', 'Solde insuffisant.'],
  ['below minimum', 'Montant inférieur au minimum de retrait.'],
  ['invalid phone', 'Numéro de téléphone invalide (avec l’indicatif, ex. +221 77 123 45 67).'],
  ['iban required', 'Indiquez votre IBAN ou RIB.'],
  ['email required', 'Indiquez une adresse courriel valide.'],
  ['withdrawal already pending', 'Vous avez déjà un retrait en cours de traitement.'],
];
export const walletError = (m: string) => ERR.find(([k]) => m.includes(k))?.[1] ?? m;

export function useWallet() {
  const { session } = useAuth();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [history, setHistory] = useState<WalletTx[] | null>(null);

  const reload = useCallback(async () => {
    if (!session) return;
    const [w, h] = await Promise.all([supabase.rpc('get_my_wallet'), supabase.rpc('get_my_wallet_history')]);
    const row = ((w.data ?? []) as Wallet[])[0];
    setWallet(
      row
        ? { ...row, balance: Number(row.balance), pending: Number(row.pending), withdrawing: Number(row.withdrawing), total_earned: Number(row.total_earned), min_withdrawal: Number(row.min_withdrawal) }
        : null,
    );
    const list = ((h.data ?? []) as WalletTx[]).map((t) => ({ ...t, amount: Number(t.amount) }));
    setHistory(list);
    // A mobile-money withdrawal still being sent: ask FeexPay once, then refresh if it is settled.
    const sending = list.find((t) => t.status === 'processing');
    if (sending && ['completed', 'failed'].includes(await checkPayout(sending.id))) reload();
  }, [session]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { wallet, history, reload };
}

export async function requestWithdrawal(input: { amount: number; method: string; phone?: string; iban?: string; email?: string; accountName?: string }) {
  const { data: id, error } = await supabase.rpc('request_withdrawal', {
    p_amount: input.amount,
    p_method: input.method,
    p_phone: input.phone || null,
    p_details: { iban: input.iban || null, email: input.email || null, account_name: input.accountName || null },
  });
  if (error) return { error: walletError(error.message) };
  // Mobile money: try to send it right away with FeexPay (otherwise it waits for an admin).
  const { data } = await supabase.functions.invoke('payouts', { body: { withdrawal_id: id } });
  return { status: (data?.status as string | undefined) ?? 'manual' };
}

/** Admin: send a pending mobile-money withdrawal again through FeexPay. */
export async function sendPayout(id: string) {
  const { data } = await supabase.functions.invoke('payouts', { body: { withdrawal_id: id } });
  return (data?.status as string | undefined) ?? 'manual';
}

export async function checkPayout(id: string) {
  const { data } = await supabase.functions.invoke('payouts', { body: { withdrawal_id: id, action: 'check' } });
  return (data?.status as string | undefined) ?? 'none';
}

export async function cancelWithdrawal(id: string) {
  const { error } = await supabase.rpc('cancel_my_withdrawal', { p_id: id });
  return error ? { error: error.message } : {};
}
