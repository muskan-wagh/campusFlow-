import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  ApiError,
  createPaymentOrder,
  getMyPayments,
  type PaymentOrderResponse,
  type PaymentView,
} from "../api";
import { ProfileScreen } from "../ProfileScreen";
import {
  Button,
  Card,
  Message,
  StatusBadge,
  colors,
  commonStyles,
  formatDate,
  formatMoneyMinor,
} from "../ui";

const WORKSHOP_FEE_AMOUNT_MINOR = 49900;

export function StudentProfileTab(props: {
  userId: string;
  online: boolean;
  onSignedOut: () => void;
}) {
  return (
    <View style={{ gap: 14 }}>
      <ProfileScreen onSignedOut={props.onSignedOut} userId={props.userId} />
      <WorkshopPaymentCard online={props.online} onSessionExpired={props.onSignedOut} />
    </View>
  );
}

function WorkshopPaymentCard(props: { online: boolean; onSessionExpired: () => void }) {
  const [order, setOrder] = useState<PaymentOrderResponse | null>(null);
  const [payments, setPayments] = useState<PaymentView[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    if (!props.online) return;
    try {
      const result = await getMyPayments();
      setPayments(result.items.slice(0, 5));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) props.onSessionExpired();
    }
  }, [props.onSessionExpired, props.online]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  async function onCreateOrder() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const created = await createPaymentOrder("WORKSHOP_FEE");
      setOrder(created);
      setMessage("Razorpay order created on the server. No payment has been taken in this app.");
      await loadPayments();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        props.onSessionExpired();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not create the workshop fee order.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Workshop fee & payments</Text>
          <Text style={commonStyles.muted}>Optional placement workshop fee · {formatMoneyMinor(WORKSHOP_FEE_AMOUNT_MINOR)}</Text>
        </View>
        <StatusBadge status="PAYMENT" />
      </View>

      <Message tone="info">
        In-app Razorpay checkout needs a native development build with Razorpay keys and the checkout SDK. Expo Go cannot collect card
        details, so this app never fakes a successful payment. Create the order here, then complete checkout on the web portal; the backend
        verifies Razorpay through its signed webhook.
      </Message>

      {!props.online ? <Message tone="warning">Connect to create a payment order or view payment history.</Message> : null}
      {error ? <Message tone="error">{error}</Message> : null}
      {message ? <Message tone="success">{message}</Message> : null}

      {order ? (
        <View style={styles.orderBox}>
          <Text style={styles.orderTitle}>Server order created</Text>
          <Row label="Payment ID" value={order.paymentId} />
          <Row label="Razorpay order" value={order.razorpayOrderId} />
          <Row label="Amount" value={formatMoneyMinor(order.amountMinor, order.currency)} />
          <Row label="Status" value={order.status} />
          <Row label="Key ID" value={`${order.keyId.slice(0, 8)}…`} />
          <Text style={styles.orderNote}>
            Checkout is not completed by this app. Do not treat this order as a successful payment.
          </Text>
        </View>
      ) : (
        <Button
          label="Create workshop fee order"
          variant="secondary"
          disabled={!props.online}
          busy={busy}
          onPress={() => void onCreateOrder()}
        />
      )}

      {payments.length > 0 ? (
        <View style={{ gap: 7 }}>
          <Text style={styles.subheading}>Recent payments</Text>
          {payments.map((payment) => (
            <View key={payment.paymentId} style={styles.paymentRow}>
              <View style={{ flex: 1 }}>
                <Text style={commonStyles.body}>{formatMoneyMinor(payment.amountMinor, payment.currency)}</Text>
                <Text style={commonStyles.muted}>
                  {payment.purpose.replaceAll("_", " ")} · {formatDate(payment.createdAt)}
                </Text>
              </View>
              <StatusBadge status={payment.status} />
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

function Row(props: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{props.label}</Text>
      <Text style={styles.rowValue}>{props.value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  title: { fontSize: 18, fontWeight: "700", color: colors.text },
  subheading: { fontSize: 14, fontWeight: "700", color: colors.text },
  orderBox: { backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 12, gap: 7 },
  orderTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  orderNote: { fontSize: 12, color: colors.warning, lineHeight: 17 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  rowLabel: { fontSize: 12, color: colors.textMuted, fontWeight: "600" },
  rowValue: { fontSize: 12, color: colors.text, flexShrink: 1, textAlign: "right" },
  paymentRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border },
});
