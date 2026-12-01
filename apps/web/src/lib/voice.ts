import type { Socket } from 'socket.io-client';

export interface VoicePeerCallbacks {
  onSpeakingChange: (playerId: string, speaking: boolean) => void;
  onActivePeersChange: (peerIds: string[]) => void;
  onError: (msg: string) => void;
}

interface PeerConnectionEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  analyser?: AnalyserNode;
  makingOffer: boolean;
  ignoreOffer: boolean;
}

/**
 * Lightweight WebRTC P2P Audio Mesh for 3-8 players.
 * Uses EchoCancellation + NoiseSuppression + AutoGainControl for phone speakerphone compatibility.
 */
export class VoiceMeshManager {
  private socket: Socket;
  private myPlayerId: string | null = null;
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private peers = new Map<string, PeerConnectionEntry>();
  private peerVolumes = new Map<string, number>();
  private peerMuted = new Set<string>();
  private iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  private micEnabled = false;
  private deafened = false;
  private meterTimer: number | null = null;
  private lastLocalSpeaking = false;
  private callbacks: VoicePeerCallbacks;

  constructor(socket: Socket, callbacks: VoicePeerCallbacks) {
    this.socket = socket;
    this.callbacks = callbacks;
    this.bindSocketEvents();
    this.fetchIceServers().catch(() => {});
  }

  setMyPlayerId(id: string | null): void {
    this.myPlayerId = id;
  }

  private async fetchIceServers(): Promise<void> {
    try {
      const res = await fetch('/api/ice-servers');
      if (res.ok) {
        const data = (await res.json()) as { iceServers?: RTCIceServer[] };
        if (data.iceServers?.length) {
          this.iceServers = data.iceServers;
        }
      }
    } catch {
      // fallback to default STUN
    }
  }

  private bindSocketEvents(): void {
    this.socket.on('voice:peers_list', (data: { voicePeers: string[] }) => {
      if (!this.micEnabled) return;
      for (const peerId of data.voicePeers) {
        this.ensurePeer(peerId, true);
      }
      this.callbacks.onActivePeersChange(Array.from(this.peers.keys()));
    });

    this.socket.on('voice:peer_joined', (data: { playerId: string }) => {
      if (!this.micEnabled || data.playerId === this.myPlayerId) return;
      // Polite/impolite initiation: existing peers wait or initiate deterministically
      const shouldInitiate = (this.myPlayerId ?? '') < data.playerId;
      this.ensurePeer(data.playerId, shouldInitiate);
      this.callbacks.onActivePeersChange(Array.from(this.peers.keys()));
    });

    this.socket.on('voice:peer_left', (data: { playerId: string }) => {
      this.closePeer(data.playerId);
      this.callbacks.onSpeakingChange(data.playerId, false);
      this.callbacks.onActivePeersChange(Array.from(this.peers.keys()));
    });

    this.socket.on(
      'voice:signal',
      async (data: { fromPlayerId: string; signal: { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } }) => {
        if (!this.micEnabled) return;
        const entry = this.ensurePeer(data.fromPlayerId, false);
        const pc = entry.pc;
        const polite = (this.myPlayerId ?? '') > data.fromPlayerId;

        try {
          if (data.signal.description) {
            const desc = data.signal.description;
            const offerCollision =
              desc.type === 'offer' && (entry.makingOffer || pc.signalingState !== 'stable');
            entry.ignoreOffer = !polite && offerCollision;
            if (entry.ignoreOffer) return;

            await pc.setRemoteDescription(desc);
            if (desc.type === 'offer') {
              await pc.setLocalDescription();
              this.socket.emit('voice:signal', {
                toPlayerId: data.fromPlayerId,
                signal: { description: pc.localDescription },
              });
            }
          } else if (data.signal.candidate) {
            try {
              await pc.addIceCandidate(data.signal.candidate);
            } catch (err) {
              if (!entry.ignoreOffer) throw err;
            }
          }
        } catch (err) {
          console.warn('[Voice signal error]', err);
        }
      },
    );

    this.socket.on('voice:speaking', (data: { playerId: string; speaking: boolean }) => {
      this.callbacks.onSpeakingChange(data.playerId, data.speaking);
    });
  }

