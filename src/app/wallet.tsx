import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { confirm, notify } from '@/components/admin-ui';
import { BackButton, BrandHeader, Button, Card, Logo, T } from '@/components/ui';
import { findCountry } from '@/data/countries';
import { useAuth } from '@/lib/auth';
import { money } from '@/lib/listings';
import { cancelWithdrawal, methodLabel, PAYOUT_METHODS, requestWithdrawal, useWallet, type WalletTx } from '@/lib/wallet';
import { colors, fonts, radius } from '@/theme';

const STATUS: Record<WalletTx['status'], { label: string; color: string }> = {
  completed: { label: 'Terminé', color: colors.textFaint },
  pending: { label: 'En cours', color: colors.warning },
  processing: { label: 'Envoi en cours', color: colors.warning },
  failed: { label: 'Refusé', color: colors.danger },
  cancelled: { label: 'Annulé', color: colors.textFaint },
};

const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });

export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  const { session, profile, loading } = useAuth();
  const { wallet, history, reload } = useWallet();
  const [open, setOpen] = useState(false);
  const [tooLow, setTooLow] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (loading) return;
      if (!session) router.replace('/auth');
      else reload();
    }, [loading, session, reload]),
  );

  if (loading || !session) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  const cur = wallet?.currency ?? 'EUR';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <BrandHeader top={insets.top}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 26 }}>
          <BackButton />
          <T v="title">Portefeuille</T>
        </View>
      </BrandHeader>

      <View style={{ paddingHorizontal: 16, marginTop: 22 }}>
        <View style={styles.card}>
          <LinearGradient colors={['#2A2418', '#151B24', '#0B1626']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={styles.glow} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Logo size={20} tagline={false} />
            <Ionicons name="wifi" size={20} color={colors.textMuted} style={{ transform: [{ rotate: '90deg' }] }} />
          </View>
          <View>
            <T v="label" color={colors.textMuted}>
              Solde disponible
            </T>
            {wallet ? (
              <T v="display" color={colors.goldBright} style={{ fontSize: 38, lineHeight: 46 }}>
                {money(wallet.balance, cur)}
              </T>
            ) : (
              <ActivityIndicator color={colors.gold} style={{ alignSelf: 'flex-start', marginVertical: 12 }} />
            )}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View>
              <T v="caption" color={colors.textMuted}>
                En attente de livraison
              </T>
              <T v="bodyStrong">{money(wallet?.pending ?? 0, cur)}</T>
            </View>
            <T v="caption" color={colors.textMuted} style={{ letterSpacing: 1.5 }} numberOfLines={1}>
              {(profile?.full_name ?? '').toUpperCase()}
            </T>
          </View>
        </View>

        {!!wallet?.withdrawing && (
          <T v="small" color={colors.warning} style={{ marginTop: 10 }}>
            Retrait en cours : {money(wallet.withdrawing, cur)}
          </T>
        )}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <Button
            title="Retirer"
            icon="arrow-up"
            style={{ flex: 1 }}
            onPress={() => {
              if (!wallet || wallet.balance < wallet.min_withdrawal) return setTooLow(true);
              setOpen(true);
            }}
          />
        </View>
        {tooLow && (
          <View style={styles.tooLow}>
            <Ionicons name="information-circle" size={18} color={colors.gold} />
            <T v="small" style={{ flex: 1 }}>
              Vous pourrez retirer vos fonds dès que votre solde atteint {money(wallet?.min_withdrawal ?? 10, cur)}. Solde actuel : {money(wallet?.balance ?? 0, cur)}.
            </T>
          </View>
        )}
        <T v="caption" color={colors.textFaint} style={{ marginTop: 8 }}>
          L’argent d’un transport arrive ici quand la livraison est confirmée avec le code du destinataire. Gains totaux : {money(wallet?.total_earned ?? 0, cur)}.
        </T>

        <T v="title" style={{ fontSize: 24, marginTop: 28, marginBottom: 12 }}>
          Historique
        </T>
        <Card style={{ paddingVertical: 4 }}>
          {!history ? (
            <ActivityIndicator color={colors.gold} style={{ margin: 20 }} />
          ) : history.length === 0 ? (
            <T v="small" color={colors.textMuted} style={{ paddingVertical: 16, textAlign: 'center' }}>
              Aucun mouvement pour l’instant.
            </T>
          ) : (
            history.map((t, i) => {
              const credit = t.type === 'credit';
              const s = STATUS[t.status];
              return (
                <Pressable
                  key={t.id}
                  disabled={!t.reservation_id && t.status !== 'pending'}
                  onPress={async () => {
                    if (t.reservation_id) return router.push({ pathname: '/reservation/[id]', params: { id: t.reservation_id } });
                    if (t.status === 'pending' && (await confirm('Annuler ce retrait ?', 'Le montant reviendra sur votre solde.'))) {
                      const r = await cancelWithdrawal(t.id);
                      if (r.error) notify(r.error);
                      reload();
                    }
                  }}
                  style={[styles.tx, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                  <View style={[styles.txIcon, credit && { borderColor: colors.borderGold }]}>
                    <Ionicons name={credit ? 'arrow-down' : 'arrow-up'} size={18} color={credit ? colors.gold : colors.text} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T v="bodyStrong" numberOfLines={1}>
                      {credit ? (t.route ? `Transport ${t.route}` : t.description ?? 'Crédit') : `Retrait ${methodLabel(t.payout_method)}`}
                    </T>
                    <T v="caption" color={colors.textMuted} numberOfLines={2}>
                      {day(t.created_at)}
                      {t.status === 'pending' && !credit ? ' · touchez pour annuler' : ''}
                      {t.note ? ` · ${t.note}` : ''}
                    </T>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T v="bodyStrong" color={credit ? colors.goldBright : colors.text} style={{ fontFamily: fonts.semibold }}>
                      {credit ? '+' : '−'}
                      {money(t.amount, cur)}
                    </T>
                    <T v="caption" color={s.color}>
                      {s.label}
                    </T>
                  </View>
                </Pressable>
              );
            })
          )}
        </Card>
      </View>

      {wallet && (
        <WithdrawSheet
          visible={open}
          onClose={() => setOpen(false)}
          balance={wallet.balance}
          min={wallet.min_withdrawal}
          currency={cur}
          defaultPhone={profile?.phone ?? ''}
          country={profile?.country ?? ''}
          onDone={(status) => {
            setOpen(false);
            reload();
            notify(
              status === 'completed'
                ? 'C’est envoyé ! L’argent est arrivé sur votre compte mobile money.'
                : status === 'processing'
                  ? 'Envoi en cours sur votre compte mobile money. Vous recevrez une notification dès que c’est arrivé.'
                  : status === 'failed'
                    ? 'L’opérateur a refusé l’envoi. Le montant est de retour sur votre portefeuille : vérifiez le numéro et réessayez.'
                    : 'Demande envoyée. Vous serez notifié dès que le virement est fait (en général sous 48 h).',
            );
          }}
        />
      )}
    </ScrollView>
  );
}

function WithdrawSheet({
  visible,
  onClose,
  balance,
  min,
  currency,
  defaultPhone,
  country,
  onDone,
}: {
  visible: boolean;
  onClose: () => void;
  balance: number;
  min: number;
  currency: string;
  defaultPhone: string;
  country: string;
  onDone: (status?: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [method, setMethod] = useState('wave');
  const home = findCountry(country)?.code;
  const pickCountry = (key: string) => {
    const list = PAYOUT_METHODS.find((x) => x.key === key)!.countries;
    return (list.find((c) => c.code === home) ?? list[0]).code;
  };
  const [cc, setCc] = useState(() => pickCountry('wave'));
  const [amount, setAmount] = useState(String(balance));
  const [phone, setPhone] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const m = PAYOUT_METHODS.find((x) => x.key === method)!;
  const ctry = m.countries.find((c) => c.code === cc) ?? m.countries[0];
  const n = Number(amount.replace(',', '.'));
  // The user types only the local number; the country code comes from the chosen country.
  let local = phone.replace(/\D/g, '');
  if (local.startsWith('00' + ctry.dial)) local = local.slice(2 + ctry.dial.length);
  else if (local.startsWith(ctry.dial) && local.length > 10) local = local.slice(ctry.dial.length);
  const digits = ctry.dial + local;
  const pretty = '+' + digits.replace(/^(\d{3})(\d{2})(\d{2})(\d{2})(\d{2})(\d*)$/, '$1 $2 $3 $4 $5 $6').trim();

  // Step 1: check, then show the confirmation (number + amount) before anything is sent.
  const review = () => {
    setError(null);
    if (!n || n < min) return setError(`Minimum ${money(min, currency)}.`);
    if (n > balance) return setError('Montant supérieur à votre solde.');
    if (local.length < 8) return setError(`Entrez votre numéro ${m.label} (${local.length} chiffres saisis).`);
    setConfirming(true);
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await requestWithdrawal({ amount: n, method, phone: '+' + digits });
    setBusy(false);
    if (r.error) {
      setConfirming(false);
      return setError(r.error);
    }
    onDone(r.status);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={styles.sheet} contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: insets.bottom + 20 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T v="h2" style={{ flex: 1 }}>
              Retirer mon argent
            </T>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>
          <T v="caption" color={colors.textMuted}>
            Disponible : {money(balance, currency)} · minimum {money(min, currency)}
          </T>

          <T v="caption" color={colors.textMuted}>
            Montant ({currency})
          </T>
          <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" style={styles.input} />

          <T v="caption" color={colors.textMuted}>
            Recevoir par
          </T>
          <View style={{ gap: 8 }}>
            {PAYOUT_METHODS.map((x) => (
              <Pressable key={x.key} onPress={() => (setMethod(x.key), setCc(pickCountry(x.key)), setConfirming(false))} style={[styles.method, method === x.key && { borderColor: colors.gold, backgroundColor: colors.goldSoft }]}>
                <View style={[styles.logo, { backgroundColor: x.bg }]}>
                  <Image source={x.logo} style={{ width: '100%', height: '100%' }} contentFit="contain" />
                </View>
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">{x.label}</T>
                  <T v="caption" color={colors.textMuted}>
                    {x.hint}
                  </T>
                </View>
                {method === x.key && <Ionicons name="checkmark-circle" size={20} color={colors.gold} />}
              </Pressable>
            ))}
          </View>

          <T v="caption" color={colors.textMuted}>
            Pays de votre compte {m.label}
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {m.countries.map((c) => (
              <Pressable
                key={c.code}
                onPress={() => (setCc(c.code), setConfirming(false))}
                style={[styles.country, cc === c.code && { borderColor: colors.gold, backgroundColor: colors.goldSoft }]}>
                <T v="body">{c.flag}</T>
                <T v="small" style={{ fontFamily: fonts.semibold }}>
                  {c.name}
                </T>
              </Pressable>
            ))}
          </View>

          <T v="caption" color={colors.textMuted}>
            Votre numéro {m.label}
          </T>
          <View style={[styles.input, { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 0 }]}>
            <T v="bodyStrong" color={colors.goldBright}>
              {ctry.flag} +{ctry.dial}
            </T>
            <TextInput
              value={phone}
              onChangeText={(v) => (setPhone(v), setConfirming(false))}
              keyboardType="phone-pad"
              placeholder="07 00 00 00 00"
              placeholderTextColor={colors.textFaint}
              style={{ flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 16, height: 48 }}
            />
          </View>

          {error && (
            <T v="small" color={colors.danger}>
              {error}
            </T>
          )}
          {confirming ? (
            <View style={styles.confirm}>
              <T v="bodyStrong" style={{ textAlign: 'center' }}>
                Confirmez l’envoi
              </T>
              <T v="title" style={{ textAlign: 'center', fontSize: 26 }}>
                {money(n, currency)}
              </T>
              <T v="small" color={colors.textMuted} style={{ textAlign: 'center' }}>
                vers {m.label} · {ctry.flag} {ctry.name}
              </T>
              <T v="h2" style={{ textAlign: 'center', letterSpacing: 1 }}>
                {pretty}
              </T>
              <T v="caption" color={colors.warning} style={{ textAlign: 'center' }}>
                Vérifiez bien le numéro : un envoi vers un mauvais numéro ne peut pas être annulé.
              </T>
              {busy ? (
                <ActivityIndicator color={colors.gold} style={{ height: 56 }} />
              ) : (
                <>
                  <Button title="Oui, envoyer" icon="checkmark" onPress={submit} />
                  <Button title="Modifier" variant="dark" small onPress={() => setConfirming(false)} />
                </>
              )}
            </View>
          ) : (
            <Button title="Continuer" icon="arrow-forward" onPress={review} />
          )}
          <T v="caption" color={colors.textFaint} style={{ textAlign: 'center' }}>
            L’argent arrive sur votre compte mobile money en quelques minutes.
          </T>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  tooLow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.borderGold, backgroundColor: colors.goldSoft },
  card: {
    height: 210,
    borderRadius: radius.xl,
    padding: 22,
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderGold,
  },
  glow: { position: 'absolute', width: 240, height: 240, borderRadius: 120, right: -70, top: -90, backgroundColor: colors.gold, opacity: 0.12 },
  tx: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  txIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong },
  sheet: { maxHeight: '92%', backgroundColor: colors.bgRaised, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.border },
  input: {
    height: 50,
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 16,
  },
  method: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  country: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  logo: { width: 44, height: 44, borderRadius: 10, overflow: 'hidden', padding: 4 },
  confirm: { gap: 8, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.borderGold, backgroundColor: colors.goldSoft },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
