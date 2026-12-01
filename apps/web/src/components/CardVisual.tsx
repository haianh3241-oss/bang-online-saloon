import React from 'react';
import type { CardInstance, CardName } from '@bang/shared';
import { suitSymbol } from '../lib/distanceHelper';

interface CardVisualProps {
  card: CardInstance;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  disabled?: boolean;
  isGreenReady?: boolean;
  onClick?: () => void;
  className?: string;
}

function getCardEmojiOrIcon(name: CardName): string {
  switch (name) {
    case 'BANG!':
    case 'Pepperbox':
    case 'Buffalo Rifle':
    case 'Springfield':
      return '🔫';
    case 'Missed!':
    case 'Dodge':
    case 'Iron Plate':
      return '🛡️';
    case 'Bible':
      return '📖';
    case 'Sombrero':
    case 'Ten Gallon Hat':
      return '🤠';
    case 'Beer':
    case 'Saloon':
    case 'Tequila':
    case 'Whisky':
    case 'Canteen':
      return '🍺';
    case 'Stagecoach':
    case 'Wells Fargo':
    case 'Pony Express':
    case 'Conestoga':
      return '🐎';
    case 'General Store':
      return '🏪';
    case 'Panic!':
    case 'Rag Time':
      return '🪢';
    case 'Cat Balou':
    case 'Can Can':
    case 'Brawl':
      return '💥';
    case 'Gatling':
    case 'Howitzer':
      return '🧨';
    case 'Indians!':
      return '🏹';
    case 'Duel':
      return '⚔️';
    case 'Volcanic':
    case 'Schofield':
    case 'Remington':
    case 'Rev. Carabine':
    case 'Winchester':
      return '🎯';
    case 'Barrel':
      return '🛢️';
    case 'Scope':
    case 'Binocular':
      return '🔭';
    case 'Mustang':
    case 'Hideout':
      return '🐴';
    case 'Jail':
      return '⛓️';
    case 'Dynamite':
      return '💣';
    case 'Knife':
    case 'Derringer':
    case 'Punch':
      return '🗡️';
  }
}

export const CardVisual: React.FC<CardVisualProps> = ({
  card,
  size = 'md',
  selected = false,
  disabled = false,
  isGreenReady,
  onClick,
  className = '',
}) => {
  const isRedSuit = card.suit === 'hearts' || card.suit === 'diamonds';

  const borderClass =
    card.color === 'brown'
      ? 'border-[#9c6334]'
      : card.color === 'blue'
        ? 'border-[#2563eb]'
        : 'border-[#16a34a]';

  const ribbonBg =
    card.color === 'brown'
      ? 'bg-[#8a5226] text-amber-50'
      : card.color === 'blue'
        ? 'bg-[#1d4ed8] text-blue-50'
        : 'bg-[#15803d] text-emerald-50';

  const sizeClass =
    size === 'xs'
      ? 'w-12 h-16 rounded-md text-[9px] border-2'
      : size === 'sm'
        ? 'w-16 h-24 rounded-lg text-[10px] border-2'
        : size === 'md'
          ? 'w-22 h-32 sm:w-24 sm:h-36 rounded-xl text-xs border-[3px]'
          : 'w-32 h-44 rounded-xl text-sm border-[3px]';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`parchment-card relative flex flex-col justify-between select-none transition-all duration-150 shadow-lg shrink-0 text-left overflow-hidden ${sizeClass} ${borderClass} ${
        selected ? '-translate-y-3 ring-4 ring-amber-400 shadow-amber-500/30 z-10' : 'active:scale-95'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:brightness-105'} ${className}`}
    >
      {/* Top header ribbon */}
      <div className={`w-full px-1 py-0.5 text-center font-bold leading-tight truncate ${ribbonBg}`}>
        {card.name}
      </div>

      {/* Center illustration + range/cost tags */}
      <div className="flex-1 flex flex-col items-center justify-center px-1">
        <span className={size === 'xs' ? 'text-base' : size === 'sm' ? 'text-xl' : size === 'md' ? 'text-2xl' : 'text-4xl'}>
          {getCardEmojiOrIcon(card.name)}
        </span>
        {card.weaponRange !== undefined && size !== 'xs' && (
          <span className="mt-0.5 px-1.5 py-0.2 rounded-full bg-stone-900/85 text-amber-300 text-[9px] font-extrabold">
            Tầm {card.weaponRange}
            {card.unlimitedBang ? ' ∞' : ''}
          </span>
        )}
        {card.requiresDiscardCost && size !== 'xs' && (
          <span className="mt-0.5 px-1 rounded bg-red-700/90 text-white text-[8px] font-bold">
            +1 lá
          </span>
        )}
      </div>

      {/* Green Card Ready / Staged indicator */}
      {card.color === 'green' && isGreenReady !== undefined && (
        <div
          className={`absolute top-5 right-0.5 px-1 rounded text-[8px] font-bold shadow ${
            isGreenReady ? 'bg-emerald-600 text-white' : 'bg-amber-700/90 text-amber-100'
          }`}
        >
          {isGreenReady ? '⚡' : '⏳'}
        </div>
      )}

      {/* Bottom corner suit & rank */}
      <div className="w-full px-1 pb-0.5 flex items-center justify-between leading-none">
        <span className={`font-extrabold ${isRedSuit ? 'text-red-600' : 'text-stone-900'}`}>
          {card.rank}
          {suitSymbol(card.suit)}
        </span>
        {size !== 'xs' && (
          <span className="text-[8px] uppercase font-semibold text-stone-600">
            {card.color === 'brown' ? 'Nâu' : card.color === 'blue' ? 'Xanh' : 'Lá'}
          </span>
        )}
      </div>
    </button>
  );
};
