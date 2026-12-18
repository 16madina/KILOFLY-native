import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { deeCare } from './config';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Navigation fournie par l'application hôte (expo-router, React Navigation, ...). */
export type SupportNav = {
  back: () => void;
  openCall: () => void;
  openNewTicket: () => void;
  openTickets: () => void;
  openTicket: (id: string) => void;
  /** Ouvre l'écran de connexion de l'application. */
  signIn?: () => void;
};

export const useTheme = () => deeCare().theme;

export function Txt({
  children,
  v = 'body',
  color,
  style,
  center,
}: {
  children: ReactNode;
  v?: 'title' | 'heading' | 'body' | 'strong' | 'small';
  color?: string;
  style?: StyleProp<TextStyle>;
  center?: boolean;
}) {
  const t = useTheme();
  const base: Record<string, TextStyle> = {
    title: { fontFamily: t.fonts.title, fontSize: 26, lineHeight: 32, color: t.colors.text },
    heading: { fontFamily: t.fonts.semibold, fontSize: 17, lineHeight: 23, color: t.colors.text },
    body: { fontFamily: t.fonts.regular, fontSize: 15, lineHeight: 22, color: t.colors.textMuted },
    strong: { fontFamily: t.fonts.semibold, fontSize: 15, lineHeight: 21, color: t.colors.text },
    small: { fontFamily: t.fonts.regular, fontSize: 13, lineHeight: 18, color: t.colors.textFaint },
  };
  return <Text style={[base[v], color ? { color } : null, center ? { textAlign: 'center' } : null, style]}>{children}</Text>;
}

export function Screen({ title, onBack, children, scroll = true }: { title?: string; onBack?: () => void; children: ReactNode; scroll?: boolean }) {
  const t = useTheme();
  const body = scroll ? (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, { flex: 1 }]}>{children}</View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.colors.bg }} edges={['top', 'bottom']}>
      {title || onBack ? (
        <View style={styles.header}>
          {onBack ? (
            <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Retour" style={styles.back}>
              <Ionicons name="chevron-back" size={24} color={t.colors.text} />
            </Pressable>
          ) : null}
          {title ? <Txt v="heading">{title}</Txt> : null}
        </View>
      ) : null}
      {body}
    </SafeAreaView>
  );
}

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ backgroundColor: t.colors.card, borderRadius: t.radius, borderWidth: StyleSheet.hairlineWidth, borderColor: t.colors.border, padding: 16 }, style]}>
      {children}
    </View>
  );
}

export function Btn({
  title,
  onPress,
  kind = 'primary',
  icon,
  busy,
  disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'outline' | 'danger';
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
}) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.colors.accent : kind === 'danger' ? t.colors.danger : 'transparent';
  const fg = kind === 'primary' ? t.colors.onAccent : kind === 'danger' ? '#fff' : t.colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, borderRadius: t.radius, borderColor: kind === 'outline' ? t.colors.border : bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
      ]}>
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={19} color={fg} /> : null}
      <Text style={{ fontFamily: t.fonts.semibold, fontSize: 15, color: fg }}>{title}</Text>
    </Pressable>
  );
}

/** Ligne cliquable : icône, titre, sous-titre. */
export function Row({ icon, title, sub, onPress, disabled }: { icon: IconName; title: string; sub?: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [styles.row, { opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }]}>
      <View style={[styles.rowIcon, { backgroundColor: t.colors.field, borderRadius: t.radius }]}>
        <Ionicons name={icon} size={22} color={t.colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="strong">{title}</Txt>
        {sub ? <Txt v="small">{sub}</Txt> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={t.colors.textFaint} />
    </Pressable>
  );
}

export function Loading() {
  const t = useTheme();
  return (
    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
      <ActivityIndicator color={t.colors.accent} />
    </View>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useTheme();
  return (
    <Panel style={{ gap: 12, alignItems: 'center' }}>
      <Ionicons name="alert-circle-outline" size={26} color={t.colors.danger} />
      <Txt center>{message}</Txt>
      {onRetry ? <Btn title="Réessayer" kind="outline" onPress={onRetry} /> : null}
    </Panel>
  );
}

export const STATUS_LABEL: Record<string, string> = {
  open: 'En cours',
  pending: 'En attente de votre réponse',
  resolved: 'Résolue',
  closed: 'Fermée',
};

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10, minHeight: 48 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 20, gap: 16 },
  btn: { minHeight: 50, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  rowIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
