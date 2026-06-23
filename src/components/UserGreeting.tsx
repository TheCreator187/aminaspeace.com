import { useEffect, useState } from "react";
import { fetchMyProfile, type UserProfile } from "../lib/api";
import { useAuth } from "../lib/auth";
import { buildUserGreeting, profileDisplayName } from "../lib/greeting";
import { ProfileAvatarImage } from "./ProfileAvatarImage";

type Variant = "header" | "hero" | "section";

const VARIANTS: Record<
  Variant,
  { row: string; text: string; avatar: string }
> = {
  header: {
    row: "user-greeting-row user-greeting-row--header",
    text: "admin-header-greeting",
    avatar: "h-9 w-9 rounded-full object-cover ring-2 ring-[var(--color-line)] text-xs shrink-0",
  },
  hero: {
    row: "user-greeting-row user-greeting-row--hero",
    text: "admin-dash-title",
    avatar: "h-[132px] w-[132px] rounded-2xl object-cover ring-2 ring-white/20 text-4xl shrink-0",
  },
  section: {
    row: "user-greeting-row user-greeting-row--section",
    text: "font-display text-2xl font-bold tracking-tight text-[var(--color-navy)] sm:text-3xl",
    avatar: "h-[120px] w-[120px] rounded-2xl object-cover ring-2 ring-[var(--color-line)] text-3xl shrink-0",
  },
};

type Props = {
  variant?: Variant;
  fallback?: string;
};

export function UserGreeting({ variant = "header", fallback }: Props) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }
    fetchMyProfile()
      .then(setProfile)
      .catch(() => setProfile(null));
  }, [user]);

  if (!user) {
    return fallback ? <p className={VARIANTS[variant].text}>{fallback}</p> : null;
  }

  const styles = VARIANTS[variant];
  const greeting = buildUserGreeting(user, profile);
  const label = profileDisplayName(user, profile);

  if (!greeting) return null;

  return (
    <div className={styles.row}>
      <ProfileAvatarImage
        profile={profile ?? { username: user }}
        label={label}
        sizeClass={styles.avatar}
      />
      <p className={styles.text}>{greeting}</p>
    </div>
  );
}
