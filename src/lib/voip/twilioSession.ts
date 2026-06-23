import { Call, Device } from "@twilio/voice-sdk";
import { fetchVoipAccessToken } from "../api";
import { configureTwilioDevice, ensureMicrophoneAccess, resumeCallAudio, unlockWebAudio } from "./audioUnlock";

type IncomingHandler = (call: Call) => void;
type StatusHandler = () => void;

let device: Device | null = null;
let identity: string | null = null;
let connectPromise: Promise<Device> | null = null;
let onUnregisteredHandler: StatusHandler | null = null;

export function setTwilioUnregisteredHandler(handler: StatusHandler | null) {
  onUnregisteredHandler = handler;
}

function wireDevice(tw: Device, onIncoming: IncomingHandler) {
  tw.removeAllListeners("incoming");
  tw.removeAllListeners("tokenWillExpire");
  tw.removeAllListeners("error");
  tw.removeAllListeners("unregistered");

  tw.on("incoming", onIncoming);
  tw.on("tokenWillExpire", async () => {
    try {
      if (!identity) return;
      const fresh = await fetchVoipAccessToken();
      await tw.updateToken(fresh.token);
    } catch {
      /* ignore */
    }
  });
  tw.on("error", (err) => {
    console.error("Twilio device error:", err);
  });
  tw.on("unregistered", () => {
    onUnregisteredHandler?.();
  });
}

async function createAndRegister(onIncoming: IncomingHandler): Promise<Device> {
  await unlockWebAudio();
  await ensureMicrophoneAccess();
  const creds = await fetchVoipAccessToken();
  identity = creds.identity;

  const tw = new Device(creds.token, {
    codecPreferences: [Call.Codec.Opus, Call.Codec.PCMU],
    closeProtection: true,
  });
  configureTwilioDevice(tw);

  wireDevice(tw, onIncoming);
  await resumeCallAudio();
  await tw.register();
  device = tw;
  return tw;
}

export function getTwilioDevice(): Device | null {
  return device;
}

export function isTwilioDeviceReady(): boolean {
  return !!device && device.state === Device.State.Registered;
}

export async function ensureTwilioDevice(onIncoming: IncomingHandler): Promise<Device> {
  if (device && device.state === Device.State.Registered) {
    wireDevice(device, onIncoming);
    await resumeCallAudio();
    return device;
  }

  if (device && device.state === Device.State.Unregistered) {
    await unlockWebAudio();
    await ensureMicrophoneAccess();
    configureTwilioDevice(device);
    wireDevice(device, onIncoming);
    await device.register();
    await resumeCallAudio();
    return device;
  }

  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    try {
      if (device) {
        device.destroy();
        device = null;
      }
      return await createAndRegister(onIncoming);
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export function destroyTwilioDevice(): void {
  connectPromise = null;
  identity = null;
  device?.destroy();
  device = null;
}
