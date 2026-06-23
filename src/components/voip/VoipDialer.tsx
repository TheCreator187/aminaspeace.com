import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchVoipDirectory,
  fetchVoipSignals,
  logCrmActivity,
  postVoipSignal,
  type VoipDirectoryUser,
} from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { connectPstnCall } from "../../lib/voip/twilioClient";
import { useVoip } from "./VoipProvider";
import { jitsiRoomName, startJitsiCall } from "../../lib/voip/jitsiClient";
import { loadCallHistory, loadVoipSettings, pushCallHistory, saveVoipSettings } from "../../lib/voip/storage";
import { buildTelHref, dialableNumber, formatPhoneDisplay, isMobileDialer, normalizeDialInput, teamRoomId } from "../../lib/voip/phoneUtils";
import type { VoipCallMode, VoipDialTarget, VoipHistoryEntry, VoipSettings } from "../../lib/voip/types";
import { TeamWebRtcCall } from "../../lib/voip/webrtcClient";
import { Button } from "../ui";

const PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

type Props = {
  target: VoipDialTarget;
  onClose?: () => void;
  embedded?: boolean;
};

export function VoipDialer({ target, onClose, embedded = false }: Props) {
  const { user } = useAuth();
  const { pstn, pstnReady, pstnConnecting, pstnError, connectPhoneLine, phoneNumber, device, activeCall, setActiveCall } = useVoip();
  const username = user ?? "user";
  const [tab, setTab] = useState<VoipCallMode>("keypad");
  const [dial, setDial] = useState(target.number ?? "");
  const [status, setStatus] = useState("Ready");
  const [muted, setMuted] = useState(false);
  const [history, setHistory] = useState<VoipHistoryEntry[]>(() => loadCallHistory(username));
  const [settings, setSettings] = useState<VoipSettings>(() => loadVoipSettings(username));
  const [team, setTeam] = useState<VoipDirectoryUser[]>([]);
  const [roomLink, setRoomLink] = useState("");
  const [minimized, setMinimized] = useState(false);

  const jitsiRef = useRef<{ dispose: () => void; executeCommand: (cmd: string, ...args: unknown[]) => void } | null>(null);
  const jitsiNode = useRef<HTMLDivElement>(null);
  const webrtcRef = useRef<TeamWebRtcCall | null>(null);
  const callStart = useRef<number | null>(null);
  const activeMethod = useRef<VoipHistoryEntry["method"]>("device");

  useEffect(() => {
    if (target.number) setDial(target.number);
    if (target.teamUser) setTab("team");
  }, [target.number, target.teamUser]);

  useEffect(() => {
    fetchVoipDirectory().then(setTeam).catch(() => setTeam([]));
  }, []);

  useEffect(() => {
    return () => {
      void endActiveCall(false);
    };
  }, []);

  const recordHistory = useCallback(
    (method: VoipHistoryEntry["method"]) => {
      const durationSec = callStart.current ? Math.round((Date.now() - callStart.current) / 1000) : undefined;
      const entry: VoipHistoryEntry = {
        id: `${Date.now()}`,
        at: new Date().toISOString(),
        number: dial.trim() || target.teamUser || "Conference",
        name: target.leadName ?? target.teamUser,
        leadId: target.leadId,
        method,
        durationSec,
      };
      setHistory(pushCallHistory(username, entry));
      if (target.leadId && method !== "room") {
        void logCrmActivity(target.leadId, { channel: "call", notes: `VoIP ${method}${durationSec ? ` · ${durationSec}s` : ""}` }).catch(() => undefined);
      }
      callStart.current = null;
    },
    [dial, target, username],
  );

  const endActiveCall = useCallback(
    async (log = true) => {
      if (activeCall) {
        activeCall.disconnect();
        setActiveCall(null);
      }
      jitsiRef.current?.dispose();
      jitsiRef.current = null;
      if (webrtcRef.current) {
        await webrtcRef.current.stop();
        webrtcRef.current = null;
      }
      if (jitsiNode.current) jitsiNode.current.innerHTML = "";
      if (log && activeMethod.current) recordHistory(activeMethod.current);
      setRoomLink("");
      setStatus("Ready");
      setMuted(false);
    },
    [recordHistory, activeCall, setActiveCall],
  );

  function appendDigit(d: string) {
    setDial((prev) => normalizeDialInput(prev + d));
  }


  async function callPstn() {
    const num = dialableNumber(dial);
    if (!num) {
      setStatus("Enter a valid number");
      return;
    }
    let twilioDevice = device;
    if (!pstnReady || !twilioDevice) {
      setStatus("Connecting phone line…");
      twilioDevice = await connectPhoneLine();
      if (!twilioDevice) {
        setStatus(pstnError ?? "Click Enable phone line, then try again");
        return;
      }
    }
    await endActiveCall(false);
    activeMethod.current = "twilio";
    callStart.current = Date.now();
    setStatus(`Calling ${formatPhoneDisplay(dial)}…`);
    try {
      const call = await connectPstnCall(twilioDevice, num);
      setActiveCall(call);
      call.on("ringing", () => setStatus(`Ringing ${formatPhoneDisplay(dial)}…`));
      call.on("accept", () => setStatus("Connected — speak now"));
      call.on("error", (err) => setStatus(err.message || "Call error"));
      call.on("reject", () => setStatus("Call failed — check Twilio trial limits or try again"));
      call.on("disconnect", () => {
        setActiveCall(null);
        void endActiveCall(true);
      });
      call.on("cancel", () => {
        setActiveCall(null);
        setStatus("Call cancelled");
      });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Call failed");
    }
  }

  async function callDevice() {
    const num = dialableNumber(dial);
    const href = buildTelHref(dial);
    if (!num || !href) {
      setStatus("Enter a valid number");
      return;
    }
    activeMethod.current = "device";
    callStart.current = Date.now();
    setStatus(`Dialing ${formatPhoneDisplay(dial)}…`);

    if (isMobileDialer()) {
      const a = document.createElement("a");
      a.href = href;
      a.click();
    } else {
      try {
        await navigator.clipboard.writeText(num);
        setStatus(`Copied ${formatPhoneDisplay(dial)} — paste into your phone app, or use Browser line`);
      } catch {
        setStatus(`Dial ${formatPhoneDisplay(dial)} — use Browser line on this device`);
      }
    }
    recordHistory("device");
  }

  async function startBrowserRoom() {
    setTab("room");
    await endActiveCall(false);
    if (!jitsiNode.current) return;
    const room = jitsiRoomName("purecapital", username);
    const link = `https://meet.jit.si/${room}`;
    setRoomLink(link);
    activeMethod.current = "room";
    callStart.current = Date.now();
    setStatus("Browser line active");
    try {
      jitsiRef.current = await startJitsiCall({
        container: jitsiNode.current,
        roomName: room,
        displayName: settings.callerName || username,
        onHangup: () => void endActiveCall(true),
      });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Browser call failed");
    }
  }

  async function callTeamMember(member: string) {
    if (member === username) return;
    await endActiveCall(false);
    const room = teamRoomId(username, member);
    const initiator = username < member;
    activeMethod.current = "team";
    callStart.current = Date.now();
    setStatus(`Calling ${member}…`);
    setDial(member);

    const post = async (kind: string, payload: Record<string, unknown>) => {
      await postVoipSignal(room, kind, payload);
    };
    const poll = async (since: number) => {
      const r = await fetchVoipSignals(room, since);
      return r.messages;
    };

    const call = new TeamWebRtcCall(username, post, poll, setStatus, initiator);
    webrtcRef.current = call;
    try {
      await call.start();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Team call failed");
      await call.stop();
      webrtcRef.current = null;
    }
  }

  async function hangup() {
    if (activeCall) activeCall.disconnect();
    if (webrtcRef.current) await webrtcRef.current.hangup();
    await endActiveCall(true);
  }

  function toggleMute() {
    setMuted((m) => {
      const next = !m;
      webrtcRef.current?.setMuted(next);
      activeCall?.mute(next);
      jitsiRef.current?.executeCommand("toggleAudio");
      return next;
    });
  }

  function saveSettings() {
    saveVoipSettings(username, settings);
    setStatus("Settings saved");
  }

  if (minimized) {
    return (
      <button type="button" className="voip-mini" onClick={() => setMinimized(false)} aria-label="Expand phone">
        <span className="voip-mini-dot" aria-hidden />
        Phone · {status}
      </button>
    );
  }

  return (
    <div className={`voip-shell${embedded ? " voip-shell-embedded" : ""}`} role="region" aria-label="VoIP phone">
      <header className="voip-head">
        <div>
          <p className="voip-eyebrow">Pure Capital Phone</p>
          <p className="voip-status">{status}</p>
          {phoneNumber && pstn?.enabled && (
            <p className="voip-line-num">Your line: {phoneNumber}</p>
          )}
        </div>
        <div className="voip-head-actions">
          <button type="button" className="voip-icon-btn" onClick={() => setMinimized(true)} aria-label="Minimize">
            ─
          </button>
          <button type="button" className="voip-icon-btn" onClick={() => void endActiveCall(true).then(() => onClose?.())} aria-label="Close">
            ×
          </button>
        </div>
      </header>

      <nav className="voip-tabs">
        {([
          ["keypad", "Keypad"],
          ["team", "Team"],
          ["room", "Room"],
          ["history", "History"],
          ["settings", "Settings"],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" className={`voip-tab${tab === id ? " is-active" : ""}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      <div className="voip-body">
        {tab === "keypad" && (
          <>
            <div className="voip-display">
              <input
                className="voip-number-input"
                value={dial}
                onChange={(e) => setDial(normalizeDialInput(e.target.value))}
                placeholder="Enter number"
                aria-label="Phone number"
              />
              {target.leadName && <p className="voip-display-sub">{target.leadName}</p>}
            </div>
            <div className="voip-pad">
              {PAD.map((d) => (
                <button key={d} type="button" className="voip-pad-key" onClick={() => appendDigit(d)}>
                  {d}
                </button>
              ))}
            </div>
            <div className="voip-call-actions">
              {pstn?.enabled && pstnReady ? (
                <Button type="button" className="voip-call-btn" onClick={() => void callPstn()}>
                  Call
                </Button>
              ) : (
                <Button type="button" className="voip-call-btn" onClick={() => void callDevice()}>
                  Call phone
                </Button>
              )}
              <Button type="button" variant="ghost" className="voip-call-btn" onClick={() => void startBrowserRoom()}>
                Browser line
              </Button>
            </div>
            {pstn?.enabled && (
              <p className="voip-hint">Firefox may log harmless &quot;Invalid URI&quot; messages from Twilio — watch the status line above for Connected.</p>
            )}
            {pstn?.enabled && !pstnReady && (
              <div className="voip-hint-block">
                <p className="voip-hint">
                  {pstnConnecting
                    ? "Connecting to phone line…"
                    : "Click Enable to allow browser audio (required once per session)."}
                </p>
                {!pstnConnecting && (
                  <Button type="button" variant="ghost" className="!py-1 !text-xs" onClick={() => void connectPhoneLine()}>
                    Enable phone line
                  </Button>
                )}
                {pstnError && <p className="voip-hint voip-hint-error">{pstnError}</p>}
              </div>
            )}
          </>
        )}

        {tab === "team" && (
          <ul className="voip-team-list">
            {team.filter((m) => m.username !== username).map((m) => (
              <li key={m.username}>
                <div>
                  <strong>{m.display_name || m.username}</strong>
                  <span className="voip-team-meta">@{m.username}</span>
                </div>
                <Button type="button" className="!py-1 !text-xs" onClick={() => void callTeamMember(m.username)}>
                  Call
                </Button>
              </li>
            ))}
            {team.length <= 1 && <li className="voip-empty">No other team members online in directory.</li>}
          </ul>
        )}

        {tab === "room" && (
          <div className="voip-room">
            <p className="voip-room-desc">Start a free browser audio line and share the link with a prospect or teammate.</p>
            <Button type="button" onClick={() => void startBrowserRoom()}>Start conference line</Button>
            {roomLink && (
              <div className="voip-room-link">
                <p className="voip-room-label">Share link</p>
                <input readOnly value={roomLink} className="voip-room-input" onFocus={(e) => e.target.select()} />
              </div>
            )}
            <div ref={jitsiNode} className="voip-jitsi" hidden={!roomLink} />
          </div>
        )}

        {tab === "history" && (
          <ul className="voip-history">
            {history.map((h) => (
              <li key={h.id}>
                <div>
                  <strong>{h.name || formatPhoneDisplay(h.number)}</strong>
                  <span className="voip-history-meta">{h.method} · {new Date(h.at).toLocaleString()}</span>
                </div>
                {h.durationSec != null && <span className="voip-history-dur">{h.durationSec}s</span>}
              </li>
            ))}
            {history.length === 0 && <li className="voip-empty">No calls yet.</li>}
          </ul>
        )}

        {tab === "settings" && (
          <div className="voip-settings">
            <label className="voip-field">
              <span>Caller display name</span>
              <input value={settings.callerName} onChange={(e) => setSettings((s) => ({ ...s, callerName: e.target.value }))} />
            </label>
            <p className="voip-settings-note">
              {pstn?.enabled
                ? "PSTN line active — call any US number and receive inbound calls on this line when the app is open."
                : "For browser calling with a real phone number, add Twilio credentials to the server (.env): TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_API_KEY_SID, TWILIO_API_KEY_SECRET, TWILIO_TWIML_APP_SID, TWILIO_PHONE_NUMBER."}
            </p>
            <Button type="button" onClick={saveSettings}>Save</Button>
            {!embedded && <Link to="/phone" className="voip-full-link" onClick={() => onClose?.()}>Open full phone page</Link>}
          </div>
        )}
      </div>

      <footer className="voip-footer">
        <button type="button" className="voip-foot-btn" onClick={toggleMute} disabled={!webrtcRef.current && !jitsiRef.current && !activeCall}>
          {muted ? "Unmute" : "Mute"}
        </button>
        <button type="button" className="voip-foot-btn voip-hangup" onClick={() => void hangup()}>
          Hang up
        </button>
      </footer>
    </div>
  );
}
