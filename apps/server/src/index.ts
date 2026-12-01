import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { Server } from 'socket.io';
import type { GameAction, RoomSettings } from '@bang/shared';
import { RoomManager, type RoomRecord } from './rooms.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';

const app = Fastify({ logger: false });
await app.register(cors, { origin: true, credentials: true });

const io = new Server(app.server, {
  cors: {
    origin: true,
    credentials: true,
  },
  pingInterval: 20000,
  pingTimeout: 25000,
});

function broadcastRoom(room: RoomRecord): void {
  for (const seat of room.seats) {
    if (seat && !seat.isBot && seat.socketId) {
      io.to(seat.socketId).emit('room:state', roomManager.buildViewForPlayer(room, seat.id));
    }
  }
  for (const spec of room.spectators.values()) {
    if (spec.socketId) {
      io.to(spec.socketId).emit('room:state', roomManager.buildViewForPlayer(room, null));
    }
  }
}

const roomManager = new RoomManager(broadcastRoom);

app.get('/api/health', async () => {
  return {
    ok: true,
    service: 'bang-online-server',
    rooms: roomManager.getRoomCount(),
    uptimeSec: Math.round(process.uptime()),
  };
});

app.get('/api/ice-servers', async () => {
  const iceServers: Array<Record<string, unknown>> = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];

  if (process.env.TURN_URL && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    iceServers.push({
      urls: process.env.TURN_URL,
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL,
    });
  }

  return { iceServers };
});

// Serve built React frontend in production / Render Single Web Service
const webDistPath = path.resolve(__dirname, '../../web/dist');
if (fs.existsSync(webDistPath)) {
  await app.register(fastifyStatic, {
    root: webDistPath,
    prefix: '/',
  });

  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/') || req.url.startsWith('/socket.io/')) {
      reply.code(404).send({ error: 'Not found' });
      return;
    }
    return reply.sendFile('index.html');
  });
}

type AckCallback = (res: { ok: boolean; error?: string; data?: unknown }) => void;

