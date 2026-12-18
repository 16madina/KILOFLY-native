// Dee Digital Care : composant de support pour les applications Expo du groupe.
//
// Chaque application appelle configureDeeCare() une fois au démarrage, avec son
// identifiant, l'adresse de l'API Dee Care, de quoi obtenir le jeton de
// l'utilisateur connecté, et ses couleurs. Aucune clé secrète ici.

export type DeeCareTheme = {
  colors: {
    bg: string;
    card: string;
    field: string;
    border: string;
    text: string;
    textMuted: string;
    textFaint: string;
    accent: string;
    onAccent: string;
    danger: string;
    success: string;
  };
  fonts: { regular: string; medium: string; semibold: string; bold: string; title: string };
  radius: number;
};

export type DeeCareConfig = {
  /** Identifiant de l'application dans Dee Care, ex. « kilofly ». */
  appId: string;
  /** Adresse de l'API, ex. https://xxx.supabase.co/functions/v1/api */
  apiUrl: string;
  /** Jeton de session de l'utilisateur dans l'application, ou null s'il n'est pas connecté. */
  getToken: () => Promise<string | null>;
  theme: DeeCareTheme;
  /** Version de l'application, transmise avec les appels pour le diagnostic. */
  appVersion?: string;
};

let current: DeeCareConfig | null = null;

export function configureDeeCare(config: DeeCareConfig) {
  current = { ...config, apiUrl: config.apiUrl.replace(/\/+$/, '') };
}

/** Le support Dee Care est-il branché dans cette version de l'application ? */
export function isDeeCareConfigured(): boolean {
  return Boolean(current?.apiUrl);
}

export function deeCare(): DeeCareConfig {
  if (!current) throw new Error('Dee Care : configureDeeCare() doit être appelé au démarrage.');
  return current;
}
