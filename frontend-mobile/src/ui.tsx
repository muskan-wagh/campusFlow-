import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { formatLastSynced, humanizeStatus } from "./offline/offline-utils";

export const colors = {
  background: "#f4f7fb",
  surface: "#ffffff",
  surfaceMuted: "#eef3f9",
  text: "#0f172a",
  textMuted: "#5b6b82",
  border: "#dbe4ef",
  primary: "#2458e6",
  primaryDark: "#173ea8",
  primarySoft: "#e7edff",
  accent: "#0f766e",
  accentSoft: "#e6f5f3",
  success: "#166534",
  successSoft: "#e9f8ee",
  warning: "#9a5b00",
  warningSoft: "#fff4dd",
  danger: "#b42318",
  dangerSoft: "#fdecea",
  purple: "#6d28d9",
  purpleSoft: "#f1eafe",
};

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  busy?: boolean;
  compact?: boolean;
}) {
  const variant = props.variant ?? "primary";
  const disabled = props.disabled || props.busy;
  const textStyle =
    variant === "primary" || variant === "danger"
      ? styles.buttonTextLight
      : variant === "ghost"
        ? styles.buttonTextGhost
        : styles.buttonTextDark;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.button,
        props.compact && styles.buttonCompact,
        variant === "primary" && styles.buttonPrimary,
        variant === "secondary" && styles.buttonSecondary,
        variant === "danger" && styles.buttonDanger,
        variant === "ghost" && styles.buttonGhost,
        pressed && !disabled && styles.buttonPressed,
        disabled && styles.buttonDisabled,
      ]}
    >
      {props.busy ? (
        <ActivityIndicator color={variant === "primary" || variant === "danger" ? "#fff" : colors.primary} />
      ) : (
        <Text style={[textStyle, props.compact && styles.buttonTextCompact]}>{props.label}</Text>
      )}
    </Pressable>
  );
}

export function Card(props: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, props.style]}>{props.children}</View>;
}

export function SectionTitle(props: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={styles.sectionTitleRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{props.title}</Text>
        {props.subtitle ? <Text style={styles.sectionSubtitle}>{props.subtitle}</Text> : null}
      </View>
      {props.right}
    </View>
  );
}

export function Field(props: TextInputProps & { label: string; error?: string; hint?: string }) {
  const { label, error, hint, style, ...inputProps } = props;
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...inputProps}
        style={[styles.input, inputProps.multiline && styles.inputMultiline, style]}
        placeholderTextColor="#94a3b8"
      />
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function Message(props: { tone?: "info" | "success" | "warning" | "error"; children: ReactNode }) {
  const tone = props.tone ?? "info";
  return (
    <View
      style={[
        styles.message,
        tone === "info" && styles.messageInfo,
        tone === "success" && styles.messageSuccess,
        tone === "warning" && styles.messageWarning,
        tone === "error" && styles.messageError,
      ]}
    >
      <Text
        style={[
          styles.messageText,
          tone === "info" && { color: colors.primaryDark },
          tone === "success" && { color: colors.success },
          tone === "warning" && { color: colors.warning },
          tone === "error" && { color: colors.danger },
        ]}
      >
        {props.children}
      </Text>
    </View>
  );
}

export function EmptyState(props: { title: string; message: string; action?: ReactNode }) {
  return (
    <Card style={styles.emptyState}>
      <Text style={styles.emptyTitle}>{props.title}</Text>
      <Text style={styles.emptyMessage}>{props.message}</Text>
      {props.action}
    </Card>
  );
}

export function Chip(props: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(props.active) }}
      onPress={props.onPress}
      style={[styles.chip, props.active && styles.chipActive]}
    >
      <Text style={[styles.chipText, props.active && styles.chipTextActive]}>{props.label}</Text>
    </Pressable>
  );
}

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger" | "purple";

export function Badge(props: { label: string; tone?: BadgeTone }) {
  const tone = props.tone ?? "neutral";
  return (
    <View
      style={[
        styles.badge,
        tone === "neutral" && styles.badgeNeutral,
        tone === "info" && styles.badgeInfo,
        tone === "success" && styles.badgeSuccess,
        tone === "warning" && styles.badgeWarning,
        tone === "danger" && styles.badgeDanger,
        tone === "purple" && styles.badgePurple,
      ]}
    >
      <Text
        style={[
          styles.badgeText,
          tone === "neutral" && { color: colors.textMuted },
          tone === "info" && { color: colors.primaryDark },
          tone === "success" && { color: colors.success },
          tone === "warning" && { color: colors.warning },
          tone === "danger" && { color: colors.danger },
          tone === "purple" && { color: colors.purple },
        ]}
      >
        {props.label}
      </Text>
    </View>
  );
}

export function statusTone(status: string): BadgeTone {
  switch (status) {
    case "APPLIED":
      return "info";
    case "UNDER_REVIEW":
      return "info";
    case "SHORTLISTED":
      return "purple";
    case "INTERVIEW_SCHEDULED":
      return "warning";
    case "SELECTED":
    case "OFFERED":
    case "ACCEPTED":
    case "COMPLETED":
      return "success";
    case "REJECTED":
    case "DECLINED":
    case "CANCELLED":
    case "NO_SHOW":
    case "FAILED":
      return "danger";
    case "PENDING_SYNC":
    case "PENDING":
    case "IN_SYNC":
      return "warning";
    default:
      return "neutral";
  }
}

