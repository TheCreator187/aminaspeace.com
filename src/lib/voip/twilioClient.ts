import { Device, Call } from "@twilio/voice-sdk";
import { resumeCallAudio } from "./audioUnlock";

export async function connectPstnCall(device: Device, toNumber: string): Promise<Call> {
  await resumeCallAudio();
  return device.connect({ params: { To: toNumber } });
}
