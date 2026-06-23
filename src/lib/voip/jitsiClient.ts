type JitsiApi = {
  dispose: () => void;
  executeCommand: (cmd: string, ...args: unknown[]) => void;
  addListener: (event: string, fn: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (domain: string, options: Record<string, unknown>) => JitsiApi;
  }
}

let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.JitsiMeetExternalAPI) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://meet.jit.si/external_api.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load Jitsi"));
    document.head.appendChild(s);
  });
  return loading;
}

export async function startJitsiCall(opts: {
  container: HTMLElement;
  roomName: string;
  displayName: string;
  onHangup?: () => void;
}): Promise<JitsiApi> {
  await loadScript();
  if (!window.JitsiMeetExternalAPI) throw new Error("Jitsi unavailable");

  const api = new window.JitsiMeetExternalAPI("meet.jit.si", {
    roomName: opts.roomName,
    parentNode: opts.container,
    userInfo: { displayName: opts.displayName || "Pure Capital" },
    configOverwrite: {
      startWithAudioMuted: false,
      startWithVideoMuted: true,
      prejoinPageEnabled: false,
      disableDeepLinking: true,
      enableWelcomePage: false,
    },
    interfaceConfigOverwrite: {
      SHOW_JITSI_WATERMARK: false,
      SHOW_WATERMARK_FOR_GUESTS: false,
      MOBILE_APP_PROMO: false,
      TOOLBAR_BUTTONS: ["microphone", "hangup", "fullscreen", "tileview", "settings"],
    },
  });

  api.addListener("readyToClose", () => opts.onHangup?.());
  api.addListener("videoConferenceLeft", () => opts.onHangup?.());
  return api;
}

export function jitsiRoomName(prefix: string, user: string) {
  const slug = `${prefix}-${user}-${Date.now()}`.replace(/[^a-zA-Z0-9-_]/g, "-").slice(0, 80);
  return slug;
}
