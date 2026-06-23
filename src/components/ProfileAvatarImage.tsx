import { useState } from "react";
import { profileAvatarSrc, profileInitials, type AvatarSource } from "../lib/profileAvatar";

type Props = {
  profile: AvatarSource & { display_name?: string | null };
  label: string;
  sizeClass: string;
  cacheBust?: number;
};

export function ProfileAvatarImage({ profile, label, sizeClass, cacheBust }: Props) {
  const [broken, setBroken] = useState(false);
  const src = profileAvatarSrc(profile, cacheBust);
  const showImg = Boolean(src) && !broken;

  if (showImg) {
    return (
      <img
        src={src!}
        alt=""
        className={sizeClass}
        onError={() => setBroken(true)}
      />
    );
  }

  return (
    <div className={`${sizeClass} flex items-center justify-center bg-[var(--color-brand-soft)] font-bold text-[var(--color-navy)]`}>
      {profileInitials(label)}
    </div>
  );
}
