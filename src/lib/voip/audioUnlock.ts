import { Device } from "@twilio/voice-sdk";

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | undefined {
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext
  );
}

function twilioAudioContext(): AudioContext | undefined {
  return (Device as unknown as { audioContext?: AudioContext }).audioContext;
}

async function resumeTwilioAudioContext(): Promise<void> {
  const ctx = twilioAudioContext();
  if (!ctx || ctx.state === "closed" || ctx.state !== "suspended") return;
  try {
    await ctx.resume();
  } catch {
    /* ignore */
  }
}

/** Unlock browser audio after a user click — Web Audio only, no HTML media elements. */
async function unlockBrowserAudioContext(): Promise<void> {
  const Ctx = audioContextCtor();
  if (!Ctx) return;

  let ctx: AudioContext | undefined;
  try {
    ctx = new Ctx();
    if (ctx.state === "suspended") await ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.01);
  } catch {
    /* best effort */
  } finally {
    if (ctx && ctx.state !== "closed") {
      try {
        await ctx.close();
      } catch {
        /* ignore */
      }
    }
  }
}

export async function unlockWebAudio(): Promise<void> {
  await unlockBrowserAudioContext();
  await resumeTwilioAudioContext();
}

export async function resumeCallAudio(): Promise<void> {
  await unlockWebAudio();
}

/** Request mic permission before Twilio connects (required for browser calls). */
export async function ensureMicrophoneAccess(): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("This browser does not support microphone access.");
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  } catch (e) {
    if (e instanceof DOMException && e.name === "NotAllowedError") {
      throw new Error("Microphone blocked — allow mic access for aminaspeace.com in your browser.");
    }
    throw new Error("Microphone unavailable — connect a mic and check browser permissions.");
  }
  stream.getTracks().forEach((t) => t.stop());
}

/** Turn off Twilio ringtones (reduces extra media-element noise in Firefox). */
export function configureTwilioDevice(tw: Device): void {
  tw.audio?.incoming(false);
  tw.audio?.outgoing(false);
  tw.audio?.disconnect(false);
}
