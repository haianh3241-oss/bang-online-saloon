import React, { useMemo, useState } from 'react';
import {
  CHARACTER_BY_ID,
  ROLE_METADATA,
  type CardInstance,
  type CharacterId,
  type PublicPlayerView,
} from '@bang/shared';
import {
  BookOpen,
  Eye,
  EyeOff,
  Flame,
  LogOut,
  MessageSquare,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  Sparkles,
  Swords,
  VolumeX,
  Volume2,
  X,
} from 'lucide-react';
import {
  getClientDistance,
  getClientWeaponRange,
  isClientGreenReady,
  isClientValidTarget,
  suitSymbol,
} from '../lib/distanceHelper';
import { useGameStore } from '../store/useGameStore';
import { CardVisual } from './CardVisual';
import { VoiceBar } from './VoiceBar';

const QUICK_EMOTES = [
  '🤠 Chào các cao bồi!',
  '🔫 Đừng bắn tui!',
  '🕵️ Hắn là Outlaw đó!',
  '🍺 Cứu Sheriff mau!',
  '😂 Hụt rồi nha!',
];

export const GameTable: React.FC = () => {
  const {
    room,
    myPlayerId,
    speakingPeers,
    lastEmote,
    errorMsg,
    clearError,
    sendGameAction,
    sendEmote,
    backToLobby,
    leaveRoomLocally,
    togglePeerMute,
    isPeerMuted,
  } = useGameStore();

  const game = room?.game;
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [selectedGreenId, setSelectedGreenId] = useState<string | null>(null);
  const [costCardId, setCostCardId] = useState<string | null>(null);
  const [pickingCostForCardId, setPickingCostForCardId] = useState<string | null>(null);
  const [discardSelection, setDiscardSelection] = useState<string[]>([]);
  const [kitSelection, setKitSelection] = useState<string[]>([]);
  const [abilityMode, setAbilityMode] = useState<
    null | 'sid_ketchum' | 'doc_holyday' | 'jose_delgado'
  >(null);
  const [abilityCards, setAbilityCards] = useState<string[]>([]);
  const [hideMyRole, setHideMyRole] = useState(false);
  const [inspectPlayer, setInspectPlayer] = useState<PublicPlayerView | null>(null);
  const [showLogs, setShowLogs] = useState(false);
  const [showEmotes, setShowEmotes] = useState(false);
  const [showMyCharModal, setShowMyCharModal] = useState(false);

  const me = useMemo(
    () => game?.players.find((p) => p.id === myPlayerId) ?? null,
    [game, myPlayerId],
  );

  // Rotate opponents clockwise starting after me
  const opponents = useMemo(() => {
    if (!game) return [];
    const myIdx = me ? game.players.findIndex((p) => p.id === me.id) : 0;
    const rotated: PublicPlayerView[] = [];
    for (let i = 1; i < game.players.length; i++) {
      const p = game.players[(myIdx + i) % game.players.length];
      if (!me || p.id !== me.id) rotated.push(p);
    }
    if (!me && game.players.length > 0) {
      return game.players;
    }
    return rotated;
  }, [game, me]);

  if (!room || !game) return null;

  const isHost = room.hostId === myPlayerId;
  const isMyTurn = Boolean(me && me.alive && game.currentTurnPlayerId === me.id && !game.activePrompt);
  const activePrompt = game.activePrompt;

  const activeSelectedHandCard = game.myHand.find((c) => c.id === selectedCardId) ?? null;
  const activeSelectedGreenCard =
    me?.tableCards.find((c) => c.id === selectedGreenId) ?? null;

  const myActiveChar: CharacterId | null = me?.characterId
    ? me.characterId === 'vera_custer' && me.copiedCharacterId
      ? me.copiedCharacterId
      : me.characterId
    : null;

  const handLimit = myActiveChar === 'sean_mallory' ? 10 : Math.max(0, me?.hp ?? 0);
  const discardNeeded =
    game.phase === 'PHASE_3_DISCARD' && isMyTurn
      ? Math.max(0, game.myHand.length - handLimit)
      : 0;

  // Determine if we are currently awaiting a target click on an opponent seat
  const targetingSource = (() => {
    if (!me || !isMyTurn || game.phase !== 'PHASE_2_ACTION') return null;

    if (abilityMode === 'doc_holyday' && abilityCards.length === 2) {
      return {
        label: 'Doc Holyday: Chọn mục tiêu trong tầm súng',
        req: 'weapon_range' as const,
        onTarget: (targetId: string) => {
          sendGameAction({
            type: 'USE_ABILITY',
            playerId: me.id,
            ability: 'doc_holyday',
            cardIds: abilityCards,
            targetPlayerId: targetId,
          });
          setAbilityMode(null);
          setAbilityCards([]);
        },
      };
    }

    if (activeSelectedGreenCard) {
      if (activeSelectedGreenCard.targetRequirement !== 'none') {
        return {
          label: `${activeSelectedGreenCard.name}: Chọn mục tiêu`,
          req: activeSelectedGreenCard.targetRequirement,
          onTarget: (targetId: string) => {
            sendGameAction({
              type: 'ACTIVATE_GREEN_CARD',
              playerId: me.id,
              cardId: activeSelectedGreenCard.id,
              targetPlayerId: targetId,
            });
            setSelectedGreenId(null);
          },
        };
      }
    }

    if (activeSelectedHandCard && !pickingCostForCardId) {
      const isMissedAsBang =
        activeSelectedHandCard.name === 'Missed!' && myActiveChar === 'calamity_janet';
      const req = isMissedAsBang
        ? ('weapon_range' as const)
        : activeSelectedHandCard.targetRequirement;

      if (
        activeSelectedHandCard.color === 'brown' &&
        req !== 'none' &&
        (!activeSelectedHandCard.requiresDiscardCost || costCardId)
      ) {
        return {
          label: `${activeSelectedHandCard.name}: Chạm vào ghế mục tiêu hợp lệ`,
          req,
          onTarget: (targetId: string) => {
            sendGameAction({
              type: 'PLAY_CARD',
              playerId: me.id,
              cardId: activeSelectedHandCard.id,
              targetPlayerId: targetId,
              costCardId: costCardId ?? undefined,
            });
            resetSelections();
          },
        };
      }

      if (activeSelectedHandCard.name === 'Jail') {
        return {
          label: 'Jail: Chọn người chơi để tống vào tù (trừ Sheriff)',
          req: 'any_other_not_sheriff' as const,
          onTarget: (targetId: string) => {
            sendGameAction({
              type: 'PLAY_CARD',
              playerId: me.id,
              cardId: activeSelectedHandCard.id,
              targetPlayerId: targetId,
            });
            resetSelections();
          },
        };
      }
    }

    return null;
  })();

  function resetSelections() {
    setSelectedCardId(null);
    setSelectedGreenId(null);
    setCostCardId(null);
    setPickingCostForCardId(null);
  }

  function handleHandCardTap(card: CardInstance) {
    if (!me) return;

    // Phase 3 discard selection
    if (game!.phase === 'PHASE_3_DISCARD' && isMyTurn) {
      setDiscardSelection((prev) =>
        prev.includes(card.id)
          ? prev.filter((id) => id !== card.id)
          : prev.length < discardNeeded
            ? [...prev, card.id]
            : prev,
      );
      return;
    }

    // Active ability card picking
    if (abilityMode) {
      if (abilityMode === 'jose_delgado' && card.color !== 'blue') return;
      const needed = abilityMode === 'jose_delgado' ? 1 : 2;
      setAbilityCards((prev) =>
        prev.includes(card.id)
          ? prev.filter((id) => id !== card.id)
          : prev.length < needed
            ? [...prev, card.id]
            : prev,
      );
      return;
    }

    // Picking discard cost for a costed card (Brawl, Whisky, Tequila, Springfield, Rag Time)
    if (pickingCostForCardId) {
      if (card.id === pickingCostForCardId) {
        resetSelections();
        return;
      }
      const mainCard = game!.myHand.find((c) => c.id === pickingCostForCardId);
      if (!mainCard) {
        resetSelections();
        return;
      }
      if (mainCard.targetRequirement === 'none') {
        sendGameAction({
          type: 'PLAY_CARD',
          playerId: me.id,
          cardId: mainCard.id,
          costCardId: card.id,
        });
        resetSelections();
      } else {
        setCostCardId(card.id);
        setPickingCostForCardId(null);
      }
      return;
    }

    // Toggle selection
    setSelectedGreenId(null);
    if (selectedCardId === card.id) {
      setSelectedCardId(null);
    } else {
      setSelectedCardId(card.id);
    }
  }

  function playSelectedNonTargetedCard() {
    if (!me || !activeSelectedHandCard) return;
    if (activeSelectedHandCard.requiresDiscardCost && !costCardId) {
      setPickingCostForCardId(activeSelectedHandCard.id);
      return;
    }
    sendGameAction({
      type: 'PLAY_CARD',
      playerId: me.id,
      cardId: activeSelectedHandCard.id,
      costCardId: costCardId ?? undefined,
    });
    resetSelections();
  }

  const currentTurnPlayer = game.players.find((p) => p.id === game.currentTurnPlayerId);

  return (
    <div className="saloon-bg h-full w-full flex flex-col justify-between overflow-hidden pt-safe pb-safe select-none relative">
      {/* 1. Compact Top Status Bar */}
      <header className="px-2.5 py-1.5 bg-stone-950/85 border-b border-amber-800/50 flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={leaveRoomLocally}
            className="p-1.5 rounded-lg bg-stone-800 text-amber-200 hover:bg-stone-700 cursor-pointer"
            title="Rời phòng"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
              <span className="font-mono">{room.roomCode}</span>
              <span className="text-stone-500">•</span>
              <span>Lượt {game.turnNumber}</span>
            </div>
            <div className="text-[10px] text-emerald-300/90 truncate max-w-[140px] sm:max-w-xs">
              Rút: {game.drawPileCount} | Bỏ: {game.discardPileCount}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <VoiceBar />
          <button
            type="button"
            onClick={() => setShowEmotes((v) => !v)}
            className="p-1.5 rounded-full bg-stone-800 border border-amber-800/60 text-amber-200 cursor-pointer"
            title="Câu nói nhanh"
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowLogs(true)}
            className="p-1.5 rounded-full bg-stone-800 border border-amber-800/60 text-amber-200 cursor-pointer"
            title="Nhật ký trận đấu"
          >
            <ScrollText className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Error Toast / Quick Emote Banner */}
      {errorMsg && (
        <div className="mx-3 mt-1 p-2 rounded-xl bg-red-950/95 border border-red-500 text-red-100 text-xs flex items-center justify-between z-30">
          <span>{errorMsg}</span>
          <button type="button" onClick={clearError} className="p-0.5 text-red-300">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {lastEmote && (
        <div className="mx-auto mt-1 px-3 py-1 rounded-full bg-amber-500 text-stone-950 text-xs font-extrabold shadow-lg z-30 animate-bounce">
          {lastEmote.name}: {lastEmote.text}
        </div>
      )}

      {/* 2. Opponents Arc / Horizontal Scrollable Strip on Mobile */}
      <section className="px-2 py-1.5 flex items-stretch gap-2 overflow-x-auto no-scrollbar sm:justify-center shrink-0">
        {opponents.map((opp) => {
          const isTurn = game.currentTurnPlayerId === opp.id;
          const speaking = Boolean(speakingPeers[opp.id]);
          const dist = me ? getClientDistance(game, me.id, opp.id) : 0;
          const isValid = targetingSource
            ? isClientValidTarget(game, me!.id, opp.id, targetingSource.req)
            : false;
          const dimmed = Boolean(targetingSource && !isValid);
          const charDef = opp.characterId ? CHARACTER_BY_ID[opp.characterId] : null;
          const copiedDef = opp.copiedCharacterId ? CHARACTER_BY_ID[opp.copiedCharacterId] : null;
          const range = getClientWeaponRange(game, opp);

          return (
            <button
              key={opp.id}
              type="button"
              onClick={() => {
                if (targetingSource && isValid) {
                  targetingSource.onTarget(opp.id);
                } else if (!targetingSource) {
                  setInspectPlayer(opp);
                }
              }}
              className={`relative min-w-[116px] sm:min-w-[140px] max-w-[155px] rounded-xl border-2 p-2 text-left transition-all shrink-0 cursor-pointer ${
                !opp.alive
                  ? 'bg-stone-950/60 border-stone-800 opacity-50 grayscale'
                  : isValid
                    ? 'bg-emerald-950/90 border-emerald-400 ring-2 ring-emerald-400/60 scale-[1.03]'
                    : isTurn
                      ? 'bg-amber-950/85 border-amber-400 shadow-lg'
                      : 'bg-stone-900/90 border-stone-700/80'
              } ${speaking ? 'ring-4 ring-emerald-400' : ''} ${dimmed ? 'opacity-45' : ''}`}
            >
              {/* Header: Name + Role */}
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold text-amber-50 truncate">
                  {opp.name}
                </span>
                {opp.role && (
                  <span
                    className="px-1 py-0.2 rounded text-[9px] font-black uppercase text-stone-950 shrink-0"
                    style={{ backgroundColor: ROLE_METADATA[opp.role].colorClass }}
                  >
                    {opp.role === 'sheriff' ? '★' : opp.role.slice(0, 3)}
                  </span>
                )}
              </div>

              {/* Character & Distance */}
              <div className="flex items-center justify-between text-[10px] text-amber-200/80 mt-0.5">
                <span className="truncate">
                  {charDef ? charDef.name : 'Đang chọn...'}
                  {copiedDef ? ` (${copiedDef.name})` : ''}
                </span>
                {me && opp.alive && (
                  <span className="ml-1 text-[9px] font-bold px-1 rounded bg-stone-800 text-amber-300 shrink-0">
                    KC:{dist}
                  </span>
                )}
              </div>

              {/* HP Bullets + Hand + Gun */}
              <div className="flex items-center justify-between mt-1.5 text-[10px]">
                <div className="flex items-center gap-0.5" title={`Máu: ${opp.hp}/${opp.maxHp}`}>
                  {opp.alive ? (
                    Array.from({ length: Math.max(0, opp.maxHp) }).map((_, i) => (
                      <span
                        key={i}
                        className={`w-2 h-2.5 rounded-full ${
                          i < opp.hp ? 'bg-red-500 shadow-[0_0_4px_#ef4444]' : 'bg-stone-700'
                        }`}
                      />
                    ))
                  ) : (
                    <span className="text-red-400 font-bold text-[10px]">💀 Đã loại</span>
                  )}
                </div>

                {opp.alive && (
                  <div className="flex items-center gap-1 text-amber-200/90 font-bold">
                    <span>🃏{opp.handCount}</span>
                    {range > 1 && <span className="text-sky-300">🎯{range}</span>}
                  </div>
                )}
              </div>

              {/* Compact Table Cards Strip */}
              {opp.tableCards.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {opp.tableCards.map((tc) => (
                    <span
                      key={tc.id}
                      className={`px-1 py-0.2 rounded text-[9px] font-bold truncate max-w-[68px] ${
                        tc.color === 'green'
                          ? isClientGreenReady(game, opp, tc)
                            ? 'bg-emerald-700 text-white'
                            : 'bg-amber-800 text-amber-100'
                          : tc.name === 'Jail' || tc.name === 'Dynamite'
                            ? 'bg-red-800 text-red-100'
                            : 'bg-blue-800 text-blue-100'
                      }`}
                    >
                      {tc.name}
                    </span>
                  ))}
                </div>
              )}

              {isValid && (
                <div className="mt-1 text-center text-[9px] font-extrabold text-emerald-300 bg-emerald-950/90 rounded py-0.5">
                  Chạm để chọn
                </div>
              )}
            </button>
          );
        })}
      </section>

      {/* 3. Center Felt Action Zone */}
      <main className="flex-1 min-h-0 px-2.5 py-1 flex flex-col items-center justify-center overflow-y-auto">
        <div className="felt-table w-full max-w-2xl rounded-2xl border-4 border-[#5c3518] p-3 flex flex-col items-center justify-center gap-2 relative">
          {/* Last Draw! Banner or Top Discard */}
          <div className="w-full flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              {game.topDiscardCard ? (
                <div className="flex items-center gap-1.5 bg-stone-950/70 px-2 py-1 rounded-lg border border-amber-800/50">
                  <span className="text-[10px] text-stone-400">Bỏ gần nhất:</span>
                  <span className="font-bold text-amber-200">
                    {game.topDiscardCard.name} {game.topDiscardCard.rank}
                    {suitSymbol(game.topDiscardCard.suit)}
                  </span>
                </div>
              ) : (
                <span className="text-[11px] text-emerald-200/70">Chưa có bài bỏ</span>
              )}
            </div>

            {game.lastDrawCheck && (
              <div
                className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                  game.lastDrawCheck.success
                    ? 'bg-emerald-950/85 border-emerald-500 text-emerald-200'
                    : 'bg-red-950/85 border-red-500 text-red-200'
                }`}
              >
                Draw! ({game.lastDrawCheck.reason}): {game.lastDrawCheck.card.rank}
                {suitSymbol(game.lastDrawCheck.card.suit)}
              </div>
            )}
          </div>

          {/* Turn / Prompt Status Banner */}
          {targetingSource ? (
            <div className="w-full p-2.5 rounded-xl bg-emerald-900/90 border border-emerald-400 flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-emerald-50">{targetingSource.label}</span>
              <button
                type="button"
                onClick={resetSelections}
                className="px-2.5 py-1 rounded-lg bg-stone-900 text-amber-200 text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
            </div>
          ) : pickingCostForCardId ? (
            <div className="w-full p-2.5 rounded-xl bg-amber-900/90 border border-amber-400 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-amber-50">
                Chọn 1 lá bài khác trên tay làm chi phí bỏ kèm!
              </span>
              <button
                type="button"
                onClick={resetSelections}
                className="px-2.5 py-1 rounded-lg bg-stone-900 text-amber-200 text-xs font-bold"
              >
                Hủy
              </button>
            </div>
          ) : abilityMode ? (
            <div className="w-full p-2.5 rounded-xl bg-indigo-950/90 border border-indigo-400 flex items-center justify-between gap-2">
              <div className="text-xs text-indigo-100 font-bold">
                {abilityMode === 'sid_ketchum' &&
                  `Sid Ketchum: Chọn 2 lá bỏ để hồi 1 máu (${abilityCards.length}/2)`}
                {abilityMode === 'doc_holyday' &&
                  `Doc Holyday: Chọn 2 lá (${abilityCards.length}/2) rồi chạm mục tiêu trong tầm`}
                {abilityMode === 'jose_delgado' &&
                  `José Delgado: Chọn 1 thẻ Xanh dương trên tay (${abilityCards.length}/1)`}
              </div>
              <div className="flex gap-1.5">
                {abilityMode === 'sid_ketchum' && abilityCards.length === 2 && me && (
                  <button
                    type="button"
                    onClick={() => {
                      sendGameAction({
                        type: 'USE_ABILITY',
                        playerId: me.id,
                        ability: 'sid_ketchum',
                        cardIds: abilityCards,
                      });
                      setAbilityMode(null);
                      setAbilityCards([]);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-stone-950 text-xs font-extrabold cursor-pointer"
                  >
                    Hồi 1 máu
                  </button>
                )}
                {abilityMode === 'jose_delgado' && abilityCards.length === 1 && me && (
                  <button
                    type="button"
                    onClick={() => {
                      sendGameAction({
                        type: 'USE_ABILITY',
                        playerId: me.id,
                        ability: 'jose_delgado',
                        cardIds: abilityCards,
                      });
                      setAbilityMode(null);
                      setAbilityCards([]);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-stone-950 text-xs font-extrabold cursor-pointer"
                  >
                    Rút 2 lá
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setAbilityMode(null);
                    setAbilityCards([]);
                  }}
                  className="px-2 py-1 rounded-lg bg-stone-900 text-amber-200 text-xs font-bold cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            </div>
          ) : activeSelectedHandCard ? (
            /* Selected Card Preview & Single-Tap Confirm */
            <div className="w-full p-2.5 rounded-xl bg-stone-950/90 border border-amber-500/80 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-amber-300 text-xs">
                    {activeSelectedHandCard.name}
                  </span>
                  <span className="text-[11px] text-stone-300">
                    ({activeSelectedHandCard.rank}
                    {suitSymbol(activeSelectedHandCard.suit)})
                  </span>
                </div>
                <p className="text-[11px] text-amber-100/90 leading-snug mt-0.5">
                  {activeSelectedHandCard.descriptionVi}
                </p>
              </div>

              {isMyTurn && game.phase === 'PHASE_2_ACTION' && (
                <div className="flex flex-col gap-1 shrink-0">
                  {(activeSelectedHandCard.color !== 'brown' ||
                    (activeSelectedHandCard.targetRequirement === 'none' &&
                      activeSelectedHandCard.name !== 'Missed!' &&
                      activeSelectedHandCard.name !== 'Dodge')) &&
                    activeSelectedHandCard.name !== 'Jail' && (
                      <button
                        type="button"
                        onClick={playSelectedNonTargetedCard}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-extrabold cursor-pointer"
                      >
                        {activeSelectedHandCard.color === 'brown'
                          ? activeSelectedHandCard.requiresDiscardCost
                            ? 'Chọn +1 lá'
                            : 'Đánh bài'
                          : activeSelectedHandCard.color === 'blue'
                            ? 'Trang bị'
                            : 'Đặt chờ ⏳'}
                      </button>
                    )}

                  {activeSelectedHandCard.name === 'Tequila' &&
                    costCardId && (
                      <button
                        type="button"
                        onClick={() => {
                          sendGameAction({
                            type: 'PLAY_CARD',
                            playerId: me!.id,
                            cardId: activeSelectedHandCard.id,
                            targetPlayerId: me!.id,
                            costCardId,
                          });
                          resetSelections();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 text-stone-950 text-xs font-extrabold cursor-pointer"
                      >
                        Tự hồi máu
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={resetSelections}
                    className="px-2 py-1 rounded-lg bg-stone-800 text-stone-300 text-[11px] font-semibold cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              )}
            </div>
          ) : activeSelectedGreenCard ? (
            <div className="w-full p-2.5 rounded-xl bg-emerald-950/90 border border-emerald-500 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-extrabold text-emerald-300 text-xs">
                  {activeSelectedGreenCard.name}
                </div>
                <p className="text-[11px] text-emerald-100/90 mt-0.5">
                  {activeSelectedGreenCard.descriptionVi}
                </p>
              </div>
              <div className="flex gap-1.5 shrink-0">
                {isMyTurn &&
                  me &&
                  isClientGreenReady(game, me, activeSelectedGreenCard) &&
                  !activeSelectedGreenCard.hasMissedSymbol &&
                  activeSelectedGreenCard.targetRequirement === 'none' && (
                    <button
                      type="button"
                      onClick={() => {
                        sendGameAction({
                          type: 'ACTIVATE_GREEN_CARD',
                          playerId: me.id,
                          cardId: activeSelectedGreenCard.id,
                        });
                        setSelectedGreenId(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-stone-950 text-xs font-extrabold cursor-pointer"
                    >
                      Kích hoạt ⚡
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setSelectedGreenId(null)}
                  className="px-2 py-1 rounded-lg bg-stone-800 text-stone-200 text-xs"
                >
                  Đóng
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center py-1">
              {game.phase === 'PHASE_3_DISCARD' && isMyTurn && me ? (
                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-xs font-bold text-amber-300">
                    Chạm vào {discardNeeded} lá trên tay để bỏ bớt ({discardSelection.length}/{discardNeeded})
                  </span>
                  <button
                    type="button"
                    disabled={discardSelection.length !== discardNeeded}
                    onClick={() => {
                      sendGameAction({
                        type: 'DISCARD_END_TURN',
                        playerId: me.id,
                        cardIds: discardSelection,
                      });
                      setDiscardSelection([]);
                    }}
                    className="px-4 py-1.5 rounded-lg bg-amber-500 disabled:opacity-40 text-stone-950 font-extrabold text-xs cursor-pointer"
                  >
                    Xác nhận bỏ bài & Qua lượt
                  </button>
                </div>
              ) : (
                <p className="text-xs text-emerald-100/90 font-medium">
                  {game.phase === 'CHARACTER_DRAFT'
                    ? 'Đang chọn nhân vật khởi đầu...'
                    : isMyTurn
                      ? 'ĐẾN LƯỢT BẠN! Chạm lá bài trên tay để xem tầm bắn & đánh bài.'
                      : activePrompt
                        ? 'Đang chờ người chơi phản ứng...'
                        : `Đang đến lượt của ${currentTurnPlayer?.name ?? '...'}`}
                </p>
              )}
            </div>
          )}

          {/* Last 2 Combat Logs Inline */}
          <div className="w-full space-y-0.5 text-[11px] text-amber-100/80 border-t border-emerald-500/20 pt-1.5">
            {game.logs.slice(-2).map((log) => (
              <div key={log.id} className="truncate">
                • {log.messageVi}
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* 4. My Character, Equipment & Hand Area (Bottom) */}
      {me && (
        <footer className="bg-stone-950/92 border-t border-amber-800/60 px-2.5 pt-2 pb-1.5 shrink-0 z-20 space-y-1.5">
          {/* Row 1: My Role + Character + Ability + End Turn */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {game.myRole && (
                <button
                  type="button"
                  onClick={() => setHideMyRole((v) => !v)}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black uppercase text-stone-950 shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: hideMyRole
                      ? '#57534e'
                      : ROLE_METADATA[game.myRole].colorClass,
                    color: hideMyRole ? '#e7e5e4' : '#0c0a09',
                  }}
                  title="Chạm để ẩn/hiện vai trò bí mật"
                >
                  {hideMyRole ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span>{hideMyRole ? 'Ẩn vai' : game.myRole}</span>
                </button>
              )}

              {me.characterId && (
                <button
                  type="button"
                  onClick={() => setShowMyCharModal(true)}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-950/90 border border-amber-700/70 text-amber-200 text-[11px] font-bold truncate cursor-pointer"
                >
                  <BookOpen className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {CHARACTER_BY_ID[me.characterId].name}
                    {me.copiedCharacterId ? ` → ${CHARACTER_BY_ID[me.copiedCharacterId].name}` : ''}
                  </span>
                </button>
              )}

              {/* Active HP Bullets */}
              <div className="flex items-center gap-0.5 ml-1">
                {Array.from({ length: Math.max(0, me.maxHp) }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-2 h-3 rounded-full ${
                      i < me.hp ? 'bg-red-500 shadow-[0_0_5px_#ef4444]' : 'bg-stone-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Active Character Skill Shortcut */}
              {isMyTurn && game.phase === 'PHASE_2_ACTION' && (
                <>
                  {myActiveChar === 'sid_ketchum' && me.hp < me.maxHp && game.myHand.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAbilityMode('sid_ketchum');
                        setAbilityCards([]);
                      }}
                      className="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      +Máu (2 lá)
                    </button>
                  )}
                  {myActiveChar === 'chuck_wengam' && me.hp > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        sendGameAction({
                          type: 'USE_ABILITY',
                          playerId: me.id,
                          ability: 'chuck_wengam',
                        })
                      }
                      className="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      -1 Máu/+2 lá
                    </button>
                  )}
                  {myActiveChar === 'doc_holyday' &&
                    !me.docHolydayUsedThisTurn &&
                    game.myHand.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAbilityMode('doc_holyday');
                          setAbilityCards([]);
                        }}
                        className="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Doc BANG!
                      </button>
                    )}
                  {myActiveChar === 'jose_delgado' &&
                    me.joseDelgadoUsesThisTurn < 2 &&
                    game.myHand.some((c) => c.color === 'blue') && (
                      <button
                        type="button"
                        onClick={() => {
                          setAbilityMode('jose_delgado');
                          setAbilityCards([]);
                        }}
                        className="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Đổi Xanh+2
                      </button>
                    )}
                </>
              )}

              {isMyTurn && game.phase === 'PHASE_2_ACTION' && (
                <button
                  type="button"
                  onClick={() => {
                    resetSelections();
                    sendGameAction({ type: 'END_TURN', playerId: me.id });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-extrabold text-xs cursor-pointer"
                >
                  Qua lượt
                </button>
              )}
            </div>
          </div>

          {/* Row 2: My Table Cards (Weapons, Blue, Green) */}
          {me.tableCards.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <span className="text-[10px] text-amber-300/70 font-bold shrink-0">Trên bàn:</span>
              {me.tableCards.map((tc) => (
                <CardVisual
                  key={tc.id}
                  card={tc}
                  size="xs"
                  selected={selectedGreenId === tc.id}
                  isGreenReady={tc.color === 'green' ? isClientGreenReady(game, me, tc) : undefined}
                  onClick={() => {
                    setSelectedCardId(null);
                    setSelectedGreenId((prev) => (prev === tc.id ? null : tc.id));
                  }}
                />
              ))}
            </div>
          )}

          {/* Row 3: My Hand (Scrollable fan on mobile) */}
          <div className="flex items-end gap-1.5 overflow-x-auto no-scrollbar pt-3 pb-0.5">
            {game.myHand.length === 0 ? (
              <div className="w-full text-center py-4 text-xs text-stone-400">
                Trên tay không còn lá bài nào
              </div>
            ) : (
              game.myHand.map((card) => {
                const isSel =
                  selectedCardId === card.id ||
                  discardSelection.includes(card.id) ||
                  abilityCards.includes(card.id) ||
                  costCardId === card.id;
                return (
                  <CardVisual
                    key={card.id}
                    card={card}
                    size="md"
                    selected={isSel}
                    onClick={() => handleHandCardTap(card)}
                  />
                );
              })
            )}
          </div>
        </footer>
      )}

      {/* ==================== INTERACTIVE PROMPT MODALS ==================== */}

      {/* A. Character Draft (3 unique choices) */}
      {game.phase === 'CHARACTER_DRAFT' && me && game.myCharacterChoices.length > 0 && (
        <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-3">
          <div className="bg-[#23140c] border-2 border-amber-500 rounded-2xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto p-4 space-y-3">
            <div className="text-center">
              <h2 className="font-western text-xl text-amber-400">Chọn Nhân Vật Của Bạn</h2>
              {game.myRole && (
                <div className="mt-1.5 inline-block px-3 py-1 rounded-xl bg-stone-900 border border-amber-700/70 text-xs">
                  Vai trò bí mật:{' '}
                  <strong style={{ color: ROLE_METADATA[game.myRole].colorClass }}>
                    {ROLE_METADATA[game.myRole].nameVi}
                  </strong>
                  <p className="text-[11px] text-amber-100/80 mt-0.5">
                    {ROLE_METADATA[game.myRole].goalVi}
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {game.myCharacterChoices.map((cId) => {
                const def = CHARACTER_BY_ID[cId];
                const hpTotal = def.maxHp + (game.myRole === 'sheriff' ? 1 : 0);
                return (
                  <button
                    key={cId}
                    type="button"
                    onClick={() =>
                      sendGameAction({
                        type: 'SELECT_CHARACTER',
                        playerId: me.id,
                        characterId: cId,
                      })
                    }
                    className="parchment-card text-stone-900 border-2 border-amber-700 rounded-xl p-3 text-left flex flex-col justify-between gap-2 hover:ring-4 hover:ring-amber-400 active:scale-[0.98] transition cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-western text-base text-stone-950">{def.name}</span>
                        <span className="text-xs font-extrabold text-red-700">❤️ {hpTotal}</span>
                      </div>
                      <p className="text-xs text-stone-800 mt-1.5 leading-snug">
                        {def.descriptionVi}
                      </p>
                    </div>
                    <span className="text-center py-1.5 rounded-lg bg-amber-700 text-white text-xs font-bold">
                      Chọn {def.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* B. Respond to Attack (BANG!, Gatling, Howitzer, Punch, Knife...) */}
      {activePrompt?.type === 'RESPOND_TO_ATTACK' && activePrompt.targetId === myPlayerId && me && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-end sm:items-center justify-center p-3">
          <div className="bg-[#26120c] border-2 border-red-500 rounded-2xl max-w-lg w-full p-4 space-y-3 shadow-2xl">
            <div className="flex items-center gap-2 text-red-400">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <div>
                <h3 className="font-extrabold text-base">
                  Bạn bị tấn công bởi {activePrompt.sourceCardName}!
                </h3>
                <p className="text-xs text-amber-200">
                  Cần thêm <b>{activePrompt.missedNeeded}</b> lá né (Missed!) để thoát sát thương.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {activePrompt.canUseBarrel && !activePrompt.barrelUsed && (
                <button
                  type="button"
                  onClick={() =>
                    sendGameAction({ type: 'RESPOND_ATTACK', playerId: me.id, action: 'use_barrel' })
                  }
                  className="px-3 py-2 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  🛢️ Lật Barrel (Draw ♥)
                </button>
              )}

              {activePrompt.canUseJourdonnais && !activePrompt.jourdonnaisUsed && (
                <button
                  type="button"
                  onClick={() =>
                    sendGameAction({
                      type: 'RESPOND_ATTACK',
                      playerId: me.id,
                      action: 'use_jourdonnais',
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  🤠 Năng lực Jourdonnais
                </button>
              )}
            </div>

            {/* Ready Green defense cards */}
            {me.tableCards.some((c) => c.hasMissedSymbol && isClientGreenReady(game, me, c)) && (
              <div>
                <div className="text-[11px] font-bold text-emerald-300 mb-1">
                  Thẻ Xanh lá phòng thủ trên bàn:
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {me.tableCards
                    .filter((c) => c.hasMissedSymbol && isClientGreenReady(game, me, c))
                    .map((c) => (
                      <CardVisual
                        key={c.id}
                        card={c}
                        size="sm"
                        onClick={() =>
                          sendGameAction({
                            type: 'RESPOND_ATTACK',
                            playerId: me.id,
                            action: 'use_green',
                            cardId: c.id,
                          })
                        }
                      />
                    ))}
                </div>
              </div>
            )}

            {/* Eligible Hand Defense Cards */}
            <div>
              <div className="text-[11px] font-bold text-amber-300 mb-1">
                Dùng bài trên tay để né:
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {game.myHand
                  .filter(
                    (c) =>
                      c.name === 'Missed!' ||
                      c.name === 'Dodge' ||
                      (c.name === 'BANG!' && myActiveChar === 'calamity_janet') ||
                      myActiveChar === 'elena_fuente',
                  )
                  .map((c) => (
                    <CardVisual
                      key={c.id}
                      card={c}
                      size="sm"
                      onClick={() =>
                        sendGameAction({
                          type: 'RESPOND_ATTACK',
                          playerId: me.id,
                          action: 'play_card',
                          cardId: c.id,
                        })
                      }
                    />
                  ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                sendGameAction({ type: 'RESPOND_ATTACK', playerId: me.id, action: 'take_hit' })
              }
              className="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-600 text-white font-extrabold text-sm cursor-pointer"
            >
              Chịu mất 1 máu
            </button>
          </div>
        </div>
      )}

      {/* C. Dying Save (Beer out of turn!) */}
      {activePrompt?.type === 'DYING_SAVE' && activePrompt.playerId === myPlayerId && me && (
        <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-[#2b100c] border-2 border-red-500 rounded-2xl max-w-md w-full p-5 space-y-3 text-center">
            <Flame className="w-10 h-10 text-red-500 mx-auto animate-pulse" />
            <h3 className="font-western text-xl text-red-400">Hấp Hối! (HP: {me.hp})</h3>
            <p className="text-xs text-amber-100">
              Bạn sắp bị loại khỏi ván! Hãy uống <b>Beer</b> ngay để hồi sinh về ≥ 1 máu.
            </p>
            <div className="flex justify-center gap-2 flex-wrap">
              {game.myHand
                .filter((c) => c.name === 'Beer')
                .map((beer) => (
                  <CardVisual
                    key={beer.id}
                    card={beer}
                    size="md"
                    onClick={() =>
                      sendGameAction({
                        type: 'RESPOND_DYING',
                        playerId: me.id,
                        action: 'play_beer',
                        cardId: beer.id,
                      })
                    }
                  />
                ))}
            </div>
            <button
              type="button"
              onClick={() =>
                sendGameAction({
                  type: 'RESPOND_DYING',
                  playerId: me.id,
                  action: 'accept_death',
                })
              }
              className="w-full py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold text-xs cursor-pointer"
            >
              Chấp nhận bị loại
            </button>
          </div>
        </div>
      )}

      {/* D. Duel & Indians! */}
      {(activePrompt?.type === 'RESPOND_TO_DUEL' || activePrompt?.type === 'RESPOND_TO_INDIANS') &&
        ((activePrompt.type === 'RESPOND_TO_DUEL' && activePrompt.currentResponderId === myPlayerId) ||
          (activePrompt.type === 'RESPOND_TO_INDIANS' && activePrompt.targetId === myPlayerId)) &&
        me && (
          <div className="fixed inset-0 z-40 bg-black/80 flex items-end sm:items-center justify-center p-3">
            <div className="bg-[#23140c] border-2 border-amber-500 rounded-2xl max-w-md w-full p-4 space-y-3">
              <div className="flex items-center gap-2 text-amber-300">
                <Swords className="w-6 h-6" />
                <h3 className="font-extrabold text-base">
                  {activePrompt.type === 'RESPOND_TO_DUEL'
                    ? 'Đấu Súng Duel! Bỏ 1 lá BANG!'
                    : 'Indians! Bỏ 1 lá BANG! hoặc mất 1 máu'}
                </h3>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {game.myHand
                  .filter(
                    (c) =>
                      c.name === 'BANG!' ||
                      (c.name === 'Missed!' && myActiveChar === 'calamity_janet'),
                  )
                  .map((c) => (
                    <CardVisual
                      key={c.id}
                      card={c}
                      size="sm"
                      onClick={() =>
                        sendGameAction(
                          activePrompt.type === 'RESPOND_TO_DUEL'
                            ? {
                                type: 'RESPOND_DUEL',
                                playerId: me.id,
                                action: 'play_bang',
                                cardId: c.id,
                              }
                            : {
                                type: 'RESPOND_INDIANS',
                                playerId: me.id,
                                action: 'play_bang',
                                cardId: c.id,
                              },
                        )
                      }
                    />
                  ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  sendGameAction(
                    activePrompt.type === 'RESPOND_TO_DUEL'
                      ? { type: 'RESPOND_DUEL', playerId: me.id, action: 'forfeit' }
                      : { type: 'RESPOND_INDIANS', playerId: me.id, action: 'take_hit' },
                  )
                }
                className="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-600 text-white font-extrabold text-sm cursor-pointer"
              >
                Chịu mất 1 máu
              </button>
            </div>
          </div>
        )}

      {/* E. Brawl Discard */}
      {activePrompt?.type === 'RESPOND_TO_BRAWL' && activePrompt.targetId === myPlayerId && me && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#23140c] border-2 border-amber-500 rounded-2xl max-w-lg w-full p-4 space-y-3">
            <h3 className="font-extrabold text-base text-amber-300">
              Brawl! Hãy chọn 1 lá bài (trên tay hoặc trước mặt) để bỏ:
            </h3>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {game.myHand.map((c) => (
                <CardVisual
                  key={c.id}
                  card={c}
                  size="sm"
                  onClick={() =>
                    sendGameAction({
                      type: 'RESPOND_BRAWL',
                      playerId: me.id,
                      from: 'hand',
                      cardId: c.id,
                    })
                  }
                />
              ))}
              {me.tableCards.map((c) => (
                <CardVisual
                  key={c.id}
                  card={c}
                  size="sm"
                  onClick={() =>
                    sendGameAction({
                      type: 'RESPOND_BRAWL',
                      playerId: me.id,
                      from: 'table',
                      cardId: c.id,
                    })
                  }
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* F. General Store Draft */}
      {activePrompt?.type === 'DRAFT_GENERAL_STORE' && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#23140c] border-2 border-amber-500 rounded-2xl max-w-xl w-full p-4 space-y-3">
            <h3 className="font-western text-lg text-amber-400 text-center">
              General Store —{' '}
              {activePrompt.playerId === myPlayerId
                ? 'Hãy chọn 1 lá cho bạn!'
                : `Đang chờ ${game.players.find((p) => p.id === activePrompt.playerId)?.name} chọn...`}
            </h3>
            <div className="flex flex-wrap justify-center gap-2">
              {activePrompt.revealedCards.map((c) => (
                <CardVisual
                  key={c.id}
                  card={c}
                  size="md"
                  disabled={activePrompt.playerId !== myPlayerId}
                  onClick={() =>
                    me &&
                    sendGameAction({
                      type: 'PICK_GENERAL_STORE',
                      playerId: me.id,
                      cardId: c.id,
                    })
                  }
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* G. Select Target Card (Panic! / Cat Balou / Rag Time / Conestoga / Can Can) */}
      {activePrompt?.type === 'SELECT_TARGET_CARD' && activePrompt.actorId === myPlayerId && me && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#23140c] border-2 border-amber-500 rounded-2xl max-w-lg w-full p-4 space-y-3">
            {(() => {
              const target = game.players.find((p) => p.id === activePrompt.targetId);
              if (!target) return null;
              return (
                <>
                  <h3 className="font-extrabold text-base text-amber-300">
                    {activePrompt.sourceCardName}: Chọn lá để{' '}
                    {activePrompt.effect === 'steal' ? 'LẤY' : 'ÉP BỎ'} từ {target.name}
                  </h3>
                  {target.handCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        sendGameAction({
                          type: 'PICK_TARGET_CARD',
                          playerId: me.id,
                          from: 'hand',
                        })
                      }
                      className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-stone-950 font-extrabold text-sm cursor-pointer"
                    >
                      🃏 Chọn ngẫu nhiên 1 lá trên tay ({target.handCount} lá)
                    </button>
                  )}
                  {target.tableCards.length > 0 && (
                    <div>
                      <div className="text-xs text-amber-200 mb-1.5">Hoặc chọn bài trước mặt:</div>
                      <div className="flex flex-wrap gap-2">
                        {target.tableCards.map((c) => (
                          <CardVisual
                            key={c.id}
                            card={c}
                            size="sm"
                            onClick={() =>
                              sendGameAction({
                                type: 'PICK_TARGET_CARD',
                                playerId: me.id,
                                from: 'table',
                                cardId: c.id,
                              })
                            }
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* H. Kit Carlson Pick 2 of 3 */}
      {activePrompt?.type === 'KIT_CARLSON_PICK' &&
        activePrompt.playerId === myPlayerId &&
        activePrompt.myCards &&
        me && (
          <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-[#23140c] border-2 border-amber-500 rounded-2xl max-w-lg w-full p-4 space-y-3 text-center">
              <h3 className="font-western text-lg text-amber-400">
                Kit Carlson: Chọn 2 lá để giữ ({kitSelection.length}/2)
              </h3>
              <div className="flex justify-center gap-3">
                {activePrompt.myCards.map((c) => (
                  <CardVisual
                    key={c.id}
                    card={c}
                    size="md"
                    selected={kitSelection.includes(c.id)}
                    onClick={() =>
                      setKitSelection((prev) =>
                        prev.includes(c.id)
                          ? prev.filter((id) => id !== c.id)
                          : prev.length < 2
                            ? [...prev, c.id]
                            : prev,
                      )
                    }
                  />
                ))}
              </div>
              <button
                type="button"
                disabled={kitSelection.length !== 2}
                onClick={() => {
                  sendGameAction({
                    type: 'KIT_CARLSON_KEEP',
                    playerId: me.id,
                    keepCardIds: [kitSelection[0], kitSelection[1]],
                  });
                  setKitSelection([]);
                }}
                className="w-full py-2.5 rounded-xl bg-amber-500 disabled:opacity-40 text-stone-950 font-extrabold text-sm cursor-pointer"
              >
                Giữ 2 lá đã chọn
              </button>
            </div>
          </div>
        )}

      {/* I. Lucky Duke Pick 1 of 2 */}
      {activePrompt?.type === 'LUCKY_DUKE_DRAW_CHOICE' &&
        activePrompt.playerId === myPlayerId &&
        me && (
          <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-[#23140c] border-2 border-amber-500 rounded-2xl max-w-md w-full p-4 space-y-3 text-center">
              <h3 className="font-western text-lg text-amber-400">
                Lucky Duke: Chọn 1 lá làm kết quả Draw! ({activePrompt.reason})
              </h3>
              <div className="flex justify-center gap-4">
                {activePrompt.cards.map((c) => (
                  <CardVisual
                    key={c.id}
                    card={c}
                    size="lg"
                    onClick={() =>
                      sendGameAction({
                        type: 'LUCKY_DUKE_PICK',
                        playerId: me.id,
                        chosenCardId: c.id,
                      })
                    }
                  />
                ))}
              </div>
            </div>
          </div>
        )}

      {/* J. Vera Custer Copy */}
      {activePrompt?.type === 'VERA_CUSTER_COPY' && activePrompt.playerId === myPlayerId && me && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#23140c] border-2 border-purple-500 rounded-2xl max-w-lg w-full max-h-[85dvh] overflow-y-auto p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-purple-300">
              <Sparkles className="w-5 h-5" />
              <h3 className="font-western text-lg">Vera Custer: Chọn năng lực sao chép</h3>
            </div>
            {activePrompt.eligibleTargets.map((t) => {
              const p = game.players.find((pl) => pl.id === t.playerId);
              const def = CHARACTER_BY_ID[t.characterId];
              return (
                <button
                  key={t.playerId}
                  type="button"
                  onClick={() =>
                    sendGameAction({
                      type: 'VERA_CUSTER_SELECT',
                      playerId: me.id,
                      targetPlayerId: t.playerId,
                    })
                  }
                  className="w-full p-3 rounded-xl bg-stone-900 border border-purple-700/70 hover:border-purple-400 text-left cursor-pointer"
                >
                  <div className="font-bold text-amber-300 text-xs">
                    {def.name} ({p?.name})
                  </div>
                  <div className="text-[11px] text-amber-100/80 mt-0.5">{def.descriptionVi}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* K. Phase 1 Draw Choice (Jesse Jones / Pedro Ramirez / Pat Brennan) */}
      {activePrompt?.type === 'PHASE1_DRAW_CHOICE' && activePrompt.playerId === myPlayerId && me && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#23140c] border-2 border-amber-500 rounded-2xl max-w-lg w-full max-h-[85dvh] overflow-y-auto p-4 space-y-3">
            <h3 className="font-western text-lg text-amber-400">
              {activePrompt.mode === 'jesse_jones' && 'Jesse Jones: Chọn cách rút lá đầu tiên'}
              {activePrompt.mode === 'pedro_ramirez' && 'Pedro Ramirez: Chọn cách rút lá đầu tiên'}
              {activePrompt.mode === 'pat_brennan' && 'Pat Brennan: Lấy bài trên bàn hay rút 2 lá?'}
            </h3>

            <button
              type="button"
              onClick={() =>
                sendGameAction({ type: 'CHOOSE_PHASE1_DRAW', playerId: me.id, source: 'deck' })
              }
              className="w-full py-2.5 rounded-xl bg-amber-600 text-stone-950 font-extrabold text-sm cursor-pointer"
            >
              Rút 2 lá từ chồng bài như bình thường
            </button>

            {activePrompt.mode === 'pedro_ramirez' && game.topDiscardCard && (
              <button
                type="button"
                onClick={() =>
                  sendGameAction({ type: 'CHOOSE_PHASE1_DRAW', playerId: me.id, source: 'discard' })
                }
                className="w-full py-2.5 rounded-xl bg-emerald-700 text-white font-bold text-sm cursor-pointer"
              >
                Lấy {game.topDiscardCard.name} ({game.topDiscardCard.rank}
                {suitSymbol(game.topDiscardCard.suit)}) từ chồng bài bỏ + 1 lá rút
              </button>
            )}

            {activePrompt.mode === 'jesse_jones' &&
              opponents
                .filter((o) => o.alive && o.handCount > 0)
                .map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() =>
                      sendGameAction({
                        type: 'CHOOSE_PHASE1_DRAW',
                        playerId: me.id,
                        source: 'player_hand',
                        targetPlayerId: o.id,
                      })
                    }
                    className="w-full py-2 px-3 rounded-xl bg-stone-900 border border-amber-700 text-amber-100 text-xs font-bold text-left cursor-pointer"
                  >
                    Rút ngẫu nhiên 1 lá trên tay {o.name} ({o.handCount} lá) + 1 lá bộ bài
                  </button>
                ))}

            {activePrompt.mode === 'pat_brennan' &&
              opponents
                .filter((o) => o.alive && o.tableCards.length > 0)
                .map((o) => (
                  <div key={o.id} className="space-y-1">
                    <div className="text-xs font-bold text-amber-300">Lấy từ {o.name}:</div>
                    <div className="flex flex-wrap gap-2">
                      {o.tableCards.map((c) => (
                        <CardVisual
                          key={c.id}
                          card={c}
                          size="sm"
                          onClick={() =>
                            sendGameAction({
                              type: 'CHOOSE_PHASE1_DRAW',
                              playerId: me.id,
                              source: 'table_card',
                              targetPlayerId: o.id,
                              targetCardId: c.id,
                            })
                          }
                        />
                      ))}
                    </div>
                  </div>
                ))}
          </div>
        </div>
      )}

      {/* L. Game Over Modal */}
      {game.phase === 'GAME_OVER' && game.winner && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-[#23140c] border-2 border-amber-400 rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4">
            <div className="text-center">
              <h2 className="font-western text-2xl text-amber-400">Ván Đấu Kết Thúc!</h2>
              <p className="text-sm text-amber-100 font-semibold mt-1">{game.winner.reasonVi}</p>
            </div>

            <div className="space-y-1.5">
              {game.players.map((p) => {
                const won = game.winner!.winnerIds.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${
                      won
                        ? 'bg-emerald-950/75 border-emerald-500 text-emerald-50'
                        : 'bg-stone-900/80 border-stone-700 text-stone-300'
                    }`}
                  >
                    <div>
                      <span className="font-extrabold">{p.name}</span>
                      <span className="text-stone-400 ml-1.5">
                        ({p.characterId ? CHARACTER_BY_ID[p.characterId].name : ''})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {p.role && (
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-black uppercase text-stone-950"
                          style={{ backgroundColor: ROLE_METADATA[p.role].colorClass }}
                        >
                          {p.role}
                        </span>
                      )}
                      {won && <span className="font-extrabold text-amber-300">🏆 THẮNG</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-[11px] bg-stone-950/70 p-2.5 rounded-xl">
              <div>
                <div className="text-stone-400">Tổng lượt</div>
                <div className="font-extrabold text-amber-300">{game.stats.totalTurns}</div>
              </div>
              <div>
                <div className="text-stone-400">Sát thương</div>
                <div className="font-extrabold text-red-400">{game.stats.damageDealt}</div>
              </div>
              <div>
                <div className="text-stone-400">Hồi máu</div>
                <div className="font-extrabold text-emerald-400">{game.stats.healsPerformed}</div>
              </div>
            </div>

            {isHost ? (
              <button
                type="button"
                onClick={backToLobby}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Quay Lại Bàn Chờ Chơi Ván Mới
              </button>
            ) : (
              <p className="text-center text-xs text-amber-300/80">
                Đang chờ chủ phòng mở ván mới...
              </p>
            )}
          </div>
        </div>
      )}

      {/* ==================== BOTTOM SHEET INSPECTOR & DRAWERS ==================== */}

      {/* Opponent Seat Bottom Sheet Inspector */}
      {inspectPlayer && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-2"
          onClick={() => setInspectPlayer(null)}
        >
          <div
            className="bg-[#23140c] border-2 border-amber-600 rounded-2xl max-w-md w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-western text-lg text-amber-400">{inspectPlayer.name}</h3>
                <p className="text-xs text-amber-200">
                  Máu: {inspectPlayer.hp}/{inspectPlayer.maxHp} • Bài trên tay:{' '}
                  {inspectPlayer.handCount} • Tầm súng: {getClientWeaponRange(game, inspectPlayer)}
                </p>
              </div>
              <button type="button" onClick={() => setInspectPlayer(null)} className="p-1 text-amber-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectPlayer.characterId && (
              <div className="p-2.5 rounded-xl bg-stone-900 border border-amber-800/60 text-xs">
                <div className="font-bold text-amber-300">
                  {CHARACTER_BY_ID[inspectPlayer.characterId].name}
                </div>
                <p className="text-amber-100/90 mt-0.5">
                  {CHARACTER_BY_ID[inspectPlayer.characterId].descriptionVi}
                </p>
              </div>
            )}

            {inspectPlayer.tableCards.length > 0 && (
              <div>
                <div className="text-xs font-bold text-amber-300 mb-1.5">Bài đang đặt trước mặt:</div>
                <div className="flex flex-wrap gap-2">
                  {inspectPlayer.tableCards.map((c) => (
                    <CardVisual
                      key={c.id}
                      card={c}
                      size="sm"
                      isGreenReady={
                        c.color === 'green' ? isClientGreenReady(game, inspectPlayer, c) : undefined
                      }
                    />
                  ))}
                </div>
              </div>
            )}

            {!inspectPlayer.isBot && inspectPlayer.id !== myPlayerId && (
              <button
                type="button"
                onClick={() => {
                  togglePeerMute(inspectPlayer.id);
                  setInspectPlayer({ ...inspectPlayer });
                }}
                className="w-full py-2 rounded-xl bg-stone-800 border border-stone-700 text-xs font-bold text-amber-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isPeerMuted(inspectPlayer.id) ? (
                  <>
                    <Volume2 className="w-4 h-4 text-emerald-400" /> Bỏ tắt tiếng người này
                  </>
                ) : (
                  <>
                    <VolumeX className="w-4 h-4 text-red-400" /> Tắt tiếng mic người này
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* My Character Modal */}
      {showMyCharModal && me?.characterId && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowMyCharModal(false)}
        >
          <div
            className="bg-[#23140c] border-2 border-amber-500 rounded-2xl max-w-md w-full p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-western text-xl text-amber-400">
                {CHARACTER_BY_ID[me.characterId].name}
              </h3>
              <button type="button" onClick={() => setShowMyCharModal(false)}>
                <X className="w-5 h-5 text-amber-200" />
              </button>
            </div>
            <p className="text-sm text-amber-100 leading-relaxed">
              {CHARACTER_BY_ID[me.characterId].descriptionVi}
            </p>
            {me.copiedCharacterId && (
              <div className="p-3 rounded-xl bg-purple-950/70 border border-purple-500 text-xs">
                <div className="font-bold text-purple-300">
                  Đang sao chép: {CHARACTER_BY_ID[me.copiedCharacterId].name}
                </div>
                <p className="text-purple-100 mt-0.5">
                  {CHARACTER_BY_ID[me.copiedCharacterId].descriptionVi}
                </p>
              </div>
            )}
            {game.myRole && (
              <div className="p-3 rounded-xl bg-stone-900 border border-amber-800/60 text-xs">
                <div className="font-bold" style={{ color: ROLE_METADATA[game.myRole].colorClass }}>
                  {ROLE_METADATA[game.myRole].nameVi}
                </div>
                <p className="text-amber-100/85 mt-0.5">{ROLE_METADATA[game.myRole].goalVi}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Emote Popover */}
      {showEmotes && (
        <div className="fixed bottom-32 right-3 z-50 bg-stone-950/95 border border-amber-700 rounded-xl p-2 space-y-1 shadow-2xl">
          {QUICK_EMOTES.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => {
                sendEmote(text);
                setShowEmotes(false);
              }}
              className="block w-full text-left px-3 py-1.5 rounded-lg hover:bg-amber-900/60 text-xs font-semibold text-amber-100 cursor-pointer"
            >
              {text}
            </button>
          ))}
        </div>
      )}

      {/* Combat Log Drawer */}
      {showLogs && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex justify-end"
          onClick={() => setShowLogs(false)}
        >
          <div
            className="bg-[#1b100a] border-l-2 border-amber-700 w-full max-w-sm h-full p-4 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-amber-800/60 pb-2 mb-2">
              <h3 className="font-western text-lg text-amber-400">Nhật Ký Trận Đấu</h3>
              <button type="button" onClick={() => setShowLogs(false)}>
                <X className="w-5 h-5 text-amber-200" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1.5 text-xs">
              {[...game.logs].reverse().map((l) => (
                <div
                  key={l.id}
                  className="p-2 rounded-lg bg-stone-900/80 border border-stone-800 text-amber-100/90"
                >
                  <span className="text-[10px] text-amber-400 font-bold mr-1.5">
                    [L{l.turn}]
                  </span>
                  {l.messageVi}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
