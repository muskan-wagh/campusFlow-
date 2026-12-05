import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { confirmEmailOtp, friendlyAuthError, getAccessToken, isCognitoConfigured, signOut, startEmailOtpSignIn } from "./src/auth";
import { getMe, type MeResponse } from "./src/api";
import { ProfileScreen } from "./src/ProfileScreen";

type Screen = "loading" | "login" | "otp" | "app" | "profile";

export default function App() {
  const [screen, setScreen] = useState<Screen>("loading");
  const [email, setEmail] = useState("");
  const [session, setSession] = useState("");
  const [code, setCode] = useState("");
  const [me, setMe] = useState<MeResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (!token) { setScreen("login"); return; }
      try {
        const profile = await getMe();
        setMe(profile);
        setScreen("app");
      } catch {
        await signOut();
        setScreen("login");
      }
    })();
  }, []);

  async function onSendOtp() {
    setError(null); setInfo(null);
    const normalized = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) { setError("Enter a valid email address."); return; }
    if (!isCognitoConfigured()) { setError("Cognito is not configured (EXPO_PUBLIC_COGNITO_CLIENT_ID)."); return; }
    setBusy(true);
    try {
      const r = await startEmailOtpSignIn(normalized);
      setSession(r.session);
      setScreen("otp");
    } catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(false); }
  }

  async function onVerify() {
    setError(null); setInfo(null);
    if (!code.trim()) { setError("Enter the OTP code."); return; }
    setBusy(true);
    try {
      await confirmEmailOtp(email, session, code);
      const profile = await getMe();
      setMe(profile);
      setScreen("app");
    } catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(false); }
  }

  async function onResend() {
    setError(null); setInfo(null); setBusy(true);
    try { const r = await startEmailOtpSignIn(email); setSession(r.session); setInfo("A new code was sent."); }
    catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(false); }
  }

  async function onLogout() {
    await signOut();
    setMe(null); setCode(""); setSession(""); setError(null); setInfo(null);
    setScreen("login");
  }

  if (screen === "loading") {
    return <SafeAreaView style={styles.container}><ActivityIndicator /><Text style={styles.muted}>Loading session...</Text></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>CAMPUS PLACEMENT MANAGEMENT</Text>
        <Text style={styles.title}>CampusFlow</Text>

        {screen === "login" && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Sign in with email OTP</Text>
            <Text style={styles.label}>Email</Text>
            <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@college.edu" />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Pressable style={styles.button} onPress={onSendOtp} disabled={busy}>
              <Text style={styles.buttonText}>{busy ? "Sending..." : "Send OTP"}</Text>
            </Pressable>
            <Text style={styles.muted}>Students can self-sign in. TPO/Recruiter accounts are admin-provisioned.</Text>
          </View>
        )}

        {screen === "otp" && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Verify your email</Text>
            <Text style={styles.muted}>Code sent to {email}</Text>
            <Text style={styles.label}>One-time code</Text>
            <TextInput style={styles.input} value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="Enter code" />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {info ? <Text style={styles.info}>{info}</Text> : null}
            <Pressable style={styles.button} onPress={onVerify} disabled={busy}>
              <Text style={styles.buttonText}>{busy ? "Verifying..." : "Verify and continue"}</Text>
            </Pressable>
            <View style={styles.row}>
              <Pressable style={styles.secondaryButton} onPress={onResend} disabled={busy}><Text>Resend</Text></Pressable>
              <Pressable style={styles.secondaryButton} onPress={() => { setScreen("login"); setCode(""); }}><Text>Change email</Text></Pressable>
            </View>
          </View>
        )}

        {screen === "app" && me && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Signed in</Text>
            <Text style={styles.line}><Text style={styles.bold}>Email: </Text>{me.user.email}</Text>
            <Text style={styles.line}><Text style={styles.bold}>Role: </Text>{me.user.role}</Text>
            <Text style={styles.line}><Text style={styles.bold}>User ID: </Text>{me.user.userId}</Text>
            {me.studentProfile ? (
              <Text style={styles.line}><Text style={styles.bold}>Profile: </Text>{me.studentProfile.completionPercentage}% complete</Text>
            ) : null}
            {me.user.role === "STUDENT" ? (
              <Pressable style={styles.button} onPress={() => setScreen("profile")}><Text style={styles.buttonText}>My Profile</Text></Pressable>
            ) : null}
            <Text style={styles.muted}>More role-specific screens will be added in subsequent tasks.</Text>
            <Pressable style={styles.secondaryButton} onPress={onLogout}><Text>Log out</Text></Pressable>
          </View>
        )}

        {screen === "profile" && me?.user.role === "STUDENT" && (
          <View style={{ gap: 12 }}>
            <Pressable style={styles.secondaryButton} onPress={() => { setScreen("app"); void getMe().then(setMe).catch(() => {}); }}>
              <Text>← Back to dashboard</Text>
            </Pressable>
            <ProfileScreen onSignedOut={() => { void onLogout(); }} />
          </View>
        )}
      </ScrollView>
      <StatusBar style="auto" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  content: { padding: 24, paddingTop: 48 },
  eyebrow: { fontSize: 12, letterSpacing: 2, color: "#64748b", marginBottom: 8, fontWeight: "600" },
  title: { fontSize: 36, fontWeight: "700", color: "#0f172a", marginBottom: 20 },
  card: { backgroundColor: "white", borderRadius: 16, padding: 20, borderColor: "#e2e8f0", borderWidth: 1, gap: 10 },
  cardTitle: { fontSize: 20, fontWeight: "600", color: "#0f172a", marginBottom: 4 },
  label: { fontSize: 14, fontWeight: "600", color: "#0f172a" },
  input: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 10, padding: 12, fontSize: 16, backgroundColor: "white" },
  button: { backgroundColor: "#1f5eff", padding: 14, borderRadius: 10, alignItems: "center", marginTop: 4 },
  buttonText: { color: "white", fontWeight: "600", fontSize: 16 },
  secondaryButton: { padding: 12, borderRadius: 10, borderWidth: 1, borderColor: "#cbd5e1", alignItems: "center", marginTop: 4 },
  row: { flexDirection: "row", gap: 12 },
  error: { color: "#b91c1c", backgroundColor: "#fef2f2", padding: 10, borderRadius: 8 },
  info: { color: "#166534", backgroundColor: "#f0fdf4", padding: 10, borderRadius: 8 },
  muted: { color: "#64748b", marginTop: 4 },
  line: { fontSize: 15, color: "#0f172a", marginBottom: 4 },
  bold: { fontWeight: "600" },
});
