import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { DeeCareError, deeCareApi, type SupportConfig, type Ticket, type TicketMessage } from './api';
import { Btn, ErrorNote, Loading, Panel, STATUS_LABEL, Screen, Txt, formatDate, useTheme, type SupportNav } from './ui';

const message = (e: unknown) => (e instanceof DeeCareError ? e.message : 'Une erreur est survenue. Veuillez réessayer.');

const CATEGORY_LABEL: Record<string, string> = {
  paiement: 'Paiement',
  remboursement: 'Remboursement',
  annulation: 'Annulation',
  connexion: 'Compte ou connexion',
  probleme_technique: 'Problème technique',
  litige: 'Litige',
  autre: 'Autre',
};
const categoryLabel = (c: string) => CATEGORY_LABEL[c] ?? c;

function Field(props: React.ComponentProps<typeof TextInput>) {
  const t = useTheme();
  return (
    <TextInput
      placeholderTextColor={t.colors.textFaint}
      {...props}
      style={[
        { backgroundColor: t.colors.field, borderColor: t.colors.border, borderRadius: t.radius, color: t.colors.text, fontFamily: t.fonts.regular },
        styles.field,
        props.style,
      ]}
    />
  );
}

/** « Mes réclamations » */
export function TicketsScreen({ nav }: { nav: SupportNav }) {
  const t = useTheme();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    deeCareApi
      .tickets()
      .then((r) => setTickets(r.tickets))
      .catch((e) => setError(message(e)));
  }, []);
  useEffect(load, [load]);

  return (
    <Screen title="Mes réclamations" onBack={nav.back}>
      {error ? <ErrorNote message={error} onRetry={load} /> : !tickets ? <Loading /> : null}
      {tickets?.length === 0 ? (
        <Panel style={{ gap: 12, alignItems: 'center' }}>
          <Txt center>Vous n&apos;avez aucune réclamation.</Txt>
          <Btn title="Écrire au support" kind="outline" onPress={nav.openNewTicket} />
        </Panel>
      ) : null}
      {tickets?.map((ticket) => (
        <Pressable key={ticket.id} onPress={() => nav.openTicket(ticket.id)} accessibilityRole="button">
          <Panel style={{ gap: 6 }}>
            <View style={styles.between}>
              <Txt v="small" color={t.colors.accent}>
                {ticket.reference}
              </Txt>
              <Txt v="small" color={ticket.status === 'resolved' ? t.colors.success : t.colors.textMuted}>
                {STATUS_LABEL[ticket.status] ?? ticket.status}
              </Txt>
            </View>
            <Txt v="strong">{ticket.subject}</Txt>
            <Txt v="small">
              {ticket.app.name ? `${ticket.app.name} · ` : ''}
              {categoryLabel(ticket.category)} · {formatDate(ticket.createdAt)}
            </Txt>
          </Panel>
        </Pressable>
      ))}
    </Screen>
  );
}

