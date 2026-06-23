import type { MessagePerson } from "./messageUtils";
import { ProfileAvatarImage } from "../ProfileAvatarImage";
import { authorLabel, formatGroupMembers } from "./messageUtils";

type Props = {
  members: MessagePerson[];
  sizeClass?: string;
  max?: number;
};

export function ConferenceAvatarStack({
  members,
  sizeClass = "h-9 w-9 rounded-lg object-cover ring-2 ring-white text-xs shrink-0",
  max = 12,
}: Props) {
  const shown = members.slice(0, max);
  const extra = members.length - shown.length;

  return (
    <div className="messages-conference-avatars" aria-label={formatGroupMembers(members)} title={formatGroupMembers(members)}>
      {shown.map((member) => (
        <ProfileAvatarImage
          key={member.username}
          profile={member}
          label={authorLabel(member)}
          sizeClass={sizeClass}
        />
      ))}
      {extra > 0 && (
        <div className="messages-conference-avatars-more" aria-hidden>
          +{extra}
        </div>
      )}
    </div>
  );
}
