import React, { useEffect, useState } from 'react';
import { BookOpen, Plus, Users, X } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const HomeScreen: React.FC = () => {
  const { connected, playerName, setPlayerName, createRoom, joinRoom, errorMsg, clearError } =
    useGameStore();
  const [roomCode, setRoomCode] = useState('');
  const [showRules, setShowRules] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      setRoomCode(code.toUpperCase());
    }
  }, []);

  return (
    <div className="saloon-bg h-full w-full flex flex-col items-center justify-center px-4 py-6 overflow-y-auto pt-safe pb-safe">
      <div className="w-full max-w-md bg-[#23140c]/95 border-2 border-amber-700/70 rounded-2xl p-6 shadow-2xl relative">
        <div className="flex items-center justify-between mb-2">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              connected ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-700/50' : 'bg-amber-950 text-amber-300'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            {connected ? 'Đã kết nối máy chủ' : 'Đang kết nối...'}
          </span>

          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" /> Luật nhanh
          </button>
        </div>

        <div className="text-center my-4">
          <h1 className="font-western text-4xl sm:text-5xl text-amber-400 tracking-wider drop-shadow-[0_3px_0_rgba(0,0,0,0.9)]">
            BANG!
          </h1>
          <p className="text-xs sm:text-sm text-amber-200/80 mt-1 font-medium">
            Base Game + Dodge City • 3–8 Người Chơi • Voice Chat
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-red-950/90 border border-red-600/80 text-red-100 text-xs flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={clearError} className="p-1 text-red-300 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-amber-300/90 mb-1.5">
              Tên Cao Bồi của bạn
            </label>
            <input
              type="text"
              maxLength={20}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Ví dụ: Cảnh sát trưởng..."
              className="w-full px-3.5 py-3 rounded-xl bg-stone-950/80 border border-amber-700/70 text-amber-50 placeholder-stone-500 text-base focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <button
            type="button"
            disabled={!connected}
            onClick={() => createRoom()}
            className="w-full py-3.5 rounded-xl bg-gradient-to-b from-amber-500 to-amber-700 hover:from-amber-400 hover:to-amber-600 disabled:opacity-50 text-stone-950 font-extrabold text-base shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition"
          >
            <Plus className="w-5 h-5" /> TẠO BÀN SALOON MỚI
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-amber-800/50" />
            <span className="px-3 text-[11px] uppercase tracking-wider text-amber-400/70 font-semibold">
              Hoặc vào bàn bạn bè
            </span>
            <div className="flex-grow border-t border-amber-800/50" />
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              maxLength={6}
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="MÃ PHÒNG"
              className="flex-1 min-w-0 px-3.5 py-3 rounded-xl bg-stone-950/80 border border-amber-700/70 text-amber-100 placeholder-stone-500 text-center font-mono text-base font-bold tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <button
              type="button"
              disabled={!connected || !roomCode.trim()}
              onClick={() => joinRoom(roomCode)}
              className="px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Users className="w-4 h-4" /> Vào Bàn
            </button>
          </div>
        </div>
      </div>

      {showRules && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#23140c] border-2 border-amber-600 rounded-2xl max-w-lg w-full max-h-[85dvh] overflow-y-auto p-5 text-sm text-amber-100 space-y-3">
            <div className="flex items-center justify-between border-b border-amber-800/60 pb-2">
              <h2 className="font-western text-xl text-amber-400">Luật Chơi BANG! Nhanh</h2>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="p-1.5 rounded-lg bg-stone-800 text-amber-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p>
              <strong className="text-amber-300">1. Vai trò bí mật:</strong> Chỉ <b>Sheriff</b> lật ngửa (+1 máu).
              <b> Deputy</b> bảo vệ Sheriff. <b>Outlaw</b> tìm diệt Sheriff. <b>Renegade</b> sống sót cuối cùng! (Bàn 3 người lật ngửa săn theo vòng tròn).
            </p>
            <p>
              <strong className="text-amber-300">2. Bộ 31 Nhân vật:</strong> Đầu ván mỗi người được chia riêng <b>3 nhân vật</b> để chọn 1 nhân vật phù hợp nhất.
            </p>
            <p>
              <strong className="text-amber-300">3. Vòng lượt:</strong> Rút 2 lá → Chơi bài (mỗi lượt chỉ bắn tối đa 1 lá <b>BANG!</b>, trừ khi có <i>Volcanic</i> hoặc <i>Willy the Kid</i>) → Bỏ bài về đúng số máu hiện tại.
            </p>
            <p>
              <strong className="text-amber-300">4. Dodge City:</strong> Bổ sung <b>Thẻ Xanh Lá</b> (đặt xuống chờ 1 lượt ⏳ mới kích hoạt ⚡) và các thẻ trả chi phí (+1 lá trên tay).
            </p>
            <p>
              <strong className="text-amber-300">5. Thao tác trên điện thoại:</strong> Chạm lần 1 vào lá bài để xem luật & ghế sáng màu trong tầm bắn; chạm lần 2 vào mục tiêu để ra đòn!
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
