import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import {
  confirmEmailOtp,
  confirmSignUpAndSignIn,
  friendlyAuthError,
  getAccessToken,
  isCognitoConfigured,
  resendSignUpConfirmationCode,
  signOut,
  startEmailOtpSignIn,
} from "./src/auth";
import { getMe, type MeResponse } from "./src/api";
import { clearOfflineCache } from "./src/offline/service";
import { HomeShell } from "./src/HomeShell";

type Screen = "loading" | "login" | "otp" | "app";

export default function App() {
  const [screen, setScreen] = useState<Screen>("loading");
  const [email, setEmail] = useState("");
  const [session, setSession] = useState("");
  const [challenge, setChallenge] = useState<"EMAIL_OTP" | "CONFIRM_SIGN_UP">("EMAIL_OTP");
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
      setChallenge(r.challenge);
      setCode("");
      setScreen("otp");
    } catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(false); }
  }

  async function onVerify() {
    setError(null); setInfo(null);
    if (!code.trim()) { setError("Enter the code from your email."); return; }
    setBusy(true);
    try {
      if (challenge === "CONFIRM_SIGN_UP") {
        const result = await confirmSignUpAndSignIn(email, code);
        if (result.next === "email-otp") {
          // Confirmed, but no sign-in session was returned: a fresh EMAIL_OTP
          // code was sent instead. Stay here for that code.
          setSession(result.session);
          setChallenge("EMAIL_OTP");
          setCode("");
          setInfo("Email verified. A sign-in code was sent - enter it to continue.");
          return;
        }
      } else {
        await confirmEmailOtp(email, session, code);
      }
      const profile = await getMe();
      setMe(profile);
      setScreen("app");
    } catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(false); }
  }

  async function onResend() {
    setError(null); setInfo(null); setBusy(true);
    try {
      if (challenge === "CONFIRM_SIGN_UP") {
        const { destination } = await resendSignUpConfirmationCode(email);
        setInfo(`A new confirmation code was sent${destination ? ` to ${destination}` : ""}.`);
      } else {
        const r = await startEmailOtpSignIn(email);
        setSession(r.session);
        setChallenge(r.challenge);
        setInfo(r.challenge === "CONFIRM_SIGN_UP" ? "Confirm your email with the code we sent." : "A new code was sent.");
      }
    }
    catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(false); }
  }

  async function onLogout() {
    await signOut();
    await clearOfflineCache();
    setMe(null); setCode(""); setSession(""); setChallenge("EMAIL_OTP"); setError(null); setInfo(null);
    setScreen("login");
  }

  if (screen === "loading") {
    return <SafeAreaView style={styles.container}><ActivityIndicator /><Text style={styles.muted}>Loading session...</Text></SafeAreaView>;
  }

  if (screen === "app" && me) {
    return (
      <>
        <HomeShell me={me} onSignedOut={() => void onLogout()} />
        <StatusBar style="auto" />
      </>
    );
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
            <Text style={styles.cardTitle}>{challenge === "CONFIRM_SIGN_UP" ? "Confirm your email" : "Verify your email"}</Text>
            <Text style={styles.muted}>
              {challenge === "CONFIRM_SIGN_UP" ? `Confirmation code sent to ${email}` : `Code sent to ${email}`}
            </Text>
            <Text style={styles.label}>{challenge === "CONFIRM_SIGN_UP" ? "Confirmation code" : "One-time code"}</Text>
            <TextInput style={styles.input} value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="Enter code" />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {info ? <Text style={styles.info}>{info}</Text> : null}
            <Pressable style={styles.button} onPress={onVerify} disabled={busy}>
              <Text style={styles.buttonText}>
                {busy ? "Verifying..." : challenge === "CONFIRM_SIGN_UP" ? "Confirm email" : "Verify and continue"}
              </Text>
            </Pressable>
            <View style={styles.row}>
              <Pressable style={styles.secondaryButton} onPress={onResend} disabled={busy}>
                <Text>{challenge === "CONFIRM_SIGN_UP" ? "Resend confirmation" : "Resend"}</Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={() => { setScreen("login"); setCode(""); }}><Text>Change email</Text></Pressable>
            </View>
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
  secondaryButton: { padding: 12, borderRadius: 10, borderWidth: 1, borderColor: "#cbd5e1", alignItems: "center", marginTop: 4, flex: 1 },
  row: { flexDirection: "row", gap: 12 },
  error: { color: "#b91c1c", backgroundColor: "#fef2f2", padding: 10, borderRadius: 8 },
  info: { color: "#166534", backgroundColor: "#f0fdf4", padding: 10, borderRadius: 8 },
  muted: { color: "#64748b", marginTop: 4 },
});
