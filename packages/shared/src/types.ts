export type Expansion = 'base' | 'dodge_city';
export type GameMode = 'base_only' | 'base_and_dodge_city';
export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
export type CardColor = 'brown' | 'blue' | 'green';

export type CardName =
  | 'BANG!'
  | 'Missed!'
  | 'Beer'
  | 'Saloon'
  | 'Stagecoach'
  | 'Wells Fargo'
  | 'General Store'
  | 'Panic!'
  | 'Cat Balou'
  | 'Gatling'
  | 'Indians!'
  | 'Duel'
  | 'Schofield'
  | 'Remington'
  | 'Rev. Carabine'
  | 'Winchester'
  | 'Volcanic'
  | 'Barrel'
  | 'Scope'
  | 'Mustang'
  | 'Jail'
  | 'Dynamite'
  // Dodge City
  | 'Binocular'
  | 'Hideout'
  | 'Bible'
  | 'Buffalo Rifle'
  | 'Can Can'
  | 'Canteen'
  | 'Conestoga'
  | 'Derringer'
  | 'Howitzer'
  | 'Iron Plate'
  | 'Knife'
  | 'Pepperbox'
  | 'Pony Express'
  | 'Sombrero'
  | 'Ten Gallon Hat'
  | 'Dodge'
  | 'Brawl'
  | 'Punch'
  | 'Rag Time'
  | 'Springfield'
  | 'Tequila'
  | 'Whisky';

export type CardCategory =
  | 'attack'
  | 'defense'
  | 'heal'
  | 'draw'
  | 'control'
  | 'weapon'
  | 'equipment'
  | 'hazard';

export type TargetRequirement =
  | 'none'
  | 'weapon_range'
  | 'distance_1'
  | 'any_other_player'
  | 'any_other_not_sheriff'
  | 'any_player';

export interface CardDefinition {
  id: string;
  expansion: Expansion;
  name: CardName;
  color: CardColor;
  suit: Suit;
  rank: Rank;
  category: CardCategory;
  targetRequirement: TargetRequirement;
  weaponRange?: number;
  unlimitedBang?: boolean;
  hasMissedSymbol?: boolean;
  requiresDiscardCost?: boolean;
  countsAsBangLimit?: boolean;
  descriptionVi: string;
}

export interface CardInstance extends CardDefinition {
  /** Turn ID on which a green card was placed on the table (staged until next turn) */
  placedOnTurnNumber?: number;
}

export type Role = 'sheriff' | 'deputy' | 'outlaw' | 'renegade';

export type CharacterId =
  | 'bart_cassidy'
  | 'black_jack'
  | 'calamity_janet'
  | 'el_gringo'
  | 'jesse_jones'
  | 'jourdonnais'
  | 'kit_carlson'
  | 'lucky_duke'
  | 'paul_regret'
  | 'pedro_ramirez'
  | 'rose_doolan'
  | 'sid_ketchum'
  | 'slab_the_killer'
  | 'suzy_lafayette'
  | 'vulture_sam'
  | 'willy_the_kid'
  // Dodge City (15)
  | 'apache_kid'
  | 'belle_star'
  | 'bill_noface'
  | 'chuck_wengam'
  | 'doc_holyday'
  | 'elena_fuente'
  | 'greg_digger'
  | 'herb_hunter'
  | 'jose_delgado'
  | 'molly_stark'
  | 'pat_brennan'
  | 'pixie_pete'
  | 'sean_mallory'
  | 'tequila_joe'
  | 'vera_custer';

export interface CharacterDefinition {
  id: CharacterId;
  name: string;
  expansion: Expansion;
  maxHp: number;
  category: 'card_advantage' | 'defense' | 'offense' | 'resource_convert' | 'punish' | 'utility';
  descriptionVi: string;
}

export interface PlayerState {
  id: string;
  name: string;
  seatIndex: number;
  isBot: boolean;
  connected: boolean;
  alive: boolean;
  role: Role;
  roleRevealed: boolean;
  /** 3-player mode target role */
  huntTargetRole?: Role;
  characterId: CharacterId | null;
  characterChoices: CharacterId[];
  copiedCharacterId: CharacterId | null;
  hp: number;
  maxHp: number;
  hand: CardInstance[];
  tableCards: CardInstance[];
  bangsPlayedThisTurn: number;
  docHolydayUsedThisTurn: boolean;
  joseDelgadoUsesThisTurn: number;
}

export type GamePhase =
  | 'CHARACTER_DRAFT'
  | 'TURN_START'
  | 'PHASE_1_DRAW'
  | 'PHASE_2_ACTION'
  | 'PHASE_3_DISCARD'
  | 'GAME_OVER';

