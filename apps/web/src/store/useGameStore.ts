import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';
import type { GameAction, RoomSettings, RoomStateView } from '@bang/shared';
import { sfx } from '../lib/sound';
import { VoiceMeshManager } from '../lib/voice';

function getOrCreateSessionToken(): string {
  const key = 'bang_session_token';
  let token = localStorage.getItem(key);
  if (!token) {
    token =
      (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)) +
      Date.now().toString(36);
    localStorage.setItem(key, token);
  }
  return token;
}

export interface QuickEmote {
  playerId: string;
  name: string;
  text: string;
  timestamp: number;
}

interface AppState {
  connected: boolean;
  playerName: string;
  sessionToken: string;
  myPlayerId: string | null;
  room: RoomStateView | null;
  errorMsg: string | null;
  micEnabled: boolean;
  deafened: boolean;
  speakingPeers: Record<string, boolean>;
  soundMuted: boolean;
  lastEmote: QuickEmote | null;

  initSocket: () => void;
  setPlayerName: (name: string) => void;
  clearError: () => void;
  createRoom: () => Promise<void>;
  joinRoom: (code: string) => Promise<void>;
  leaveRoomLocally: () => void;
  selectSeat: (seatIndex: number) => void;
  toggleReady: () => void;
  addBot: (seatIndex: number) => void;
  removeSeat: (seatIndex: number) => void;
  updateSettings: (settings: Partial<RoomSettings>) => void;
  startGame: () => void;
  backToLobby: () => void;
  sendGameAction: (action: GameAction) => void;
  sendEmote: (text: string) => void;
  toggleMic: () => Promise<void>;
  toggleDeafen: () => void;
  toggleSoundMuted: () => void;
  togglePeerMute: (peerId: string) => boolean;
  isPeerMuted: (peerId: string) => boolean;
}

let socket: Socket | null = null;
let voiceManager: VoiceMeshManager | null = null;
let keepAliveInterval: number | null = null;

