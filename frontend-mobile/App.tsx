import { StatusBar } from "expo-status-bar";
import { SafeAreaView, StyleSheet, Text, View } from "react-native";

export default function App() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <Text style={styles.eyebrow}>CAMPUS PLACEMENT MANAGEMENT SAAS</Text>
        <Text style={styles.title}>CampusFlow</Text>
        <Text style={styles.subtitle}>
          Mobile app skeleton (React Native + Expo). Student, TPO, and recruiter workflows will be
          implemented in upcoming approved tasks.
        </Text>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Task 1.1 status</Text>
          <Text style={styles.cardText}>Repo bootstrap complete. No business features implemented yet.</Text>
        </View>
        <StatusBar style="dark" />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.5,
    color: "#64748B",
    marginBottom: 10,
  },
  title: {
    fontSize: 40,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 24,
    color: "#475569",
    maxWidth: 520,
  },
  card: {
    marginTop: 24,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 16,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1E293B",
    marginBottom: 4,
  },
  cardText: {
    fontSize: 14,
    color: "#475569",
  },
});
