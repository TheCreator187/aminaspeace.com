import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button, Input, Panel, SectionTitle } from "../components/ui";
import { deleteMyAvatar, fetchMyProfile, updateMyProfile, uploadMyAvatar, type UserProfile } from "../lib/api";
import { useAuth } from "../lib/auth";
import { displayNameFromUsername } from "../lib/greeting";
import { ProfileAvatarImage } from "../components/ProfileAvatarImage";

type FormState = {
  nickname: string;
  display_name: string;
  email: string;
  phone: string;
  address: string;
  emergency_contact_name: string;
  linkedin: string;
};

function emptyForm(): FormState {
  return {
    nickname: "",
    display_name: "",
    email: "",
    phone: "",
    address: "",
    emergency_contact_name: "",
    linkedin: "",
  };
}

function formFromProfile(profile: UserProfile): FormState {
  return {
    nickname: profile.nickname ?? "",
    display_name: profile.display_name ?? "",
    email: profile.email ?? "",
    phone: profile.phone ?? "",
    address: profile.address ?? "",
    emergency_contact_name: profile.emergency_contact_name ?? "",
    linkedin: profile.linkedin ?? "",
  };
}

export function ProfilePage() {
  const { user, isAdmin } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [avatarVersion, setAvatarVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError("");
    const data = await fetchMyProfile();
    setProfile(data);
    setForm(formFromProfile(data));
  }, []);

  useEffect(() => {
    load()
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load profile"))
      .finally(() => setLoading(false));
  }, [load]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setMsg("");
    setError("");
    try {
      const updated = await updateMyProfile({
        nickname: form.nickname.trim() || null,
        display_name: form.display_name.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        emergency_contact_name: form.emergency_contact_name.trim() || null,
        linkedin: form.linkedin.trim() || null,
      });
      setProfile(updated);
      setForm(formFromProfile(updated));
      setMsg("Profile saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!profile?.avatar_url) return;
    setDeleting(true);
    setMsg("");
    setError("");
    try {
      const updated = await deleteMyAvatar();
      setProfile(updated);
      setAvatarVersion((v) => v + 1);
      setMsg("Photo removed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove failed");
    } finally {
      setDeleting(false);
    }
  }

  async function handleAvatarChange(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setMsg("");
    setError("");
    try {
      const updated = await uploadMyAvatar(file);
      setProfile(updated);
      setAvatarVersion((v) => v + 1);
      setMsg("Photo updated");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const displayLabel =
    profile?.display_name?.trim() ||
    (user ? displayNameFromUsername(user) : "Team member");

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <SectionTitle kicker="Account" title="Your profile">
        Keep your contact details and emergency contact up to date for the Pure Capital team.
      </SectionTitle>

      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      {msg && <p className="text-sm text-[var(--color-brand)]">{msg}</p>}

      {loading ? (
        <Panel>
          <p className="text-sm text-[var(--color-muted)]">Loading profile…</p>
        </Panel>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[240px_1fr] lg:items-start">
          <Panel className="flex flex-col items-center text-center">
            <div className="relative">
              {profile && (
                <ProfileAvatarImage
                  profile={profile}
                  label={displayLabel}
                  sizeClass="amina-ring h-40 w-40 rounded-2xl object-cover text-3xl"
                  cacheBust={avatarVersion}
                />
              )}
            </div>
            <h2 className="mt-4 text-lg font-semibold text-[var(--color-navy)]">{displayLabel}</h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">@{profile?.username ?? user}</p>
            {isAdmin && (
              <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-brand)]">
                Admin
              </p>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={(e) => void handleAvatarChange(e.target.files?.[0])}
            />
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={uploading || deleting}
                onClick={() => fileRef.current?.click()}
              >
                {uploading ? "Uploading…" : "Change photo"}
              </Button>
              {profile?.avatar_url && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={uploading || deleting}
                  onClick={() => void handleRemoveAvatar()}
                >
                  {deleting ? "Removing…" : "Remove photo"}
                </Button>
              )}
            </div>
          </Panel>

          <Panel>
            <form onSubmit={(e) => void handleSave(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Input
                  label="Nickname"
                  value={form.nickname}
                  onChange={(e) => setForm((f) => ({ ...f, nickname: e.target.value }))}
                  placeholder="What should we call you?"
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  label="Full name"
                  value={form.display_name}
                  onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))}
                  placeholder={user ? displayNameFromUsername(user) : "Your name"}
                />
              </div>
              <Input
                label="Email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                autoComplete="email"
              />
              <Input
                label="Telephone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                autoComplete="tel"
              />
              <div className="sm:col-span-2">
                <Input
                  label="Address"
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  autoComplete="street-address"
                />
              </div>
              <Input
                label="Emergency contact"
                value={form.emergency_contact_name}
                onChange={(e) => setForm((f) => ({ ...f, emergency_contact_name: e.target.value }))}
              />
              <Input
                label="LinkedIn"
                type="url"
                value={form.linkedin}
                onChange={(e) => setForm((f) => ({ ...f, linkedin: e.target.value }))}
                placeholder="https://linkedin.com/in/..."
              />
              <div className="sm:col-span-2 flex flex-wrap gap-3 pt-2">
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save profile"}
                </Button>
                <Link to="/" className="inline-flex items-center text-sm font-semibold text-[var(--color-brand)]">
                  Back to dashboard
                </Link>
              </div>
            </form>
          </Panel>
        </div>
      )}
    </div>
  );
}