io.on('connection', (socket) => {
  const safeAck = (ack: AckCallback | undefined, payload: { ok: boolean; error?: string; data?: unknown }) => {
    if (typeof ack === 'function') ack(payload);
  };

  socket.on('room:create', (payload: { playerName: string; sessionToken: string }, ack?: AckCallback) => {
    try {
      const { room, playerId } = roomManager.createRoom(
        payload.playerName,
        payload.sessionToken,
        socket.id,
      );
      socket.join(room.roomCode);
      broadcastRoom(room);
      safeAck(ack, {
        ok: true,
        data: { roomCode: room.roomCode, playerId, voicePeers: Array.from(room.voicePeers) },
      });
    } catch (err) {
      safeAck(ack, { ok: false, error: (err as Error).message });
    }
  });

  socket.on(
    'room:join',
    (payload: { roomCode: string; playerName: string; sessionToken: string }, ack?: AckCallback) => {
      try {
        const { room, playerId, isSpectator } = roomManager.joinRoom(
          payload.roomCode,
          payload.playerName,
          payload.sessionToken,
          socket.id,
        );
        socket.join(room.roomCode);
        broadcastRoom(room);
        safeAck(ack, {
          ok: true,
          data: {
            roomCode: room.roomCode,
            playerId,
            isSpectator,
            voicePeers: Array.from(room.voicePeers),
          },
        });
      } catch (err) {
        safeAck(ack, { ok: false, error: (err as Error).message });
      }
    },
  );

  socket.on('room:seat', (payload: { seatIndex: number }, ack?: AckCallback) => {
    try {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) throw new Error('Bạn chưa tham gia phòng nào.');
      const room = roomManager.selectSeat(binding.roomCode, binding.playerId, payload.seatIndex);
      broadcastRoom(room);
      safeAck(ack, { ok: true });
    } catch (err) {
      safeAck(ack, { ok: false, error: (err as Error).message });
    }
  });

  socket.on('room:ready', (_payload: unknown, ack?: AckCallback) => {
    try {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) throw new Error('Bạn chưa tham gia phòng nào.');
      const room = roomManager.toggleReady(binding.roomCode, binding.playerId);
      broadcastRoom(room);
      safeAck(ack, { ok: true });
    } catch (err) {
      safeAck(ack, { ok: false, error: (err as Error).message });
    }
  });

  socket.on('room:add_bot', (payload: { seatIndex: number }, ack?: AckCallback) => {
    try {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) throw new Error('Bạn chưa tham gia phòng nào.');
      const room = roomManager.addBot(binding.roomCode, binding.playerId, payload.seatIndex);
      broadcastRoom(room);
      safeAck(ack, { ok: true });
    } catch (err) {
      safeAck(ack, { ok: false, error: (err as Error).message });
    }
  });

  socket.on('room:remove_seat', (payload: { seatIndex: number }, ack?: AckCallback) => {
    try {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) throw new Error('Bạn chưa tham gia phòng nào.');
      const room = roomManager.removeSeat(binding.roomCode, binding.playerId, payload.seatIndex);
      broadcastRoom(room);
      safeAck(ack, { ok: true });
    } catch (err) {
      safeAck(ack, { ok: false, error: (err as Error).message });
    }
  });

  socket.on('room:settings', (payload: Partial<RoomSettings>, ack?: AckCallback) => {
    try {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) throw new Error('Bạn chưa tham gia phòng nào.');
      const room = roomManager.updateSettings(binding.roomCode, binding.playerId, payload);
      broadcastRoom(room);
      safeAck(ack, { ok: true });
    } catch (err) {
      safeAck(ack, { ok: false, error: (err as Error).message });
    }
  });

  socket.on('room:start', (_payload: unknown, ack?: AckCallback) => {
    try {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) throw new Error('Bạn chưa tham gia phòng nào.');
      const room = roomManager.startGame(binding.roomCode, binding.playerId);
      broadcastRoom(room);
      safeAck(ack, { ok: true });
    } catch (err) {
      safeAck(ack, { ok: false, error: (err as Error).message });
    }
  });

  socket.on('room:back_to_lobby', (_payload: unknown, ack?: AckCallback) => {
    try {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) throw new Error('Bạn chưa tham gia phòng nào.');
      const room = roomManager.backToLobby(binding.roomCode, binding.playerId);
      broadcastRoom(room);
      safeAck(ack, { ok: true });
    } catch (err) {
      safeAck(ack, { ok: false, error: (err as Error).message });
    }
  });

  socket.on('game:action', (action: GameAction, ack?: AckCallback) => {
    try {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) throw new Error('Bạn chưa tham gia phòng nào.');
      const room = roomManager.dispatchAction(binding.roomCode, binding.playerId, action);
      broadcastRoom(room);
      safeAck(ack, { ok: true });
    } catch (err) {
      safeAck(ack, { ok: false, error: (err as Error).message });
    }
  });

  socket.on('chat:emote', (payload: { text: string }) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const room = roomManager.getRoom(binding.roomCode);
    if (!room) return;
    const seat = room.seats.find((s) => s?.id === binding.playerId);
    const name = seat?.name ?? 'Khán giả';
    io.to(room.roomCode).emit('chat:emote', {
      playerId: binding.playerId,
      name,
      text: String(payload.text).slice(0, 60),
      timestamp: Date.now(),
    });
  });

  // WebRTC Voice Chat Mesh Signaling
  socket.on('voice:join', () => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const room = roomManager.getRoom(binding.roomCode);
    if (!room) return;
    room.voicePeers.add(binding.playerId);
    socket.to(room.roomCode).emit('voice:peer_joined', {
      playerId: binding.playerId,
      voicePeers: Array.from(room.voicePeers),
    });
    socket.emit('voice:peers_list', {
      voicePeers: Array.from(room.voicePeers).filter((id) => id !== binding.playerId),
    });
  });

  socket.on('voice:leave', () => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const room = roomManager.getRoom(binding.roomCode);
    if (!room) return;
    room.voicePeers.delete(binding.playerId);
    socket.to(room.roomCode).emit('voice:peer_left', {
      playerId: binding.playerId,
      voicePeers: Array.from(room.voicePeers),
    });
  });

  socket.on('voice:signal', (payload: { toPlayerId: string; signal: unknown }) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    const room = roomManager.getRoom(binding.roomCode);
    if (!room) return;
    const targetSeat = room.seats.find((s) => s?.id === payload.toPlayerId);
    if (targetSeat?.socketId) {
      io.to(targetSeat.socketId).emit('voice:signal', {
        fromPlayerId: binding.playerId,
        signal: payload.signal,
      });
    }
  });

  socket.on('voice:speaking', (payload: { speaking: boolean }) => {
    const binding = roomManager.getSocketBinding(socket.id);
    if (!binding) return;
    socket.to(binding.roomCode).emit('voice:speaking', {
      playerId: binding.playerId,
      speaking: Boolean(payload.speaking),
    });
  });

  socket.on('disconnect', () => {
    const res = roomManager.handleDisconnect(socket.id);
    if (res) {
      io.to(res.room.roomCode).emit('voice:peer_left', {
        playerId: res.playerId,
        voicePeers: Array.from(res.room.voicePeers),
      });
      broadcastRoom(res.room);
    }
  });
});

await app.listen({ port: PORT, host: HOST });
console.log(`BANG! Online Server listening on http://${HOST}:${PORT}`);
