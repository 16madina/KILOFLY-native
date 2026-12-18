import { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { DeeCareError, deeCareApi, type SupportConfig } from './api';
import { Btn, ErrorNote, Loading, Panel, Row, Screen, Txt, type SupportNav } from './ui';
import { isVoiceSupported } from './voice';

/** Écran « Contacter le support » : appeler, écrire, consulter ses réclamations. */
export function SupportHome({ nav, fallbackEmail }: { nav: SupportNav; fallbackEmail?: string }) {
  const [config, setConfig] = useState<SupportConfig | null>(null);
  const [error, setError] = useState<DeeCareError | null>(null);

  const load = useCallback(() => {
    setError(null);
    setConfig(null);
    deeCareApi
      .config()
      .then(setConfig)
      .catch((e) => setError(e instanceof DeeCareError ? e : new DeeCareError('internal_error', 'Une erreur est survenue.')));
  }, []);
  useEffect(load, [load]);

  const email = config?.email ?? fallbackEmail;
  const mail = email ? () => Linking.openURL(`mailto:${email}`) : undefined;

  if (error) {
    const signedOut = error.code === 'unauthorized';
    return (
      <Screen title="Support" onBack={nav.back}>
        <ErrorNote message={error.message} onRetry={signedOut ? undefined : load} />
        {signedOut && nav.signIn ? <Btn title="Se connecter" onPress={nav.signIn} /> : null}
        {mail ? <Btn title="Écrire par courriel" kind="outline" icon="mail-outline" onPress={mail} /> : null}
      </Screen>
    );
  }
  if (!config) {
    return (
      <Screen title="Support" onBack={nav.back}>
        <Loading />
      </Screen>
    );
  }

  const canCall = config.voice.available && isVoiceSupported();
  const delay = `${config.ticketResponseDelay.minHours} à ${config.ticketResponseDelay.maxHours} heures`;

  return (
    <Screen title="Support" onBack={nav.back}>
      <View style={{ gap: 6 }}>
        <Txt v="title">Comment pouvons-nous vous aider ?</Txt>
        <Txt>Notre assistante répond à toute heure. Une réclamation écrite reçoit une réponse sous {delay}.</Txt>
      </View>

      <Panel style={{ paddingVertical: 6 }}>
        <Row
          icon="call-outline"
          title="Appeler le service à la clientèle"
          sub={canCall ? "Appel gratuit, dans l'application" : 'Indisponible pour le moment'}
          onPress={nav.openCall}
          disabled={!canCall}
        />
        <Row icon="create-outline" title="Écrire au support" sub="Décrivez votre problème par écrit" onPress={nav.openNewTicket} />
        <Row icon="file-tray-full-outline" title="Mes réclamations" sub="Suivre vos demandes et y répondre" onPress={nav.openTickets} />
        {mail ? <Row icon="mail-outline" title="Par courriel" sub={email ?? undefined} onPress={mail} /> : null}
      </Panel>
    </Screen>
  );
}
