export type VoipCallMode = "keypad" | "team" | "room" | "history" | "settings";

export type VoipCallStatus = "idle" | "ringing" | "connecting" | "active" | "ended";

export type VoipDialTarget = {
  number?: string;
  leadId?: number;
  leadName?: string;
  teamUser?: string;
};

export type VoipHistoryEntry = {
  id: string;
  at: string;
  number: string;
  name?: string;
  leadId?: number;
  method: "device" | "browser" | "team" | "sip" | "room" | "twilio";
  durationSec?: number;
};

export type VoipSettings = {
  callerName: string;
  sipEnabled: boolean;
  sipWsServer: string;
  sipUsername: string;
  sipPassword: string;
  sipDomain: string;
};

export type VoipDirectoryUser = {
  username: string;
  display_name: string | null;
  role: string;
  is_active: boolean;
};

export type VoipSignalMessage = {
  at: number;
  sender: string;
  kind: string;
  payload: Record<string, unknown>;
};