/** Détail d'une réclamation, avec les échanges et la réponse. */
export function TicketScreen({ nav, id }: { nav: SupportNav; id: string }) {
  const t = useTheme();
  const [data, setData] = useState<{ ticket: Ticket; messages: TicketMessage[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(() => {
    setError(null);
    deeCareApi
      .ticket(id)
      .then(setData)
      .catch((e) => setError(message(e)));
  }, [id]);
  useEffect(load, [load]);

  const send = async () => {
    const body = reply.trim();
    if (!body) return;
    setSending(true);
    try {
      await deeCareApi.reply(id, body);
      setReply('');
      load();
    } catch (e) {
      setError(message(e));
    } finally {
      setSending(false);
    }
  };

  const AUTHOR: Record<string, string> = { user: 'Vous', staff: 'Équipe du support', assistant: 'Assistante virtuelle', system: 'Information' };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen title={data?.ticket.reference ?? 'Réclamation'} onBack={nav.back}>
        {error ? <ErrorNote message={error} onRetry={load} /> : !data ? <Loading /> : null}
        {data ? (
          <>
            <View style={{ gap: 4 }}>
              <Txt v="title">{data.ticket.subject}</Txt>
              <Txt v="small">
                {data.ticket.app.name ? `${data.ticket.app.name} · ` : ''}
                {categoryLabel(data.ticket.category)} · {STATUS_LABEL[data.ticket.status] ?? data.ticket.status}
              </Txt>
            </View>
            {data.messages.map((m) => (
              <Panel key={m.id} style={{ gap: 6, borderColor: m.author === 'user' ? t.colors.border : t.colors.accent }}>
                <View style={styles.between}>
                  <Txt v="small" color={m.author === 'user' ? t.colors.textMuted : t.colors.accent}>
                    {AUTHOR[m.author] ?? m.author}
                  </Txt>
                  <Txt v="small">{formatDate(m.createdAt)}</Txt>
                </View>
                <Txt color={t.colors.text}>{m.body}</Txt>
              </Panel>
            ))}
            {data.ticket.status === 'closed' ? (
              <Txt v="small" center>
                Cette réclamation est fermée. Vous pouvez en créer une nouvelle.
              </Txt>
            ) : (
              <>
                <Field value={reply} onChangeText={setReply} placeholder="Votre réponse" multiline style={{ minHeight: 90, textAlignVertical: 'top' }} maxLength={5000} />
                <Btn title="Envoyer" onPress={send} busy={sending} disabled={!reply.trim()} />
              </>
            )}
          </>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

/** « Écrire au support » : nouvelle réclamation. */
export function NewTicketScreen({ nav }: { nav: SupportNav }) {
  const t = useTheme();
  const [config, setConfig] = useState<SupportConfig | null>(null);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('autre');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; delay: string; id: string } | null>(null);

  useEffect(() => {
    deeCareApi.config().then(setConfig).catch(() => {});
  }, []);

  const submit = async () => {
    setSending(true);
    setError(null);
    try {
      const r = await deeCareApi.createTicket({ subject: subject.trim(), description: description.trim(), category });
      setDone({ reference: r.ticket.reference, id: r.ticket.id, delay: `${r.responseDelay.minHours} à ${r.responseDelay.maxHours} heures` });
    } catch (e) {
      setError(message(e));
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <Screen title="Réclamation envoyée" onBack={nav.back}>
        <Panel style={{ gap: 10, alignItems: 'center' }}>
          <Txt v="small">Numéro de réclamation</Txt>
          <Txt v="title" color={t.colors.accent}>
            {done.reference}
          </Txt>
          <Txt center>Notre équipe vous répondra sous {done.delay}. Vous pouvez suivre votre réclamation ici, dans l&apos;application.</Txt>
        </Panel>
        <Btn title="Voir ma réclamation" onPress={() => nav.openTicket(done.id)} />
        <Btn title="Fermer" kind="outline" onPress={nav.back} />
      </Screen>
    );
  }

  const categories = config?.ticketCategories ?? ['autre'];
  const valid = subject.trim().length >= 3 && description.trim().length >= 1;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen title="Écrire au support" onBack={nav.back}>
        <Txt v="strong">De quoi s&apos;agit-il ?</Txt>
        <View style={styles.chips}>
          {categories.map((c) => {
            const on = c === category;
            return (
              <Pressable
                key={c}
                onPress={() => setCategory(c)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.chip, { borderRadius: t.radius, backgroundColor: on ? t.colors.accent : t.colors.field, borderColor: t.colors.border }]}>
                <Txt v="small" color={on ? t.colors.onAccent : t.colors.text}>
                  {categoryLabel(c)}
                </Txt>
              </Pressable>
            );
          })}
        </View>
        <Field value={subject} onChangeText={setSubject} placeholder="Sujet, en quelques mots" maxLength={200} />
        <Field
          value={description}
          onChangeText={setDescription}
          placeholder="Décrivez ce qui se passe : quand, quel montant, quel numéro de colis ou de commande…"
          multiline
          maxLength={5000}
          style={{ minHeight: 150, textAlignVertical: 'top' }}
        />
        {error ? <Txt color={t.colors.danger}>{error}</Txt> : null}
        <Btn title="Envoyer ma réclamation" onPress={submit} busy={sending} disabled={!valid} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  field: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderWidth: StyleSheet.hairlineWidth },
});
