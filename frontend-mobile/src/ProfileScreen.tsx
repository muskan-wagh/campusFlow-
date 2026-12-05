import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { ApiError, completeResumeUpload, createResumeUploadUrl, getFileDownloadUrl, getStudentProfile, updateStudentProfile, type StudentProfile } from "./api";
import { normalizeProfilePayload, profileToForm, validateProfileForm, validateResumeFile, type ProfileFormErrors, type ProfileFormState } from "./profile-utils";

const CACHE_FILE = `${FileSystem.documentDirectory ?? ""}student-profile-cache.json`;

async function cacheProfile(profile: StudentProfile) {
  try { if (FileSystem.documentDirectory) await FileSystem.writeAsStringAsync(CACHE_FILE, JSON.stringify(profile)); } catch { /* cache best-effort */ }
}
async function readCachedProfile(): Promise<StudentProfile | null> {
  try {
    if (!FileSystem.documentDirectory) return null;
    const info = await FileSystem.getInfoAsync(CACHE_FILE);
    if (!info.exists) return null;
    const raw = await FileSystem.readAsStringAsync(CACHE_FILE);
    return JSON.parse(raw) as StudentProfile;
  } catch { return null; }
}

export function ProfileScreen({ onSignedOut }: { onSignedOut: () => void }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [form, setForm] = useState<ProfileFormState>({ fullName: "", phone: "", department: "", graduationYear: "", cgpa: "", skills: "" });
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  async function load() {
    setLoading(true); setError(null);
    try {
      const p = await getStudentProfile();
      setProfile(p); setForm(profileToForm(p)); setOffline(false);
      await cacheProfile(p);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { onSignedOut(); return; }
      const cached = await readCachedProfile();
      if (cached) { setProfile(cached); setForm(profileToForm(cached)); setOffline(true); setError("Showing cached profile. Connect to refresh or save changes."); }
      else setError(e instanceof Error ? e.message : "Failed to load profile.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  function setField<K extends keyof ProfileFormState>(key: K, value: ProfileFormState[K]) {
    setForm((p) => ({ ...p, [key]: value }));
    setErrors((p) => ({ ...p, [key]: undefined, form: undefined }));
    setMessage(null);
  }

  async function onSave() {
    setMessage(null);
    const next = validateProfileForm(form);
    if (Object.keys(next).length > 0) { setErrors(next); return; }
    setSaving(true); setErrors({});
    try {
      const updated = await updateStudentProfile(normalizeProfilePayload(form));
      setProfile(updated); setForm(profileToForm(updated)); setOffline(false);
      await cacheProfile(updated);
      setMessage("Profile saved.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { onSignedOut(); return; }
      setErrors({ form: e instanceof ApiError && e.status === 403 ? "You do not have permission to update this profile." : (e instanceof Error ? e.message : "Failed to save profile.") });
    } finally { setSaving(false); }
  }

  async function onPickResume() {
    setError(null); setMessage(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/jpeg", "image/png"], copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const name = asset.name || "resume";
      const mime = asset.mimeType || undefined;
      const size = asset.size ?? undefined;
      const validation = validateResumeFile({ name, type: mime, size });
      if (validation) { setError(validation); return; }
      if (!mime) { setError("Could not determine file type. Please select a PDF, JPG, or PNG file."); return; }
      if (typeof size !== "number" || size <= 0) { setError("Could not determine file size. Please try another file."); return; }

      setUploading(true);
      const presign = await createResumeUploadUrl({ fileName: name, contentType: mime, sizeBytes: size });
      const upload = await FileSystem.uploadAsync(presign.uploadUrl, asset.uri, {
        httpMethod: "PUT",
        headers: presign.requiredHeaders,
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      });
      if (upload.status < 200 || upload.status >= 300) {
        throw new Error(`Upload failed (${upload.status}). Please try again.`);
      }
      await completeResumeUpload({ fileId: presign.fileId });
      const refreshed = await getStudentProfile();
      setProfile(refreshed); setForm(profileToForm(refreshed)); setOffline(false);
      await cacheProfile(refreshed);
      setMessage("Resume uploaded successfully.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { onSignedOut(); return; }
      setError(e instanceof Error ? e.message : "Resume upload failed.");
    } finally { setUploading(false); }
  }

  async function onDownload() {
    if (!profile?.resumeFileId) return;
    setError(null); setMessage(null);
    try {
      const dl = await getFileDownloadUrl(profile.resumeFileId);
      await Linking.openURL(dl.downloadUrl);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) { onSignedOut(); return; }
      setError(e instanceof Error ? e.message : "Could not open resume.");
    }
  }

  if (loading) return <View style={styles.card}><ActivityIndicator /><Text style={styles.muted}>Loading profile...</Text></View>;
  if (!profile && error) return <View style={styles.card}><Text style={styles.error}>{error}</Text><Pressable style={styles.secondaryButton} onPress={() => void load()}><Text>Retry</Text></Pressable></View>;
  if (!profile) return <View style={styles.card}><Text style={styles.muted}>No profile data available.</Text></View>;

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>My Profile</Text>
        <Text style={styles.muted}>Keep your details and resume updated for placement applications.</Text>
        {offline ? <Text style={styles.info}>Offline/cache view. Some actions need a connection.</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.success}>{message}</Text> : null}
        {errors.form ? <Text style={styles.error}>{errors.form}</Text> : null}

        <Text style={styles.label}>Profile completion: {profile.completionPercentage}%</Text>
        <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.max(0, Math.min(100, profile.completionPercentage))}%` }]} /></View>

        <Field label="Full name *" value={form.fullName} onChangeText={(v) => setField("fullName", v)} error={errors.fullName} />
        <Field label="Email" value={profile.email} editable={false} />
        <Field label="Phone" value={form.phone} onChangeText={(v) => setField("phone", v)} error={errors.phone} keyboardType="phone-pad" />
        <Field label="Department" value={form.department} onChangeText={(v) => setField("department", v)} error={errors.department} />
        <Field label="Graduation year" value={form.graduationYear} onChangeText={(v) => setField("graduationYear", v)} error={errors.graduationYear} keyboardType="number-pad" />
        <Field label="CGPA (0-10)" value={form.cgpa} onChangeText={(v) => setField("cgpa", v)} error={errors.cgpa} keyboardType="decimal-pad" />
        <Field label="Skills (comma separated)" value={form.skills} onChangeText={(v) => setField("skills", v)} error={errors.skills} multiline />

        <Pressable style={styles.button} onPress={() => void onSave()} disabled={saving || uploading}>
          <Text style={styles.buttonText}>{saving ? "Saving..." : "Save profile"}</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Resume</Text>
        <Text style={styles.muted}>{profile.resumeFileId ? "A resume is on file." : "No resume uploaded yet."} PDF/JPG/PNG, max 5 MB.</Text>
        <View style={styles.row}>
          <Pressable style={styles.secondaryButton} onPress={() => void onPickResume()} disabled={uploading || saving}>
            <Text>{uploading ? "Uploading..." : (profile.resumeFileId ? "Replace resume" : "Upload resume")}</Text>
          </Pressable>
          <Pressable style={styles.secondaryButton} onPress={() => void onDownload()} disabled={!profile.resumeFileId || uploading}>
            <Text>Download</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Field(props: { label: string; value: string; onChangeText?: (v: string) => void; error?: string; editable?: boolean; keyboardType?: "default" | "phone-pad" | "number-pad" | "decimal-pad"; multiline?: boolean }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        style={[styles.input, props.editable === false && styles.inputDisabled, props.multiline && { minHeight: 80, textAlignVertical: "top" }]}
        value={props.value}
        onChangeText={props.onChangeText}
        editable={props.editable !== false}
        keyboardType={props.keyboardType ?? "default"}
        multiline={props.multiline}
      />
      {props.error ? <Text style={styles.fieldError}>{props.error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "white", borderRadius: 16, padding: 20, borderColor: "#e2e8f0", borderWidth: 1, gap: 10 },
  cardTitle: { fontSize: 20, fontWeight: "600", color: "#0f172a" },
  label: { fontSize: 14, fontWeight: "600", color: "#0f172a" },
  input: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 10, padding: 12, fontSize: 16, backgroundColor: "white" },
  inputDisabled: { backgroundColor: "#f1f5f9", color: "#475569" },
  button: { backgroundColor: "#1f5eff", padding: 14, borderRadius: 10, alignItems: "center", marginTop: 4 },
  buttonText: { color: "white", fontWeight: "600", fontSize: 16 },
  secondaryButton: { padding: 12, borderRadius: 10, borderWidth: 1, borderColor: "#cbd5e1", alignItems: "center", marginTop: 4, flex: 1 },
  row: { flexDirection: "row", gap: 12 },
  error: { color: "#b91c1c", backgroundColor: "#fef2f2", padding: 10, borderRadius: 8 },
  fieldError: { color: "#b91c1c", fontSize: 12 },
  success: { color: "#166534", backgroundColor: "#f0fdf4", padding: 10, borderRadius: 8 },
  info: { color: "#1d4ed8", backgroundColor: "#eff6ff", padding: 10, borderRadius: 8 },
  muted: { color: "#64748b" },
  progressTrack: { height: 10, backgroundColor: "#e2e8f0", borderRadius: 999, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: "#1f5eff" },
});