export type PendingPrompt =
  | {
      type: 'CHOOSE_CHARACTER';
      playerId: string;
      choices: CharacterId[];
    }
  | {
      type: 'VERA_CUSTER_COPY';
      playerId: string;
      eligibleTargets: Array<{ playerId: string; characterId: CharacterId }>;
    }
  | {
      type: 'LUCKY_DUKE_DRAW_CHOICE';
      playerId: string;
      reason: 'barrel' | 'jourdonnais' | 'jail' | 'dynamite';
      cards: CardInstance[];
      successCondition: 'hearts' | 'not_spades_2_to_9';
      /** Internal continuation payload */
      context?: Record<string, unknown>;
    }
  | {
      type: 'PHASE1_DRAW_CHOICE';
      playerId: string;
      mode: 'jesse_jones' | 'pedro_ramirez' | 'pat_brennan';
    }
  | {
      type: 'KIT_CARLSON_PICK';
      playerId: string;
      cards: CardInstance[];
    }
  | {
      type: 'RESPOND_TO_ATTACK';
      attackerId: string | null;
      targetId: string;
      sourceCardName: string;
      sourceCardSuit?: Suit;
      missedNeeded: number;
      barrelUsed: boolean;
      jourdonnaisUsed: boolean;
      canUseBarrel: boolean;
      canUseJourdonnais: boolean;
      allowBeer?: boolean;
      /** Used when a multi-target card (Gatling / Howitzer) iterates targets */
      remainingTargets?: string[];
    }
  | {
      type: 'RESPOND_TO_DUEL';
      initiatorId: string;
      currentResponderId: string;
      otherPlayerId: string;
      duelSuit?: Suit;
    }
  | {
      type: 'RESPOND_TO_INDIANS';
      initiatorId: string;
      targetId: string;
      indiansSuit?: Suit;
      remainingTargets: string[];
    }
  | {
      type: 'RESPOND_TO_BRAWL';
      initiatorId: string;
      targetId: string;
      remainingTargets: string[];
    }
  | {
      type: 'DYING_SAVE';
      playerId: string;
      attackerId: string | null;
      cause: 'attack' | 'duel' | 'indians' | 'dynamite';
      damageRemaining: number;
      /** Continuation after death/save resolves */
      resumeAfter?: 'phase1_jail' | 'next_affects';
    }
  | {
      type: 'DRAFT_GENERAL_STORE';
      playerId: string;
      revealedCards: CardInstance[];
      turnOrderRemaining: string[];
    }
  | {
      type: 'SELECT_TARGET_CARD';
      actorId: string;
      targetId: string;
      effect: 'steal' | 'discard';
      sourceCardName: string;
    };

export interface GameLogEntry {
  id: string;
  turn: number;
  timestamp: number;
  type: 'info' | 'combat' | 'draw_check' | 'heal' | 'elimination' | 'system';
  messageVi: string;
  highlightCard?: {
    name: CardName;
    suit: Suit;
    rank: Rank;
    color: CardColor;
  };
}

export interface GameStats {
  totalTurns: number;
  cardsDrawn: number;
  cardsPlayed: number;
  damageDealt: number;
  healsPerformed: number;
  firstEliminationTurn: number | null;
}

export interface GameConfig {
  mode: GameMode;
  turnTimerSeconds: number; // 0 = disabled
  reactionTimerSeconds: number; // 0 = disabled
  spectatorRevealRoles: boolean;
  seed?: number;
}

export interface GameState {
  gameId: string;
  config: GameConfig;
  phase: GamePhase;
  turnNumber: number;
  currentTurnPlayerId: string;
  players: PlayerState[];
  drawPile: CardInstance[];
  discardPile: CardInstance[];
  /** Cards currently revealed on table (General Store, Kit Carlson, Lucky Duke) to satisfy conservation invariant */
  tempZone: CardInstance[];
  allCardIds: string[];
  resolutionStack: PendingPrompt[];
  /** Remaining targets for multi-target cards like Gatling/Howitzer/Indians/Brawl */
  activeMultiTargetQueue: {
    type: 'gatling' | 'howitzer' | 'indians' | 'brawl';
    initiatorId: string;
    sourceCardName: CardName;
    sourceCardSuit?: Suit;
    remainingTargetIds: string[];
  } | null;
  /** Remembered last Draw! flip for UI banner */
  lastDrawCheck: {
    playerId: string;
    reason: string;
    card: CardInstance;
    success: boolean;
  } | null;
  winner: {
    winningTeam: 'sheriff_deputy' | 'outlaws' | 'renegade' | 'solo_3p';
    winnerIds: string[];
    reasonVi: string;
  } | null;
  logs: GameLogEntry[];
  stats: GameStats;
  rngState: number;
}

