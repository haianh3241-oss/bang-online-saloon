import {
  applyAction,
  chooseBotAction,
  createGame,
  sanitizeStateForPlayer,
} from '@bang/engine';
import type {
  GameAction,
  GameState,
  LobbySeat,
  RoomSettings,
  RoomStateView,
} from '@bang/shared';

export interface SeatOccupant {
  id: string;
  name: string;
  sessionToken: string;
  socketId: string | null;
  isBot: boolean;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface RoomRecord {
  roomCode: string;
  hostId: string;
  status: 'lobby' | 'in_game';
  settings: RoomSettings;
  seats: Array<SeatOccupant | null>;
  spectators: Map<string, { id: string; name: string; socketId: string | null }>;
  game: GameState | null;
  voicePeers: Set<string>;
  botTimer: NodeJS.Timeout | null;
  createdAt: number;
  lastActivityAt: number;
}

const BOT_NAMES = [
  'Wyatt Bot',
  'Billy Bot',
  'Calamity Bot',
  'Doc Bot',
  'Annie Bot',
  'Butch Bot',
  'Sundance Bot',
  'Belle Bot',
];

function generateRoomCode(existing: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `BG${Date.now().toString().slice(-4)}`;
}

export class RoomManager {
  private rooms = new Map<string, RoomRecord>();
  private socketToRoom = new Map<string, { roomCode: string; playerId: string }>();
  private onBroadcast: (room: RoomRecord) => void;

