type Props = {
  size?: number;
  className?: string;
  showBadge?: boolean;
  showNameTag?: boolean;
  nameTagLabel?: string;
  badgeLabel?: string;
  /** @deprecated Video removed; kept for API compatibility */
  autoPlay?: boolean;
};

const AVATAR_SRC = `${import.meta.env.BASE_URL}amina-avatar.png`;

export const WELCOME_VIDEO_PLAYED_KEY = "amina_welcome_video_played";

export function markWelcomePlayed() {
  /* no-op: welcome video removed */
}

export function clearWelcomePlayedForUser(_username: string | null) {
  /* no-op */
}

export function AminaAvatar({
  size = 280,
  className = "",
  showBadge = false,
  showNameTag = false,
  nameTagLabel = "Amina CRM Agent",
  badgeLabel = "AI",
}: Props) {
  return (
    <div className={`amina-avatar-wrap ${className}`}>
      <div className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
        <img
          src={AVATAR_SRC}
          alt="Amina"
          className="amina-ring h-full w-full rounded-2xl object-cover"
          width={size}
          height={size}
          decoding="async"
        />
        {showBadge && (
          <span
            className={`amina-avatar-badge${badgeLabel.length > 2 ? " amina-avatar-badge-wide" : ""}`}
          >
            {badgeLabel}
          </span>
        )}
      </div>
      {showNameTag && (
        <div className="amina-name-tag" role="doc-subtitle">
          <span className="amina-name-tag-title">{nameTagLabel}</span>
        </div>
      )}
    </div>
  );
}
