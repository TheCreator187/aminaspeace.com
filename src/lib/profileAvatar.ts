export type AvatarSource = {
  username: string;
  avatar_url?: string | null;
};

export function profileAvatarSrc(profile: AvatarSource, cacheBust?: number): string | null {
  if (!profile.avatar_url) return null;
  const q = cacheBust ? `?v=${cacheBust}` : "";
  return `${profile.avatar_url}${q}`;
}

export function profileInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}
