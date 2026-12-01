import React, { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  LogOut,
  Play,
  Settings,
  UserPlus,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { VoiceBar } from './VoiceBar';

export const SeatedLobby: React.FC = () => {
  const {
    room,
    myPlayerId,
    speakingPeers,
    selectSeat,
    toggleReady,
    addBot,
    removeSeat,
    updateSettings,
    startGame,
    leaveRoomLocally,
    errorMsg,
    clearError,
  } = useGameStore();

  const [copied, setCopied] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  if (!room) return null;

  const isHost = room.hostId === myPlayerId;
  const seatedCount = room.seats.filter((s) => s.occupant !== null).length;
  const mySeat = room.seats.find((s) => s.occupant?.id === myPlayerId);
  const canStart =
    isHost &&
    seatedCount >= 3 &&
    seatedCount <= 8 &&
    !(room.settings.mode === 'base_only' && (seatedCount === 3 || seatedCount === 8));

  const copyInvite = () => {
    const url = `${window.location.origin}/?room=${room.roomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="saloon-bg h-full w-full flex flex-col justify-between px-3 py-2 pt-safe pb-safe overflow-y-auto">
      {/* Top Header */}
      <header className="flex items-center justify-between gap-2 bg-stone-950/70 border border-amber-800/50 rounded-xl px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={leaveRoomLocally}
            title="Rời bàn"
            className="p-1.5 rounded-lg bg-stone-800 text-amber-200 hover:bg-stone-700 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-amber-300/80 font-semibold">BÀN:</span>
              <span className="font-mono font-extrabold text-amber-400 tracking-widest text-sm sm:text-base">
                {room.roomCode}
              </span>
            </div>
            <p className="text-[10px] text-amber-200/70">
              {room.settings.mode === 'base_and_dodge_city'
                ? 'Base + Dodge City (3–8 người)'
                : 'Chỉ Base Game (4–7 người)'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <VoiceBar />
          <button
            type="button"
            onClick={copyInvite}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Đã Copy' : 'Mời'}</span>
          </button>
          {isHost && (
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="p-1.5 rounded-full bg-stone-800 border border-amber-700/60 text-amber-200 cursor-pointer"
              title="Cài đặt bàn"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {errorMsg && (
        <div className="mt-2 p-2.5 rounded-xl bg-red-950/90 border border-red-600 text-red-100 text-xs flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={clearError}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Seated Saloon Table (8 seats around table) */}
      <main className="flex-1 flex flex-col items-center justify-center my-2">
        <div className="felt-table w-full max-w-3xl rounded-3xl border-[6px] border-[#5c3518] p-3 sm:p-5 relative">
          <div className="text-center mb-3">
            <h2 className="font-western text-lg sm:text-2xl text-amber-300 tracking-wide">
              Bàn Rượu Saloon ({seatedCount}/8 Ghế)
            </h2>
            <p className="text-[11px] text-emerald-100/80">
              Chạm vào ghế trống để đổi chỗ ngồi • Bật Mic để trò chuyện ngay lúc chờ
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            {room.seats.map((seat) => {
              const occ = seat.occupant;
              const isMe = occ?.id === myPlayerId;
              const speaking = occ ? Boolean(speakingPeers[occ.id]) : false;

              if (!occ) {
                return (
                  <div
                    key={seat.seatIndex}
                    className="rounded-2xl border-2 border-dashed border-emerald-400/30 bg-black/25 p-2.5 flex flex-col items-center justify-center gap-1.5 min-h-[104px]"
                  >
                    <span className="text-[11px] text-emerald-200/60 font-semibold">
                      Ghế #{seat.seatIndex + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => selectSeat(seat.seatIndex)}
                      className="w-full py-1.5 px-2 rounded-lg bg-emerald-800/70 hover:bg-emerald-700 text-emerald-100 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Ngồi đây
                    </button>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => addBot(seat.seatIndex)}
                        className="w-full py-1 px-2 rounded-lg bg-amber-900/60 hover:bg-amber-800/80 text-amber-200 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Bot className="w-3 h-3" /> + Bot AI
                      </button>
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={seat.seatIndex}
                  className={`relative rounded-2xl border-2 p-2.5 flex flex-col items-center justify-between min-h-[104px] transition-all ${
                    isMe
                      ? 'bg-amber-950/75 border-amber-400 shadow-lg'
                      : 'bg-stone-900/85 border-stone-700'
                  } ${speaking ? 'ring-4 ring-emerald-400 shadow-emerald-500/40' : ''}`}
                >
                  {isHost && !isMe && (
                    <button
                      type="button"
                      onClick={() => removeSeat(seat.seatIndex)}
                      title="Gỡ khỏi ghế"
                      className="absolute top-1.5 right-1.5 p-1 rounded-full bg-stone-800 text-stone-400 hover:text-red-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}

                  <div className="flex items-center gap-1 text-[10px] text-amber-300/75 font-semibold">
                    <span>Ghế #{seat.seatIndex + 1}</span>
                    {occ.isHost && <Crown className="w-3 h-3 text-amber-400" />}
                  </div>

                  <div className="flex flex-col items-center my-1">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-base font-bold border-2 ${
                        occ.isBot
                          ? 'bg-indigo-950 border-indigo-400 text-indigo-200'
                          : 'bg-amber-800 border-amber-400 text-amber-50'
                      }`}
                    >
                      {occ.isBot ? <Bot className="w-5 h-5" /> : occ.name[0]?.toUpperCase()}
                    </div>
                    <span className="mt-1 text-xs font-bold text-amber-50 truncate max-w-[110px]">
                      {occ.name}
                      {isMe ? ' (Bạn)' : ''}
                    </span>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      !occ.connected
                        ? 'bg-red-900/80 text-red-200'
                        : occ.ready
                          ? 'bg-emerald-700/90 text-emerald-50'
                          : 'bg-stone-700 text-stone-300'
                    }`}
                  >
                    {!occ.connected ? 'Mất kết nối' : occ.ready ? 'Sẵn sàng' : 'Đang chờ'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* Bottom Action Bar */}
      <footer className="flex items-center justify-center gap-3 pb-1">
        {mySeat && !isHost && (
          <button
            type="button"
            onClick={toggleReady}
            className={`flex-1 max-w-xs py-3.5 rounded-xl font-extrabold text-sm shadow-lg cursor-pointer transition ${
              mySeat.occupant?.ready
                ? 'bg-stone-700 text-amber-100'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {mySeat.occupant?.ready ? 'Hủy Sẵn Sàng' : 'Sẵn Sàng Chơi'}
          </button>
        )}

        {isHost && (
          <button
            type="button"
            disabled={!canStart}
            onClick={startGame}
            className="flex-1 max-w-sm py-3.5 px-6 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 disabled:opacity-45 text-stone-950 font-extrabold text-base shadow-xl flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition"
          >
            <Play className="w-5 h-5 fill-current" />
            {seatedCount < 3
              ? `CHIA BÀI (Cần tối thiểu 3 người — hiện ${seatedCount})`
              : room.settings.mode === 'base_only' && (seatedCount === 3 || seatedCount === 8)
                ? 'Bàn 3 hoặc 8 người cần bật Dodge City'
                : `CHIA BÀI NGAY (${seatedCount} người)`}
          </button>
        )}
      </footer>

      {/* Host Settings Modal */}
      {showSettings && isHost && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#23140c] border-2 border-amber-600 rounded-2xl w-full max-w-md p-5 space-y-4 text-sm">
            <div className="flex items-center justify-between border-b border-amber-800/60 pb-2">
              <h3 className="font-western text-lg text-amber-400">Cài Đặt Bàn Chơi</h3>
              <button type="button" onClick={() => setShowSettings(false)} className="p-1 text-amber-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-amber-300 mb-1.5">Bộ bài & Nhân vật</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateSettings({ mode: 'base_and_dodge_city' })}
                  className={`p-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    room.settings.mode === 'base_and_dodge_city'
                      ? 'bg-amber-600 text-stone-950 border-amber-400'
                      : 'bg-stone-900 text-amber-200 border-stone-700'
                  }`}
                >
                  Base + Dodge City (3–8 người)
                </button>
                <button
                  type="button"
                  onClick={() => updateSettings({ mode: 'base_only' })}
                  className={`p-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    room.settings.mode === 'base_only'
                      ? 'bg-amber-600 text-stone-950 border-amber-400'
                      : 'bg-stone-900 text-amber-200 border-stone-700'
                  }`}
                >
                  Chỉ Base Game (4–7 người)
                </button>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-stone-900/70 border border-stone-700 cursor-pointer">
              <div>
                <div className="font-bold text-amber-100 text-xs">Người bị loại xem được vai trò ẩn</div>
                <div className="text-[11px] text-stone-400">
                  Nên TẮT khi mọi người đang bật Voice Chat chung để tránh lỡ miệng lộ bài.
                </div>
              </div>
              <input
                type="checkbox"
                checked={room.settings.spectatorRevealRoles}
                onChange={(e) => updateSettings({ spectatorRevealRoles: e.target.checked })}
                className="w-5 h-5 accent-amber-500"
              />
            </label>

            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="w-full py-2.5 rounded-xl bg-amber-600 text-stone-950 font-bold cursor-pointer"
            >
              Xong
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
