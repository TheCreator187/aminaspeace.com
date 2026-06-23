import type { VoipHistoryEntry, VoipSettings } from "./types";

const SETTINGS_KEY = "purecapital.voip.settings";
const HISTORY_KEY = "purecapital.voip.history";

const DEFAULT_SETTINGS: VoipSettings = {
  callerName: "",
  sipEnabled: false,
  sipWsServer: "wss://sip.linphone.org",
  sipUsername: "",
  sipPassword: "",
  sipDomain: "sip.linphone.org",
};

export function loadVoipSettings(username: string): VoipSettings {
  try {
    const raw = localStorage.getItem(`${SETTINGS_KEY}.${username}`);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveVoipSettings(username: string, settings: VoipSettings) {
  localStorage.setItem(`${SETTINGS_KEY}.${username}`, JSON.stringify(settings));
}

export function loadCallHistory(username: string): VoipHistoryEntry[] {
  try {
    const raw = localStorage.getItem(`${HISTORY_KEY}.${username}`);
    return raw ? (JSON.parse(raw) as VoipHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function pushCallHistory(username: string, entry: VoipHistoryEntry) {
  const list = [entry, ...loadCallHistory(username)].slice(0, 100);
  localStorage.setItem(`${HISTORY_KEY}.${username}`, JSON.stringify(list));
  return list;
}
