/** Strip trailing digits and capitalize — e.g. daniel2856 → Daniel */
export function displayNameFromUsername(username: string): string {
  const base = username.replace(/\d+$/, "").trim() || username;
  return base.charAt(0).toUpperCase() + base.slice(1).toLowerCase();
}

export type GreetingProfile = {
  nickname?: string | null;
  display_name?: string | null;
};

export function profileDisplayName(username: string, profile?: GreetingProfile | null): string {
  return (
    profile?.nickname?.trim() ||
    profile?.display_name?.trim() ||
    displayNameFromUsername(username)
  );
}

export function getTimeOfDayGreeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function buildUserGreeting(
  username: string | null | undefined,
  profile?: GreetingProfile | null,
): string | null {
  if (!username) return null;
  return `${getTimeOfDayGreeting()}, ${profileDisplayName(username, profile)}`;
}
