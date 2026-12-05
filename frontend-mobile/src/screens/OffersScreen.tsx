import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { ApiError, getMyOffers, getOfferDownloadUrl, updateOfferStatus, type OfferView } from "../api";
import { getLastSyncedAt, loadCachedOffers, saveCachedOffers } from "../offline/service";
import {
  Button,
  CacheBanner,
  Card,
  EmptyState,
  Message,
  StatusBadge,
  colors,
  commonStyles,
  formatDate,
} from "../ui";

export function OffersScreen(props: {
  userId: string;
  online: boolean;
  refreshKey: number;
  onSessionExpired: () => void;
  onChanged: () => void;
}) {
  const [offers, setOffers] = useState<OfferView[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);

  const load = useCallback(
    async (mode: "initial" | "refresh" = "initial") => {
      if (mode === "initial") setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        if (props.online) {
          const result = await getMyOffers();
          setOffers(result.items);
          setFromCache(false);
          await saveCachedOffers(props.userId, result.items);
          setCachedAt(await getLastSyncedAt(props.userId));
        } else {
          const cached = await loadCachedOffers(props.userId);
          setOffers(cached.items);
          setFromCache(true);
          setCachedAt(cached.cachedAt);
          if (!cached.available) setError("Offline cache is unavailable on this device.");
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          props.onSessionExpired();
          return;
        }
        const cached = await loadCachedOffers(props.userId);
        setOffers(cached.items);
        setFromCache(true);
        setCachedAt(cached.cachedAt);
        setError(
          cached.items.length > 0
            ? `Could not refresh offers. ${err instanceof Error ? err.message : ""}`.trim()
            : err instanceof Error
              ? err.message
              : "Could not load offers.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [props.online, props.onSessionExpired, props.userId],
  );

  useEffect(() => {
    void load();
  }, [load, props.refreshKey]);

  async function onDownload(offer: OfferView) {
    setError(null);
    setMessage(null);
    try {
      const link = await getOfferDownloadUrl(offer.offerId);
      await Linking.openURL(link.downloadUrl);
      setMessage(`Opened secure download link for ${link.fileName} (expires in ${Math.round(link.expiresInSeconds / 60)} min).`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setError("The offer letter has not been uploaded by the recruiter yet.");
      } else if (err instanceof ApiError && err.status === 401) {
        props.onSessionExpired();
      } else {
        setError(err instanceof Error ? err.message : "Could not open the offer letter.");
      }
    }
  }

  function onUpdateStatus(offer: OfferView, status: "ACCEPTED" | "DECLINED") {
    Alert.alert(
      status === "ACCEPTED" ? "Accept offer?" : "Decline offer?",
      status === "ACCEPTED"
        ? "This records your acceptance of the offer."
        : "This records that you declined the offer.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: status === "ACCEPTED" ? "Accept" : "Decline",
          style: status === "DECLINED" ? "destructive" : "default",
          onPress: () => void submitStatus(offer, status),
        },
      ],
    );
  }

  async function submitStatus(offer: OfferView, status: "ACCEPTED" | "DECLINED") {
    setBusyOfferId(offer.offerId);
    setError(null);
    setMessage(null);
    try {
      const updated = await updateOfferStatus(offer.offerId, status);
      const next = offers.map((item) => (item.offerId === updated.offerId ? updated : item));
      setOffers(next);
      await saveCachedOffers(props.userId, next);
      setMessage(status === "ACCEPTED" ? "Offer accepted." : "Offer declined.");
      props.onChanged();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        props.onSessionExpired();
        return;
      }
      setError(err instanceof Error ? err.message : "Could not update the offer.");
    } finally {
      setBusyOfferId(null);
    }
  }

  return (
    <ScrollView
      style={commonStyles.screen}
      contentContainerStyle={commonStyles.scrollContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} />}
    >
      <Text style={commonStyles.title}>Offers</Text>
      <Text style={commonStyles.subtitle}>Offer letters open through short-lived, secure download links.</Text>

      {fromCache || error ? (
        <CacheBanner
          offline={!props.online}
          cachedAt={cachedAt}
          error={error}
          onRetry={() => void load("refresh")}
          retrying={refreshing}
        />
      ) : null}
      {message ? <Message tone="success">{message}</Message> : null}
      {!props.online ? <Message tone="warning">Downloading and responding to offers requires a connection.</Message> : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={commonStyles.muted}>Loading offers...</Text>
        </View>
      ) : offers.length === 0 ? (
        <EmptyState
          title="No offers yet"
          message="When a recruiter issues an offer, it will appear here with the letter link and response actions."
        />
      ) : (
        offers.map((offer) => (
          <Card key={offer.offerId} style={styles.card}>
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{offer.title || offer.driveTitle || "Offer"}</Text>
                <Text style={commonStyles.muted}>{offer.companyName || "Company"}</Text>
              </View>
              <StatusBadge status={offer.status} />
            </View>
            <View style={styles.metaRow}>
              {offer.ctc ? <Text style={styles.ctc}>{offer.ctc}</Text> : null}
              <Text style={commonStyles.muted}>Issued {formatDate(offer.issuedAt)}</Text>
            </View>
            {offer.notes ? <Text style={commonStyles.body}>{offer.notes}</Text> : null}
            {offer.offerFileId ? (
              <Button
                label="Open offer letter"
                variant="secondary"
                disabled={!props.online}
                onPress={() => void onDownload(offer)}
              />
            ) : (
              <Message tone="info">No offer letter file has been attached yet.</Message>
            )}
            {offer.status === "ISSUED" ? (
              <View style={styles.actions}>
                <Button
                  label="Accept"
                  disabled={!props.online}
                  busy={busyOfferId === offer.offerId}
                  onPress={() => onUpdateStatus(offer, "ACCEPTED")}
                />
                <Button
                  label="Decline"
                  variant="danger"
                  disabled={!props.online}
                  onPress={() => onUpdateStatus(offer, "DECLINED")}
                />
              </View>
            ) : null}
          </Card>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 20 },
  card: { gap: 8 },
  headerRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  title: { fontSize: 17, fontWeight: "700", color: colors.text },
  metaRow: { flexDirection: "row", alignItems: "baseline", gap: 12, flexWrap: "wrap" },
  ctc: { fontSize: 18, fontWeight: "700", color: colors.success },
  actions: { flexDirection: "row", gap: 10 },
});
