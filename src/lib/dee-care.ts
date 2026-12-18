// Branchement du support Dee Digital Care (appel vocal, réclamations) dans KiloFly.
// Le composant lui-même est dans src/dee-care (copie du projet dee-care).
import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';

import { configureDeeCare, type SupportNav } from '@/dee-care';
import { supabase } from '@/lib/supabase';
import { colors, fonts, radius } from '@/theme';

configureDeeCare({
  appId: 'kilofly',
  // Adresse publique de l'API Dee Care. Vide : le support reste le courriel.
  apiUrl: process.env.EXPO_PUBLIC_DEE_CARE_URL ?? '',
  getToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
  appVersion: Constants.expoConfig?.version,
  theme: {
    colors: {
      bg: colors.bg,
      card: colors.card,
      field: colors.field,
      border: colors.borderStrong,
      text: colors.text,
      textMuted: colors.textMuted,
      textFaint: colors.textFaint,
      accent: colors.gold,
      onAccent: colors.onGold,
      danger: colors.danger,
      success: colors.success,
    },
    fonts: { regular: fonts.regular, medium: fonts.medium, semibold: fonts.semibold, bold: fonts.bold, title: fonts.serif },
    radius: radius.md,
  },
});

const to = (path: string) => path as Href;

/** Navigation du support, avec les routes de KiloFly. */
export const supportNav: SupportNav & { openHome: () => void } = {
  openHome: () => router.push(to('/support')),
  back: () => (router.canGoBack() ? router.back() : router.replace('/(tabs)')),
  openCall: () => router.push(to('/support/call')),
  openNewTicket: () => router.push(to('/support/new')),
  openTickets: () => router.push(to('/support/tickets')),
  openTicket: (id) => router.push(to(`/support/ticket/${id}`)),
  signIn: () => router.push('/auth'),
};
