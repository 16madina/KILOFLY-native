import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { DeeCareError, deeCareApi } from './api';
import { Btn, Screen, Txt, useTheme, type IconName, type SupportNav } from './ui';
import { hasSpeakerToggle, startVoiceCall, type VoiceCall, type VoiceState } from './voice';

type Phase = 'consent' | 'starting' | VoiceState | 'refused';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

const STATUS: Record<string, string> = {
  starting: 'Connexion…',
  connecting: 'Connexion…',
  waiting: 'Appel en cours…',
  active: 'En ligne',
  ended: 'Appel terminé',
  failed: "L'appel n'a pas pu aboutir",
};

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

/** Écran d'appel : accord, connexion, clavier, micro, haut-parleur, raccrocher. */
export function CallScreen({ nav }: { nav: SupportNav }) {
  const t = useTheme();
  const [phase, setPhase] = useState<Phase>('consent');
  const [assistant, setAssistant] = useState('Service à la clientèle');
  const [error, setError] = useState<{ message: string; offerTicket: boolean } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [keypad, setKeypad] = useState(true);
  const [typed, setTyped] = useState('');
  const [speaking, setSpeaking] = useState(false);

  const call = useRef<VoiceCall | null>(null);
  const callId = useRef<string | null>(null);
  const alive = useRef(true);

  const start = useCallback(async () => {
    setPhase('starting');
    setError(null);
    try {
      const started = await deeCareApi.startCall();
      callId.current = started.callId;
      setAssistant(started.assistantName);
      const voice = await startVoiceCall(started.livekit, {
        onState: (s) => alive.current && setPhase(s),
        onAssistantSpeaking: (s) => alive.current && setSpeaking(s),
      });
      if (!alive.current) return void voice.hangUp();
      call.current = voice;
    } catch (e) {
      if (!alive.current) return;
      const denied = e instanceof Error && e.message === 'microphone_denied';
      setError({
        message:
          e instanceof DeeCareError
            ? e.message
            : denied
              ? "Autorisez le micro dans les réglages de votre téléphone pour appeler. Vous pouvez aussi nous écrire."
              : "L'appel n'a pas pu aboutir. Vous pouvez nous écrire.",
        offerTicket: true,
      });
      setPhase('refused');
      if (callId.current) void deeCareApi.endCall(callId.current).catch(() => {});
    }
  }, []);

  const hangUp = useCallback(async () => {
    const active = call.current;
    call.current = null;
    if (active) await active.hangUp().catch(() => {});
    if (callId.current) void deeCareApi.endCall(callId.current).catch(() => {});
    if (alive.current) setPhase('ended');
  }, []);

  // Quitter l'écran raccroche toujours.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const active = call.current;
      call.current = null;
      if (active) void active.hangUp().catch(() => {});
      if (callId.current) void deeCareApi.endCall(callId.current).catch(() => {});
    };
  }, []);

  // Durée de l'appel, dès que l'assistante a décroché.
  useEffect(() => {
    if (phase !== 'active') return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const press = (digit: string) => {
    setTyped((v) => (v + digit).slice(-12));
    void call.current?.sendDigit(digit).catch(() => {});
  };

  if (phase === 'consent') {
    return (
      <Screen title="Appeler le support" onBack={nav.back}>
        <View style={{ alignItems: 'center', gap: 14, paddingTop: 12 }}>
          <View style={[styles.badge, { backgroundColor: t.colors.field }]}>
            <Ionicons name="call" size={34} color={t.colors.accent} />
          </View>
          <Txt v="title" center>
            Avant de commencer
          </Txt>
        </View>
        <Txt>
          Vous allez parler avec une assistante virtuelle. Elle vous demandera pour quelle application vous appelez, puis la raison de votre appel : vous
          pourrez répondre avec les touches ou à la voix.
        </Txt>
        <Txt>
          La conversation est transcrite par écrit pour traiter votre demande et conservée pendant une durée limitée. L&apos;enregistrement sonore n&apos;est
          pas conservé.
        </Txt>
        <Btn title="J'accepte et j'appelle" icon="call" onPress={start} />
        <Btn title="Écrire plutôt au support" kind="outline" onPress={nav.openNewTicket} />
      </Screen>
    );
  }

  if (phase === 'refused') {
    return (
      <Screen title="Appeler le support" onBack={nav.back}>
        <View style={{ alignItems: 'center', gap: 14, paddingTop: 24 }}>
          <Ionicons name="call-outline" size={40} color={t.colors.textFaint} />
          <Txt center>{error?.message}</Txt>
        </View>
        {error?.offerTicket ? <Btn title="Écrire au support" icon="create-outline" onPress={nav.openNewTicket} /> : null}
        <Btn title="Fermer" kind="outline" onPress={nav.back} />
      </Screen>
    );
  }

  const over = phase === 'ended' || phase === 'failed';
  const live = phase === 'active' || phase === 'waiting';

  return (
    <Screen scroll={false}>
      <View style={{ alignItems: 'center', gap: 6, paddingTop: 8 }}>
        <Txt v="small">Dee Digital Care</Txt>
        <Txt v="title" center>
          {assistant}
        </Txt>
        <Txt color={phase === 'active' ? t.colors.success : t.colors.textMuted}>
          {STATUS[phase] ?? ''}
          {phase === 'active' || over ? `  ·  ${clock(seconds)}` : ''}
        </Txt>
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        {keypad && live ? (
          <>
            <Txt v="heading" style={{ letterSpacing: 4, minHeight: 24 }}>
              {typed}
            </Txt>
            <View style={styles.pad}>
              {KEYS.map((k) => (
                <Pressable
                  key={k}
                  onPress={() => press(k)}
                  accessibilityRole="button"
                  accessibilityLabel={`Touche ${k}`}
                  style={({ pressed }) => [styles.key, { backgroundColor: pressed ? t.colors.accent : t.colors.card, borderColor: t.colors.border }]}>
                  {({ pressed }) => (
                    <Txt v="title" color={pressed ? t.colors.onAccent : t.colors.text}>
                      {k}
                    </Txt>
                  )}
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <Waves active={speaking && phase === 'active'} idle={!over} />
        )}
      </View>

      {over ? (
        <View style={{ gap: 12 }}>
          <Btn title="Voir mes réclamations" icon="file-tray-full-outline" onPress={nav.openTickets} />
          <Btn title="Fermer" kind="outline" onPress={nav.back} />
        </View>
      ) : (
        <View style={styles.controls}>
          <Round
            icon={muted ? 'mic-off' : 'mic'}
            label={muted ? 'Micro coupé' : 'Micro'}
            on={muted}
            onPress={() => {
              const next = !muted;
              setMuted(next);
              void call.current?.setMuted(next);
            }}
          />
          <Round icon="keypad" label="Clavier" on={keypad} onPress={() => setKeypad((v) => !v)} />
          {hasSpeakerToggle ? (
            <Round
              icon={speaker ? 'volume-high' : 'volume-medium'}
              label="Haut-parleur"
              on={speaker}
              onPress={() => {
                const next = !speaker;
                setSpeaker(next);
                void call.current?.setSpeaker(next);
              }}
            />
          ) : null}
          <Pressable onPress={hangUp} accessibilityRole="button" accessibilityLabel="Raccrocher" style={styles.roundWrap}>
            <View style={[styles.round, { backgroundColor: t.colors.danger }]}>
              <Ionicons name="call" size={26} color="#fff" style={{ transform: [{ rotate: '135deg' }] }} />
            </View>
            <Txt v="small">Raccrocher</Txt>
          </Pressable>
        </View>
      )}
    </Screen>
  );
}

function Round({ icon, label, on, onPress }: { icon: IconName; label: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} style={styles.roundWrap}>
      <View style={[styles.round, { backgroundColor: on ? t.colors.accent : t.colors.card, borderColor: t.colors.border, borderWidth: on ? 0 : 1 }]}>
        <Ionicons name={icon} size={24} color={on ? t.colors.onAccent : t.colors.text} />
      </View>
      <Txt v="small">{label}</Txt>
    </Pressable>
  );
}

/** Animation vocale : cinq barres qui ondulent quand l'assistante parle. */
function Waves({ active, idle }: { active: boolean; idle: boolean }) {
  const t = useTheme();
  const bars = useRef([0, 1, 2, 3, 4].map(() => new Animated.Value(0.25))).current;

  useEffect(() => {
    if (!active) {
      bars.forEach((b) => Animated.timing(b, { toValue: idle ? 0.25 : 0.1, duration: 250, useNativeDriver: true }).start());
      return;
    }
    const loops = bars.map((b, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(b, { toValue: 1, duration: 320 + i * 70, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(b, { toValue: 0.3, duration: 320 + i * 70, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [active, idle, bars]);

  return (
    <View style={styles.waves}>
      {bars.map((b, i) => (
        <Animated.View key={i} style={[styles.bar, { backgroundColor: t.colors.accent, transform: [{ scaleY: b }] }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  pad: { width: 276, flexDirection: 'row', flexWrap: 'wrap', gap: 18, justifyContent: 'center' },
  key: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  controls: { flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'flex-start', paddingBottom: 8 },
  roundWrap: { alignItems: 'center', gap: 6, minWidth: 72 },
  round: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  waves: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 120 },
  bar: { width: 10, height: 110, borderRadius: 5 },
});