  constructor(onBroadcast: (room: RoomRecord) => void) {
    this.onBroadcast = onBroadcast;
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getRoom(roomCode: string): RoomRecord | undefined {
    return this.rooms.get(roomCode.toUpperCase());
  }

  getSocketBinding(socketId: string) {
    return this.socketToRoom.get(socketId);
  }

  createRoom(
    playerName: string,
    sessionToken: string,
    socketId: string,
  ): { room: RoomRecord; playerId: string } {
    const cleanName = playerName.trim().slice(0, 20) || 'Cao Bồi';
    const roomCode = generateRoomCode(new Set(this.rooms.keys()));
    const playerId = `pl_${sessionToken.slice(0, 12)}`;

    const seats: Array<SeatOccupant | null> = Array(8).fill(null);
    seats[0] = {
      id: playerId,
      name: cleanName,
      sessionToken,
      socketId,
      isBot: false,
      ready: true,
      connected: true,
      isHost: true,
    };

    const room: RoomRecord = {
      roomCode,
      hostId: playerId,
      status: 'lobby',
      settings: {
        mode: 'base_and_dodge_city',
        turnTimerSeconds: 0,
        reactionTimerSeconds: 0,
        spectatorRevealRoles: false,
      },
      seats,
      spectators: new Map(),
      game: null,
      voicePeers: new Set(),
      botTimer: null,
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
    };

    this.rooms.set(roomCode, room);
    this.socketToRoom.set(socketId, { roomCode, playerId });
    return { room, playerId };
  }

  joinRoom(
    roomCodeInput: string,
    playerName: string,
    sessionToken: string,
    socketId: string,
  ): { room: RoomRecord; playerId: string; isSpectator: boolean } {
    const roomCode = roomCodeInput.trim().toUpperCase();
    const room = this.rooms.get(roomCode);
    if (!room) throw new Error(`Không tìm thấy phòng ${roomCode}.`);
    room.lastActivityAt = Date.now();

    const cleanName = playerName.trim().slice(0, 20) || 'Cao Bồi';

    // 1. Reconnect existing seated player by sessionToken
    const existingSeat = room.seats.find((s) => s && s.sessionToken === sessionToken);
    if (existingSeat) {
      existingSeat.socketId = socketId;
      existingSeat.connected = true;
      if (cleanName && room.status === 'lobby') {
        existingSeat.name = cleanName;
      }
      if (room.game) {
        const gp = room.game.players.find((p) => p.id === existingSeat.id);
        if (gp) gp.connected = true;
      }
      this.socketToRoom.set(socketId, { roomCode, playerId: existingSeat.id });
      return { room, playerId: existingSeat.id, isSpectator: false };
    }

    // 2. If in lobby and there's an empty seat, sit down automatically
    const playerId = `pl_${sessionToken.slice(0, 12)}`;
    if (room.status === 'lobby') {
      const emptyIdx = room.seats.findIndex((s) => s === null);
      if (emptyIdx !== -1) {
        room.seats[emptyIdx] = {
          id: playerId,
          name: cleanName,
          sessionToken,
          socketId,
          isBot: false,
          ready: false,
          connected: true,
          isHost: false,
        };
        this.socketToRoom.set(socketId, { roomCode, playerId });
        return { room, playerId, isSpectator: false };
      }
    }

    // 3. Otherwise join as spectator
    room.spectators.set(playerId, { id: playerId, name: cleanName, socketId });
    this.socketToRoom.set(socketId, { roomCode, playerId });
    return { room, playerId, isSpectator: true };
  }

  selectSeat(roomCode: string, playerId: string, targetSeatIndex: number): RoomRecord {
    const room = this.requireRoom(roomCode);
    if (room.status !== 'lobby') throw new Error('Không thể đổi ghế khi ván đấu đang diễn ra.');
    if (targetSeatIndex < 0 || targetSeatIndex >= 8) throw new Error('Số ghế không hợp lệ.');
    if (room.seats[targetSeatIndex] !== null) throw new Error('Ghế này đã có người ngồi.');

    const currentIdx = room.seats.findIndex((s) => s?.id === playerId);
    if (currentIdx !== -1) {
      const occupant = room.seats[currentIdx]!;
      room.seats[currentIdx] = null;
      room.seats[targetSeatIndex] = occupant;
    } else {
      const spec = room.spectators.get(playerId);
      if (!spec) throw new Error('Bạn không ở trong phòng này.');
      room.spectators.delete(playerId);
      room.seats[targetSeatIndex] = {
        id: spec.id,
        name: spec.name,
        sessionToken: playerId.replace('pl_', ''),
        socketId: spec.socketId,
        isBot: false,
        ready: false,
        connected: true,
        isHost: playerId === room.hostId,
      };
    }
    room.lastActivityAt = Date.now();
    return room;
  }

  toggleReady(roomCode: string, playerId: string): RoomRecord {
    const room = this.requireRoom(roomCode);
    if (room.status !== 'lobby') return room;
    const seat = room.seats.find((s) => s?.id === playerId);
    if (!seat) throw new Error('Chỉ người ngồi tại bàn mới có thể bấm Sẵn sàng.');
    seat.ready = !seat.ready;
    room.lastActivityAt = Date.now();
    return room;
  }

  addBot(roomCode: string, hostId: string, seatIndex: number): RoomRecord {
    const room = this.requireRoom(roomCode);
    this.assertHost(room, hostId);
    if (room.status !== 'lobby') throw new Error('Chỉ thêm Bot được khi đang ở bàn chờ.');
    if (seatIndex < 0 || seatIndex >= 8) throw new Error('Ghế không hợp lệ.');
    if (room.seats[seatIndex] !== null) throw new Error('Ghế đã có người ngồi.');

    const usedNames = new Set(room.seats.filter(Boolean).map((s) => s!.name));
    const botName = BOT_NAMES.find((n) => !usedNames.has(n)) ?? `Bot ${seatIndex + 1}`;
    const botId = `bot_${seatIndex + 1}_${Date.now().toString(36).slice(-4)}`;

    room.seats[seatIndex] = {
      id: botId,
      name: botName,
      sessionToken: botId,
      socketId: null,
      isBot: true,
      ready: true,
      connected: true,
      isHost: false,
    };
    room.lastActivityAt = Date.now();
    return room;
  }

  removeSeat(roomCode: string, hostId: string, seatIndex: number): RoomRecord {
    const room = this.requireRoom(roomCode);
    this.assertHost(room, hostId);
    if (room.status !== 'lobby') throw new Error('Không thể đuổi ghế khi đang chơi.');
    const target = room.seats[seatIndex];
    if (!target) return room;
    if (target.id === hostId) throw new Error('Chủ phòng không thể tự xóa chính mình.');
    room.seats[seatIndex] = null;
    room.voicePeers.delete(target.id);
    if (target.socketId) {
      this.socketToRoom.delete(target.socketId);
    }
    room.lastActivityAt = Date.now();
    return room;
  }

  updateSettings(roomCode: string, hostId: string, partial: Partial<RoomSettings>): RoomRecord {
    const room = this.requireRoom(roomCode);
    this.assertHost(room, hostId);
    if (room.status !== 'lobby') throw new Error('Chỉ đổi cài đặt khi ở sảnh chờ.');
    room.settings = { ...room.settings, ...partial };
    room.lastActivityAt = Date.now();
    return room;
  }

  startGame(roomCode: string, hostId: string): RoomRecord {
    const room = this.requireRoom(roomCode);
    this.assertHost(room, hostId);
    if (room.status !== 'lobby') throw new Error('Ván đấu đã bắt đầu.');

    const activeSeats = room.seats.filter((s): s is SeatOccupant => s !== null);
    if (activeSeats.length < 3 || activeSeats.length > 8) {
      throw new Error('Cần từ 3 đến 8 người chơi (hoặc Bot) ngồi vào bàn để chia bài.');
    }

    if (room.settings.mode === 'base_only' && activeSeats.length === 3) {
      throw new Error('Chế độ 3 người yêu cầu bật Base + Dodge City.');
    }
    if (room.settings.mode === 'base_only' && activeSeats.length === 8) {
      throw new Error('Chế độ 8 người yêu cầu bật Base + Dodge City.');
    }

    room.game = createGame({
      gameId: `${roomCode}_${Date.now()}`,
      players: activeSeats.map((s) => ({
        id: s.id,
        name: s.name,
        isBot: s.isBot,
        connected: s.connected,
      })),
      config: {
        mode: room.settings.mode,
        turnTimerSeconds: room.settings.turnTimerSeconds,
        reactionTimerSeconds: room.settings.reactionTimerSeconds,
        spectatorRevealRoles: room.settings.spectatorRevealRoles,
      },
    });
    room.status = 'in_game';
    room.lastActivityAt = Date.now();
    this.scheduleBotStep(room);
    return room;
  }

  backToLobby(roomCode: string, hostId: string): RoomRecord {
    const room = this.requireRoom(roomCode);
    this.assertHost(room, hostId);
    this.clearTimers(room);
    room.game = null;
    room.status = 'lobby';
    for (const s of room.seats) {
      if (s && !s.isBot) {
        s.ready = s.isHost;
      }
    }
    room.lastActivityAt = Date.now();
    return room;
  }

  dispatchAction(roomCode: string, playerId: string, action: GameAction): RoomRecord {
    const room = this.requireRoom(roomCode);
    if (!room.game || room.status !== 'in_game') {
      throw new Error('Ván đấu chưa bắt đầu.');
    }
    if (action.playerId !== playerId) {
      throw new Error('Không thể gửi hành động thay người chơi khác.');
    }

    room.game = applyAction(room.game, action);
    room.lastActivityAt = Date.now();
    this.scheduleBotStep(room);
    return room;
  }

  handleDisconnect(socketId: string): { room: RoomRecord; playerId: string } | null {
    const binding = this.socketToRoom.get(socketId);
    if (!binding) return null;
    this.socketToRoom.delete(socketId);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return null;

    room.voicePeers.delete(binding.playerId);

    const seat = room.seats.find((s) => s?.id === binding.playerId);
    if (seat) {
      seat.connected = false;
      seat.socketId = null;
      if (room.game) {
        const gp = room.game.players.find((p) => p.id === seat.id);
        if (gp) gp.connected = false;
      }
    } else {
      room.spectators.delete(binding.playerId);
    }

    // Transfer host if host disconnected in lobby and another connected human exists
    if (room.hostId === binding.playerId) {
      const nextHuman = room.seats.find((s) => s && !s.isBot && s.connected && s.id !== binding.playerId);
      if (nextHuman) {
        if (seat) seat.isHost = false;
        nextHuman.isHost = true;
        room.hostId = nextHuman.id;
      }
    }

    // Cleanup empty rooms with no connected humans
    const anyHumanConnected =
      room.seats.some((s) => s && !s.isBot && s.connected) || room.spectators.size > 0;
    if (!anyHumanConnected && room.status === 'lobby') {
      this.clearTimers(room);
      this.rooms.delete(room.roomCode);
      return null;
    }

    return { room, playerId: binding.playerId };
  }

  buildViewForPlayer(room: RoomRecord, viewerId: string | null): RoomStateView {
    const seats: LobbySeat[] = room.seats.map((s, seatIndex) => ({
      seatIndex,
      occupant: s
        ? {
            id: s.id,
            name: s.name,
            isBot: s.isBot,
            ready: s.ready,
            connected: s.connected,
            isHost: s.isHost,
          }
        : null,
    }));

    return {
      roomCode: room.roomCode,
      hostId: room.hostId,
      status: room.status,
      settings: { ...room.settings },
      seats,
      game: room.game
        ? sanitizeStateForPlayer(room.game, viewerId, room.settings.spectatorRevealRoles)
        : null,
    };
  }

  private scheduleBotStep(room: RoomRecord): void {
    this.clearTimers(room);
    if (!room.game || room.game.phase === 'GAME_OVER') return;

    // Check if any bot needs to act
    let pendingBotAction: GameAction | null = null;
    for (const p of room.game.players) {
      if (!p.alive || !p.isBot) continue;
      const act = chooseBotAction(room.game, p.id);
      if (act) {
        pendingBotAction = act;
        break;
      }
    }

    if (!pendingBotAction) return;

    const delayMs = room.game.phase === 'CHARACTER_DRAFT' ? 350 : 850;
    room.botTimer = setTimeout(() => {
      if (!room.game || room.game.phase === 'GAME_OVER') return;
      try {
        // Recompute fresh action in case human also drafted simultaneously
        let act: GameAction | null = null;
        for (const p of room.game.players) {
          if (!p.alive || !p.isBot) continue;
          act = chooseBotAction(room.game, p.id);
          if (act) break;
        }
        if (!act) return;
        room.game = applyAction(room.game, act);
        room.lastActivityAt = Date.now();
        this.onBroadcast(room);
        this.scheduleBotStep(room);
      } catch (err) {
        console.error(`[Bot Error in room ${room.roomCode}]`, err);
      }
    }, delayMs);
  }

  private clearTimers(room: RoomRecord): void {
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
  }

  private requireRoom(roomCode: string): RoomRecord {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) throw new Error(`Phòng ${roomCode} không tồn tại.`);
    return room;
  }

  private assertHost(room: RoomRecord, playerId: string): void {
    if (room.hostId !== playerId) {
      throw new Error('Chỉ chủ phòng mới có quyền thực hiện thao tác này.');
    }
  }
}
