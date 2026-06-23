import type { VoipSignalMessage } from "./types";

type SignalPoster = (kind: string, payload: Record<string, unknown>) => Promise<void>;
type SignalPoller = (since: number) => Promise<VoipSignalMessage[]>;

export class TeamWebRtcCall {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteAudio: HTMLAudioElement | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private since = 0;
  private started = false;

  constructor(
    private readonly localUser: string,
    private readonly post: SignalPoster,
    private readonly poll: SignalPoller,
    private readonly onStatus: (status: string) => void,
    private readonly isInitiator: boolean,
  ) {}

  async start() {
    if (this.started) return;
    this.started = true;
    this.onStatus("connecting");
    this.remoteAudio = document.createElement("audio");
    this.remoteAudio.autoplay = true;

    this.pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });

    this.pc.ontrack = (ev) => {
      if (this.remoteAudio) this.remoteAudio.srcObject = ev.streams[0] ?? null;
      this.onStatus("active");
    };

    this.pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        void this.post("ice", { candidate: ev.candidate.toJSON() });
      }
    };

    this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    for (const track of this.localStream.getTracks()) {
      this.pc.addTrack(track, this.localStream);
    }

    this.pollTimer = setInterval(() => void this.tickSignals(), 800);

    if (this.isInitiator) {
      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      await this.post("offer", { sdp: offer });
      this.onStatus("ringing");
    }
  }

  private async tickSignals() {
    const msgs = await this.poll(this.since);
    for (const m of msgs) {
      this.since = Math.max(this.since, m.at);
      if (m.sender === this.localUser) continue;
      await this.handleSignal(m);
    }
  }

  private async handleSignal(m: VoipSignalMessage) {
    if (!this.pc) return;
    if (m.kind === "offer" && m.payload.sdp) {
      await this.pc.setRemoteDescription(m.payload.sdp as RTCSessionDescriptionInit);
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      await this.post("answer", { sdp: answer });
      this.onStatus("active");
    } else if (m.kind === "answer" && m.payload.sdp) {
      await this.pc.setRemoteDescription(m.payload.sdp as RTCSessionDescriptionInit);
      this.onStatus("active");
    } else if (m.kind === "ice" && m.payload.candidate) {
      try {
        await this.pc.addIceCandidate(m.payload.candidate as RTCIceCandidateInit);
      } catch {
        /* ignore late ice */
      }
    } else if (m.kind === "hangup") {
      this.onStatus("ended");
      await this.stop();
    }
  }

  async hangup() {
    await this.post("hangup", {});
    await this.stop();
    this.onStatus("ended");
  }

  setMuted(muted: boolean) {
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
  }

  async stop() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    if (this.remoteAudio) {
      this.remoteAudio.srcObject = null;
      this.remoteAudio = null;
    }
    this.pc?.close();
    this.pc = null;
    this.started = false;
  }
}
