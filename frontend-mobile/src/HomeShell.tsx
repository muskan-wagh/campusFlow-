import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native";
import type { MeResponse } from "./api";
import { OfflineBanner } from "./components/OfflineBanner";
import type { QueueSummary } from "./offline/offline-utils";
import { getLastSyncedAt, getQueueSummary, readCachedUnreadCount } from "./offline/service";
import { useNetworkStatus } from "./offline/useNetworkStatus";
import { useSyncEngine } from "./offline/useSyncEngine";
import { ApplicationsScreen } from "./screens/ApplicationsScreen";
import { DrivesScreen } from "./screens/DrivesScreen";
import { InterviewsScreen } from "./screens/InterviewsScreen";
import { NotificationsScreen } from "./screens/NotificationsScreen";
import { OffersScreen } from "./screens/OffersScreen";
import { RecruiterScreen } from "./screens/RecruiterScreen";
import { StudentProfileTab } from "./screens/StudentProfileTab";
import { defaultTabForRole, tabsForRole, type MobileTabKey } from "./roles";
import { Button, Card, Message, colors, commonStyles } from "./ui";

const EMPTY_QUEUE: QueueSummary = { pending: 0, syncing: 0, failed: 0, retryableFailed: 0, synced: 0, active: 0 };

export function HomeShell(props: { me: MeResponse; onSignedOut: () => void }) {
  const { me, onSignedOut } = props;
  const userId = me.user.userId;
  const role = me.user.role;
  const tabs = tabsForRole(role);
  const network = useNetworkStatus();
  const online = network.online;
  const [tab, setTab] = useState<MobileTabKey>(defaultTabForRole(role));
  const [refreshKey, setRefreshKey] = useState(0);
  const [queue, setQueue] = useState<QueueSummary>(EMPTY_QUEUE);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);

  const reloadQueue = useCallback(async () => {
    try {
      const [summary, syncedAt] = await Promise.all([getQueueSummary(userId), getLastSyncedAt(userId)]);
      setQueue(summary);
      setLastSyncedAt(syncedAt);
    } catch {
      // Offline storage may be unavailable on some platforms; the banner stays hidden.
    }
  }, [userId]);

  const onSynced = useCallback(() => {
    setRefreshKey((value) => value + 1);
    void reloadQueue();
  }, [reloadQueue]);

  const sync = useSyncEngine(userId, online, onSynced);

  useEffect(() => {
    void reloadQueue();
    void readCachedUnreadCount(userId).then(setUnread).catch(() => undefined);
  }, [reloadQueue, userId]);

  const onChanged = useCallback(() => setRefreshKey((value) => value + 1), []);

  const content = useMemo(() => {
    if (role === "STUDENT") {
      if (tab === "drives") {
        return <DrivesScreen userId={userId} online={online} refreshKey={refreshKey} onSessionExpired={onSignedOut} onChanged={onChanged} />;
      }
      if (tab === "applications") {
        return (
          <ApplicationsScreen
            userId={userId}
            online={online}
            refreshKey={refreshKey}
            syncing={sync.syncing}
            onSessionExpired={onSignedOut}
            onSyncNow={() => void sync.syncNow().then(() => reloadQueue())}
            onRetryOperation={(operationId) => void sync.retryOperation(operationId).then(() => reloadQueue())}
          />
        );
      }
      if (tab === "interviews") {
        return <InterviewsScreen userId={userId} online={online} refreshKey={refreshKey} onSessionExpired={onSignedOut} />;
      }
      if (tab === "offers") {
        return <OffersScreen userId={userId} online={online} refreshKey={refreshKey} onSessionExpired={onSignedOut} onChanged={onChanged} />;
      }
      if (tab === "inbox") {
        return (
          <NotificationsScreen
            userId={userId}
            online={online}
            refreshKey={refreshKey}
            onSessionExpired={onSignedOut}
            onUnreadChange={setUnread}
          />
        );
      }
      return (
        <ScrollView contentContainerStyle={styles.scroll}>
          <StudentProfileTab userId={userId} online={online} onSignedOut={onSignedOut} />
        </ScrollView>
      );
    }

    if (role === "RECRUITER") {
      if (tab === "review") {
        return <RecruiterScreen online={online} refreshKey={refreshKey} onSessionExpired={onSignedOut} />;
      }
      if (tab === "inbox") {
        return (
          <NotificationsScreen
            userId={userId}
            online={online}
            refreshKey={refreshKey}
            onSessionExpired={onSignedOut}
            onUnreadChange={setUnread}
          />
        );
      }
      return <AccountTab me={me} onSignedOut={onSignedOut} />;
    }

    if (tab === "inbox") {
      return (
        <NotificationsScreen
          userId={userId}
          online={online}
          refreshKey={refreshKey}
          onSessionExpired={onSignedOut}
          onUnreadChange={setUnread}
        />
      );
    }
    return <AccountTab me={me} onSignedOut={onSignedOut} />;
  }, [refreshKey, reloadQueue, role, sync, tab, userId, unread, online, onChanged, onSignedOut, me]);

  return (
    <SafeAreaView style={styles.safe}>
      <OfflineBanner
        online={online}
        lastSyncedAt={lastSyncedAt}
        queue={queue}
        syncing={sync.syncing}
        error={sync.error}
        onSyncNow={() => void sync.syncNow().then(() => reloadQueue())}
      />
      <View style={styles.content}>{content}</View>
      <View style={styles.tabBar} accessibilityRole="tablist">
        {tabs.map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              style={[styles.tab, active && styles.tabActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setTab(item.key)}
            >
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{item.label}</Text>
              {item.key === "inbox" && unread > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{unread > 99 ? "99+" : unread}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

function AccountTab(props: { me: MeResponse; onSignedOut: () => void }) {
  const { me } = props;
  const roleNote =
    me.user.role === "TPO"
      ? "TPO drive, company, analytics and audit management are available on the CampusFlow web portal. This mobile app keeps your notifications and account handy."
      : me.user.role === "RECRUITER"
        ? "Recruiter review, interview and offer actions are available in the Review tab. Company and drive setup stays on the web portal."
        : "Manage your profile, resume and workshop payments here.";
  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <Card style={{ gap: 10 }}>
        <Text style={styles.accountName}>{me.user.name ?? me.user.email}</Text>
        <Text style={commonStyles.muted}>{me.user.email}</Text>
        <Text style={styles.rolePill}>{me.user.role}</Text>
        {me.studentProfile ? (
          <Text style={commonStyles.body}>
            Profile {me.studentProfile.completionPercentage}% complete
            {me.studentProfile.resumeUploaded ? " · resume uploaded" : " · resume missing"}
          </Text>
        ) : null}
        <Message tone="info">{roleNote}</Message>
        <Button label="Log out" variant="secondary" onPress={props.onSignedOut} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingBottom: 6,
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 10, gap: 2 },
  tabActive: { backgroundColor: colors.primarySoft },
  tabLabel: { fontSize: 11.5, fontWeight: "600", color: colors.textMuted },
  tabLabelActive: { color: colors.primaryDark },
  badge: {
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "white", fontSize: 9.5, fontWeight: "700" },
  accountName: { fontSize: 20, fontWeight: "700", color: colors.text },
  rolePill: {
    alignSelf: "flex-start",
    backgroundColor: colors.primarySoft,
    color: colors.primaryDark,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 12,
    fontWeight: "700",
  },
});
