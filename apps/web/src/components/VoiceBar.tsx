import React from 'react';
import { Mic, MicOff, Volume2, VolumeX, Headphones, PhoneOff } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const VoiceBar: React.FC = () => {
  const {
    micEnabled,
    deafened,
    soundMuted,
    myPlayerId,
    speakingPeers,
    toggleMic,
    toggleDeafen,
    toggleSoundMuted,
  } = useGameStore();

  const iAmSpeaking = myPlayerId ? Boolean(speakingPeers[myPlayerId]) : false;

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => toggleMic()}
        title={micEnabled ? 'Tắt Micro' : 'Bật Micro Voice Chat'}
        className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
          micEnabled
            ? iAmSpeaking
              ? 'bg-emerald-500 text-stone-950 ring-2 ring-emerald-300 shadow-lg shadow-emerald-500/30'
              : 'bg-emerald-700 text-white hover:bg-emerald-600'
            : 'bg-stone-800/90 text-amber-200/80 border border-amber-800/60 hover:bg-stone-700'
        }`}
      >
        {micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
        <span className="hidden sm:inline">{micEnabled ? 'Mic Bật' : 'Mic Tắt'}</span>
      </button>

      <button
        type="button"
        onClick={toggleDeafen}
        title={deafened ? 'Bật nghe Voice Chat' : 'Tắt tiếng bạn bè'}
        className={`p-1.5 rounded-full border text-xs transition cursor-pointer ${
          deafened
            ? 'bg-red-900/80 border-red-600 text-red-200'
            : 'bg-stone-800/90 border-amber-800/60 text-amber-200/80 hover:bg-stone-700'
        }`}
      >
        {deafened ? <PhoneOff className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
      </button>

      <button
        type="button"
        onClick={toggleSoundMuted}
        title={soundMuted ? 'Bật hiệu ứng âm thanh' : 'Tắt hiệu ứng âm thanh'}
        className={`p-1.5 rounded-full border text-xs transition cursor-pointer ${
          soundMuted
            ? 'bg-stone-900 border-stone-700 text-stone-500'
            : 'bg-stone-800/90 border-amber-800/60 text-amber-200/80 hover:bg-stone-700'
        }`}
      >
        {soundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
};