/** Sanitized view sent to each specific player/spectator */
export interface PublicPlayerView {
  id: string;
  name: string;
  seatIndex: number;
  isBot: boolean;
  connected: boolean;
  alive: boolean;
  role: Role | null; // null if hidden
  roleRevealed: boolean;
  huntTargetRole?: Role;
  characterId: CharacterId | null;
  copiedCharacterId: CharacterId | null;
  hp: number;
  maxHp: number;
  handCount: number;
  tableCards: CardInstance[];
  bangsPlayedThisTurn: number;
  docHolydayUsedThisTurn: boolean;
  joseDelgadoUsesThisTurn: number;
}

export type SanitizedPendingPrompt =
  | Exclude<PendingPrompt, { type: 'KIT_CARLSON_PICK' } | { type: 'CHOOSE_CHARACTER' }>
  | {
      type: 'CHOOSE_CHARACTER';
      playerId: string;
      choicesCount: number;
      myChoices?: CharacterId[];
    }
  | {
      type: 'KIT_CARLSON_PICK';
      playerId: string;
      cardsCount: number;
      myCards?: CardInstance[];
    };

export interface PlayerViewState {
  gameId: string;
  viewerId: string | null;
  config: GameConfig;
  phase: GamePhase;
  turnNumber: number;
  currentTurnPlayerId: string;
  myRole: Role | null;
  myHand: CardInstance[];
  myCharacterChoices: CharacterId[];
  players: PublicPlayerView[];
  drawPileCount: number;
  topDiscardCard: CardInstance | null;
  discardPileCount: number;
  activePrompt: SanitizedPendingPrompt | null;
  lastDrawCheck: GameState['lastDrawCheck'];
  winner: GameState['winner'];
  logs: GameLogEntry[];
  stats: GameStats;
}

export type GameAction =
  | { type: 'SELECT_CHARACTER'; playerId: string; characterId: CharacterId }
  | { type: 'VERA_CUSTER_SELECT'; playerId: string; targetPlayerId: string }
  | { type: 'CHOOSE_PHASE1_DRAW'; playerId: string; source: 'deck' | 'player_hand' | 'discard' | 'table_card'; targetPlayerId?: string; targetCardId?: string }
  | { type: 'KIT_CARLSON_KEEP'; playerId: string; keepCardIds: [string, string] }
  | { type: 'LUCKY_DUKE_PICK'; playerId: string; chosenCardId: string }
  | {
      type: 'PLAY_CARD';
      playerId: string;
      cardId: string;
      targetPlayerId?: string;
      costCardId?: string;
    }
  | {
      type: 'ACTIVATE_GREEN_CARD';
      playerId: string;
      cardId: string;
      targetPlayerId?: string;
    }
  | {
      type: 'USE_ABILITY';
      playerId: string;
      ability: 'sid_ketchum' | 'chuck_wengam' | 'doc_holyday' | 'jose_delgado';
      cardIds?: string[];
      targetPlayerId?: string;
    }
  | { type: 'END_TURN'; playerId: string }
  | { type: 'DISCARD_END_TURN'; playerId: string; cardIds: string[] }
  | {
      type: 'RESPOND_ATTACK';
      playerId: string;
      action: 'play_card' | 'use_green' | 'use_barrel' | 'use_jourdonnais' | 'take_hit';
      cardId?: string;
    }
  | {
      type: 'RESPOND_DUEL';
      playerId: string;
      action: 'play_bang' | 'forfeit';
      cardId?: string;
    }
  | {
      type: 'RESPOND_INDIANS';
      playerId: string;
      action: 'play_bang' | 'take_hit';
      cardId?: string;
    }
  | {
      type: 'RESPOND_BRAWL';
      playerId: string;
      from: 'hand' | 'table';
      cardId: string;
    }
  | {
      type: 'RESPOND_DYING';
      playerId: string;
      action: 'play_beer' | 'accept_death';
      cardId?: string;
    }
  | {
      type: 'PICK_GENERAL_STORE';
      playerId: string;
      cardId: string;
    }
  | {
      type: 'PICK_TARGET_CARD';
      playerId: string;
      from: 'hand' | 'table';
      cardId?: string;
    };

export interface LobbySeat {
  seatIndex: number;
  occupant: {
    id: string;
    name: string;
    isBot: boolean;
    ready: boolean;
    connected: boolean;
    isHost: boolean;
  } | null;
}

export interface RoomSettings {
  mode: GameMode;
  turnTimerSeconds: number;
  reactionTimerSeconds: number;
  spectatorRevealRoles: boolean;
}

export interface RoomStateView {
  roomCode: string;
  hostId: string;
  status: 'lobby' | 'in_game';
  settings: RoomSettings;
  seats: LobbySeat[];
  game: PlayerViewState | null;
}