export function StatusBadge(props: { status: string }) {
  return <Badge label={humanizeStatus(props.status)} tone={statusTone(props.status)} />;
}

export function SearchBar(props: { value: string; onChangeText: (value: string) => void; placeholder: string }) {
  return (
    <TextInput
      value={props.value}
      onChangeText={props.onChangeText}
      placeholder={props.placeholder}
      placeholderTextColor="#94a3b8"
      autoCapitalize="none"
      autoCorrect={false}
      style={styles.search}
    />
  );
}

export function CacheBanner(props: {
  offline: boolean;
  cachedAt: string | null;
  error?: string | null;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  return (
    <View style={[styles.cacheBanner, props.offline ? styles.cacheBannerOffline : styles.cacheBannerStale]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.cacheTitle}>
          {props.offline ? "Offline — showing cached data" : "Showing last synced data"}
        </Text>
        <Text style={styles.cacheSubtitle}>{formatLastSynced(props.cachedAt)}</Text>
        {props.error ? <Text style={styles.cacheError}>{props.error}</Text> : null}
      </View>
      {props.onRetry ? (
        <Button label="Retry" variant="secondary" compact busy={props.retrying} onPress={props.onRetry} />
      ) : null}
    </View>
  );
}

export function KeyValue(props: { label: string; value: string }) {
  return (
    <View style={styles.keyValue}>
      <Text style={styles.keyValueLabel}>{props.label}</Text>
      <Text style={styles.keyValueValue}>{props.value}</Text>
    </View>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

export function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatMoneyMinor(amountMinor: number, currency = "INR"): string {
  const amount = amountMinor / 100;
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export const commonStyles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 40, gap: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  spread: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { fontSize: 20, fontWeight: "700", color: colors.text },
  subtitle: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  body: { fontSize: 14, color: colors.text, lineHeight: 20 },
  muted: { fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  bold: { fontWeight: "700" },
});

const styles = StyleSheet.create({
  button: {
    minHeight: 46,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 11,
    flexGrow: 0,
  },
  buttonCompact: { minHeight: 36, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: "#c7d4f8" },
  buttonDanger: { backgroundColor: colors.danger },
  buttonGhost: { backgroundColor: "transparent" },
  buttonPressed: { opacity: 0.82 },
  buttonDisabled: { opacity: 0.48 },
  buttonTextLight: { color: "#fff", fontWeight: "700", fontSize: 15 },
  buttonTextDark: { color: colors.primaryDark, fontWeight: "700", fontSize: 15 },
  buttonTextGhost: { color: colors.textMuted, fontWeight: "600", fontSize: 15 },
  buttonTextCompact: { fontSize: 13 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
    shadowColor: "#0f172a",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  sectionTitleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
  sectionSubtitle: { fontSize: 13, color: colors.textMuted, marginTop: 2, lineHeight: 18 },
  field: { gap: 5 },
  fieldLabel: { fontSize: 13, fontWeight: "700", color: colors.text },
  input: {
    borderWidth: 1,
    borderColor: "#c9d5e5",
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.text,
    backgroundColor: "#fff",
  },
  inputMultiline: { minHeight: 80, textAlignVertical: "top" },
  fieldHint: { fontSize: 12, color: colors.textMuted, lineHeight: 16 },
  fieldError: { fontSize: 12, color: colors.danger },
  message: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  messageInfo: { backgroundColor: colors.primarySoft },
  messageSuccess: { backgroundColor: colors.successSoft },
  messageWarning: { backgroundColor: colors.warningSoft },
  messageError: { backgroundColor: colors.dangerSoft },
  messageText: { fontSize: 13, lineHeight: 18 },
  emptyState: { alignItems: "center", paddingVertical: 28, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  emptyMessage: { fontSize: 13, color: colors.textMuted, textAlign: "center", lineHeight: 19, maxWidth: 320 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textMuted },
  chipTextActive: { color: "#fff" },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, alignSelf: "flex-start" },
  badgeNeutral: { backgroundColor: colors.surfaceMuted },
  badgeInfo: { backgroundColor: colors.primarySoft },
  badgeSuccess: { backgroundColor: colors.successSoft },
  badgeWarning: { backgroundColor: colors.warningSoft },
  badgeDanger: { backgroundColor: colors.dangerSoft },
  badgePurple: { backgroundColor: colors.purpleSoft },
  badgeText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.2 },
  search: {
    borderWidth: 1,
    borderColor: "#c9d5e5",
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.text,
    backgroundColor: "#fff",
  },
  cacheBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
  },
  cacheBannerOffline: { backgroundColor: colors.warningSoft, borderColor: "#f0d39c" },
  cacheBannerStale: { backgroundColor: colors.primarySoft, borderColor: "#c7d4f8" },
  cacheTitle: { fontSize: 13, fontWeight: "700", color: colors.text },
  cacheSubtitle: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  cacheError: { fontSize: 12, color: colors.danger, marginTop: 3 },
  keyValue: { gap: 1 },
  keyValueLabel: { fontSize: 11, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.5 },
  keyValueValue: { fontSize: 14, color: colors.text, lineHeight: 20 },
  divider: { height: 1, backgroundColor: colors.border },
});
