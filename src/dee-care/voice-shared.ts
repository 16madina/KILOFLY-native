// Types et codes communs aux deux versions de l'appel vocal (navigateur et iPhone/Android).
// Ils vivent dans un fichier à part : sur iPhone et Android, './voice' désigne
// voice.native.ts lui-même, donc ce fichier ne peut pas les importer depuis './voice'.

export type VoiceState = 'connecting' | 'waiting' | 'active' | 'ended' | 'failed';

export type VoiceEvents = {
  onState: (state: VoiceState) => void;
  /** L'assistante parle (pour l'animation). */
  onAssistantSpeaking: (speaking: boolean) => void;
};

export type VoiceCall = {
  setMuted: (muted: boolean) => Promise<void>;
  /** Haut-parleur ou écouteur. Sans effet dans un navigateur. */
  setSpeaker: (on: boolean) => Promise<void>;
  /** Touche du clavier : 0-9, * ou #. */
  sendDigit: (digit: string) => Promise<void>;
  hangUp: () => Promise<void>;
};

export const DTMF_CODES: Record<string, number> = {
  '0': 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '*': 10, '#': 11,
};