  async enableMic(): Promise<boolean> {
    if (this.micEnabled) return true;
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      this.micEnabled = true;
      this.setupLocalMeter();
      this.socket.emit('voice:join');
      return true;
    } catch {
      this.callbacks.onError(
        'Không thể truy cập Micro. Hãy cấp quyền Micro trên trình duyệt (hoặc kiểm tra HTTPS).',
      );
      return false;
    }
  }

  disableMic(): void {
    this.micEnabled = false;
    if (this.meterTimer !== null) {
      window.clearInterval(this.meterTimer);
      this.meterTimer = null;
    }
    if (this.myPlayerId) {
      this.callbacks.onSpeakingChange(this.myPlayerId, false);
      this.socket.emit('voice:speaking', { speaking: false });
    }
    this.socket.emit('voice:leave');

    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }
    this.callbacks.onActivePeersChange([]);
  }

  setDeafened(deafened: boolean): void {
    this.deafened = deafened;
    for (const [peerId, entry] of this.peers.entries()) {
      entry.audioEl.muted = deafened || this.peerMuted.has(peerId);
    }
  }

  togglePeerMute(peerId: string): boolean {
    if (this.peerMuted.has(peerId)) {
      this.peerMuted.delete(peerId);
    } else {
      this.peerMuted.add(peerId);
    }
    const entry = this.peers.get(peerId);
    if (entry) {
      entry.audioEl.muted = this.deafened || this.peerMuted.has(peerId);
    }
    return this.peerMuted.has(peerId);
  }

  isPeerMuted(peerId: string): boolean {
    return this.peerMuted.has(peerId);
  }

  setPeerVolume(peerId: string, volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.peerVolumes.set(peerId, clamped);
    const entry = this.peers.get(peerId);
    if (entry) entry.audioEl.volume = clamped;
  }

  private setupLocalMeter(): void {
    if (!this.localStream) return;
    try {
      if (!this.audioCtx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.audioCtx = new AudioCtx();
      }
      const source = this.audioCtx.createMediaStreamSource(this.localStream);
      this.localAnalyser = this.audioCtx.createAnalyser();
      this.localAnalyser.fftSize = 256;
      source.connect(this.localAnalyser);

      const dataArray = new Uint8Array(this.localAnalyser.frequencyBinCount);
      this.meterTimer = window.setInterval(() => {
        if (!this.localAnalyser || !this.micEnabled || !this.myPlayerId) return;
        this.localAnalyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = sum / dataArray.length;
        const speaking = avg > 18;
        if (speaking !== this.lastLocalSpeaking) {
          this.lastLocalSpeaking = speaking;
          this.callbacks.onSpeakingChange(this.myPlayerId, speaking);
          this.socket.emit('voice:speaking', { speaking });
        }
      }, 140);
    } catch {
      // Meter optional
    }
  }

  private ensurePeer(peerId: string, initiateOffer: boolean): PeerConnectionEntry {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');
    audioEl.volume = this.peerVolumes.get(peerId) ?? 1;
    audioEl.muted = this.deafened || this.peerMuted.has(peerId);

    const entry: PeerConnectionEntry = {
      pc,
      audioEl,
      makingOffer: false,
      ignoreOffer: false,
    };
    this.peers.set(peerId, entry);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        this.socket.emit('voice:signal', {
          toPlayerId: peerId,
          signal: { candidate },
        });
      }
    };

    pc.ontrack = (ev) => {
      const [remoteStream] = ev.streams;
      if (remoteStream) {
        audioEl.srcObject = remoteStream;
        audioEl.play().catch(() => {});
      }
    };

    if (initiateOffer) {
      pc.onnegotiationneeded = async () => {
        try {
          entry.makingOffer = true;
          await pc.setLocalDescription();
          this.socket.emit('voice:signal', {
            toPlayerId: peerId,
            signal: { description: pc.localDescription },
          });
        } catch (err) {
          console.warn('[Voice offer error]', err);
        } finally {
          entry.makingOffer = false;
        }
      };
    }

    return entry;
  }

  private closePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    entry.pc.close();
    entry.audioEl.srcObject = null;
    this.peers.delete(peerId);
  }
}
