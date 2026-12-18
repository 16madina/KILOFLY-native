// Appel vocal — version iPhone et Android (LiveKit pour React Native).
//
// Les bibliothèques natives sont chargées seulement au moment de l'appel : dans
// Expo Go, où elles n'existent pas, l'application continue de fonctionner et
// propose simplement d'écrire au support.
import { PermissionsAndroid, Platform } from 'react-native';

import { DTMF_CODES, type VoiceCall, type VoiceEvents } from './voice-shared';

export { DTMF_CODES } from './voice-shared';
export type { VoiceCall, VoiceEvents, VoiceState } from './voice-shared';

type Native = { lk: typeof import('@livekit/react-native'); client: typeof import('livekit-client') };
let native: Native | null | undefined;

function load(): Native | null {
  if (native !== undefined) return native;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const lk = require('@livekit/react-native') as Native['lk'];
    lk.registerGlobals();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const client = require('livekit-client') as Native['client'];
    native = { lk, client };
  } catch {
    native = null;
  }
  return native;
}

export function isVoiceSupported(): boolean {
  return load() !== null;
}

export const hasSpeakerToggle = true;

async function askMicrophone(): Promise<boolean> {
  if (Platform.OS !== 'android') return true; // iOS demande au premier usage du micro
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title: 'Micro',
    message: 'Le micro est nécessaire pour parler avec le service à la clientèle.',
    buttonPositive: 'Autoriser',
    buttonNegative: 'Refuser',
  });
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export async function startVoiceCall(conn: { url: string; token: string }, events: VoiceEvents): Promise<VoiceCall> {
  const mods = load();
  if (!mods) throw new Error('voice_unsupported');
  if (!(await askMicrophone())) throw new Error('microphone_denied');

  const { AudioSession, AndroidAudioTypePresets } = mods.lk;
  const { Room, RoomEvent } = mods.client;

  const route = async (speaker: boolean) => {
    if (Platform.OS === 'ios') {
      await AudioSession.setAppleAudioConfiguration({
        audioCategory: 'playAndRecord',
        audioCategoryOptions: speaker ? ['allowBluetooth', 'defaultToSpeaker'] : ['allowBluetooth'],
        audioMode: speaker ? 'videoChat' : 'voiceChat',
      });
    } else {
      await AudioSession.selectAudioOutput(speaker ? 'speaker' : 'earpiece');
    }
  };

  await AudioSession.configureAudio({
    android: { audioTypeOptions: AndroidAudioTypePresets.communication },
    ios: { defaultOutput: 'earpiece' },
  });
  await AudioSession.startAudioSession();

  const room = new Room();
  let ended = false;
  const finish = (state: 'ended' | 'failed') => {
    if (ended) return;
    ended = true;
    void AudioSession.stopAudioSession();
    events.onState(state);
  };

  room.on(RoomEvent.ParticipantConnected, () => events.onState('active'));
  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    events.onAssistantSpeaking(speakers.some((p) => p.identity !== room.localParticipant.identity));
  });
  room.on(RoomEvent.Disconnected, () => finish('ended'));

  events.onState('connecting');
  try {
    await room.connect(conn.url, conn.token);
    await room.localParticipant.setMicrophoneEnabled(true);
  } catch (err) {
    finish('failed');
    throw err;
  }
  events.onState(room.remoteParticipants.size > 0 ? 'active' : 'waiting');

  return {
    setMuted: async (muted) => void (await room.localParticipant.setMicrophoneEnabled(!muted)),
    setSpeaker: (on) => route(on).catch(() => {}),
    sendDigit: (digit) => room.localParticipant.publishDtmf(DTMF_CODES[digit] ?? 0, digit),
    hangUp: async () => {
      await room.disconnect();
      finish('ended');
    },
  };
}
