// Appel vocal — version navigateur (et référence de types pour TypeScript).
// Sur iPhone et Android, Metro charge voice.native.ts à la place.

import { DTMF_CODES, type VoiceEvents, type VoiceCall } from './voice-shared';

export { DTMF_CODES } from './voice-shared';
export type { VoiceCall, VoiceEvents, VoiceState } from './voice-shared';

/** Les appels vocaux sont-ils possibles dans cette version de l'application ? */
export function isVoiceSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
}

export const hasSpeakerToggle = false;

export async function startVoiceCall(conn: { url: string; token: string }, events: VoiceEvents): Promise<VoiceCall> {
  const { Room, RoomEvent, Track } = await import('livekit-client');
  const room = new Room();
  let ended = false;
  const audioElements: HTMLMediaElement[] = [];

  room.on(RoomEvent.TrackSubscribed, (track) => {
    if (track.kind === Track.Kind.Audio) {
      const el = track.attach();
      audioElements.push(el);
      document.body.appendChild(el);
    }
  });
  room.on(RoomEvent.ParticipantConnected, () => events.onState('active'));
  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    events.onAssistantSpeaking(speakers.some((p) => p.identity !== room.localParticipant.identity));
  });
  room.on(RoomEvent.Disconnected, () => {
    audioElements.forEach((el) => el.remove());
    if (!ended) {
      ended = true;
      events.onState('ended');
    }
  });

  events.onState('connecting');
  await room.connect(conn.url, conn.token);
  await room.localParticipant.setMicrophoneEnabled(true);
  events.onState(room.remoteParticipants.size > 0 ? 'active' : 'waiting');

  return {
    setMuted: async (muted) => void (await room.localParticipant.setMicrophoneEnabled(!muted)),
    setSpeaker: async () => {},
    sendDigit: (digit) => room.localParticipant.publishDtmf(DTMF_CODES[digit] ?? 0, digit),
    hangUp: async () => {
      ended = true;
      await room.disconnect();
      events.onState('ended');
    },
  };
}