export const useGameStore = create<AppState>((set, get) => ({
  connected: false,
  playerName: localStorage.getItem('bang_player_name') || '',
  sessionToken: getOrCreateSessionToken(),
  myPlayerId: null,
  room: null,
  errorMsg: null,
  micEnabled: false,
  deafened: false,
  speakingPeers: {},
  soundMuted: false,
  lastEmote: null,

  initSocket: () => {
    if (socket) return;
    socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });

    voiceManager = new VoiceMeshManager(socket, {
      onSpeakingChange: (playerId, speaking) =>
        set((s) => ({
          speakingPeers: { ...s.speakingPeers, [playerId]: speaking },
        })),
      onActivePeersChange: () => {},
      onError: (msg) => set({ errorMsg: msg }),
    });

    socket.on('connect', () => {
      set({ connected: true });
      // Auto-rejoin saved room on reconnect
      const savedRoom = sessionStorage.getItem('bang_active_room');
      const name = get().playerName || 'Cao Bồi';
      if (savedRoom && !get().room) {
        get().joinRoom(savedRoom).catch(() => {});
      } else if (savedRoom && get().room) {
        socket?.emit(
          'room:join',
          { roomCode: savedRoom, playerName: name, sessionToken: get().sessionToken },
          (res: { ok: boolean; data?: { playerId: string } }) => {
            if (res.ok && res.data) {
              set({ myPlayerId: res.data.playerId });
              voiceManager?.setMyPlayerId(res.data.playerId);
            }
          },
        );
      }
    });

    socket.on('disconnect', () => {
      set({ connected: false });
    });

    socket.on('room:state', (roomView: RoomStateView) => {
      const prevGame = get().room?.game;
      const nextGame = roomView.game;

      if (nextGame && prevGame) {
        if (nextGame.stats.damageDealt > prevGame.stats.damageDealt) {
          sfx.playGunshot();
        } else if (nextGame.stats.healsPerformed > prevGame.stats.healsPerformed) {
          sfx.playHeal();
        } else if (nextGame.stats.cardsPlayed > prevGame.stats.cardsPlayed) {
          sfx.playCardFlip();
        }
        if (
          nextGame.currentTurnPlayerId === get().myPlayerId &&
          prevGame.currentTurnPlayerId !== get().myPlayerId
        ) {
          sfx.playTurnBell();
        }
      }

      set({ room: roomView });

      // Start Render anti-sleep keep-alive ping every 4 min while inside a room
      if (keepAliveInterval === null) {
        keepAliveInterval = window.setInterval(() => {
          fetch('/api/health').catch(() => {});
        }, 4 * 60 * 1000);
      }
    });

    socket.on('chat:emote', (emote: QuickEmote) => {
      set({ lastEmote: emote });
      setTimeout(() => {
        if (get().lastEmote?.timestamp === emote.timestamp) {
          set({ lastEmote: null });
        }
      }, 3600);
    });
  },

  setPlayerName: (name: string) => {
    localStorage.setItem('bang_player_name', name);
    set({ playerName: name });
  },

  clearError: () => set({ errorMsg: null }),

  createRoom: async () => {
    const name = get().playerName.trim() || 'Cao Bồi';
    get().setPlayerName(name);
    socket?.emit(
      'room:create',
      { playerName: name, sessionToken: get().sessionToken },
      (res: { ok: boolean; error?: string; data?: { roomCode: string; playerId: string } }) => {
        if (!res.ok || !res.data) {
          set({ errorMsg: res.error ?? 'Không thể tạo phòng.' });
          return;
        }
        sessionStorage.setItem('bang_active_room', res.data.roomCode);
        set({ myPlayerId: res.data.playerId, errorMsg: null });
        voiceManager?.setMyPlayerId(res.data.playerId);
      },
    );
  },

  joinRoom: async (code: string) => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      set({ errorMsg: 'Vui lòng nhập mã phòng.' });
      return;
    }
    const name = get().playerName.trim() || 'Cao Bồi';
    get().setPlayerName(name);
    socket?.emit(
      'room:join',
      { roomCode: cleanCode, playerName: name, sessionToken: get().sessionToken },
      (res: { ok: boolean; error?: string; data?: { roomCode: string; playerId: string } }) => {
        if (!res.ok || !res.data) {
          sessionStorage.removeItem('bang_active_room');
          set({ errorMsg: res.error ?? 'Không thể vào phòng.' });
          return;
        }
        sessionStorage.setItem('bang_active_room', res.data.roomCode);
        set({ myPlayerId: res.data.playerId, errorMsg: null });
        voiceManager?.setMyPlayerId(res.data.playerId);
      },
    );
  },

  leaveRoomLocally: () => {
    voiceManager?.disableMic();
    sessionStorage.removeItem('bang_active_room');
    if (keepAliveInterval !== null) {
      window.clearInterval(keepAliveInterval);
      keepAliveInterval = null;
    }
    window.history.replaceState({}, '', '/');
    set({ room: null, myPlayerId: null, micEnabled: false, speakingPeers: {} });
  },

  selectSeat: (seatIndex: number) => {
    socket?.emit('room:seat', { seatIndex }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok) set({ errorMsg: res.error ?? 'Không thể đổi ghế.' });
    });
  },

  toggleReady: () => {
    socket?.emit('room:ready', {}, (res: { ok: boolean; error?: string }) => {
      if (!res.ok) set({ errorMsg: res.error ?? 'Lỗi sẵn sàng.' });
    });
  },

  addBot: (seatIndex: number) => {
    socket?.emit('room:add_bot', { seatIndex }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok) set({ errorMsg: res.error ?? 'Không thể thêm Bot.' });
    });
  },

  removeSeat: (seatIndex: number) => {
    socket?.emit('room:remove_seat', { seatIndex }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok) set({ errorMsg: res.error ?? 'Không thể xóa ghế.' });
    });
  },

  updateSettings: (settings: Partial<RoomSettings>) => {
    socket?.emit('room:settings', settings, (res: { ok: boolean; error?: string }) => {
      if (!res.ok) set({ errorMsg: res.error ?? 'Không thể cập nhật cài đặt.' });
    });
  },

  startGame: () => {
    socket?.emit('room:start', {}, (res: { ok: boolean; error?: string }) => {
      if (!res.ok) set({ errorMsg: res.error ?? 'Không thể bắt đầu ván.' });
    });
  },

  backToLobby: () => {
    socket?.emit('room:back_to_lobby', {}, (res: { ok: boolean; error?: string }) => {
      if (!res.ok) set({ errorMsg: res.error ?? 'Không thể quay về sảnh chờ.' });
    });
  },

  sendGameAction: (action: GameAction) => {
    socket?.emit('game:action', action, (res: { ok: boolean; error?: string }) => {
      if (!res.ok) set({ errorMsg: res.error ?? 'Nước đi không hợp lệ.' });
    });
  },

  sendEmote: (text: string) => {
    socket?.emit('chat:emote', { text });
  },

  toggleMic: async () => {
    if (!voiceManager) return;
    if (get().micEnabled) {
      voiceManager.disableMic();
      set({ micEnabled: false });
    } else {
      const ok = await voiceManager.enableMic();
      if (ok) set({ micEnabled: true });
    }
  },

  toggleDeafen: () => {
    const next = !get().deafened;
    voiceManager?.setDeafened(next);
    set({ deafened: next });
  },

  toggleSoundMuted: () => {
    const next = !get().soundMuted;
    sfx.muted = next;
    set({ soundMuted: next });
  },

  togglePeerMute: (peerId: string) => {
    return voiceManager ? voiceManager.togglePeerMute(peerId) : false;
  },

  isPeerMuted: (peerId: string) => {
    return voiceManager ? voiceManager.isPeerMuted(peerId) : false;
  },
}));
