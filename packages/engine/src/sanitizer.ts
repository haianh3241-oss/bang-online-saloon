import type {
  GameState,
  PlayerViewState,
  PublicPlayerView,
  SanitizedPendingPrompt,
} from '@bang/shared';

/**
 * Produces a strictly sanitized projection of GameState for a specific viewer (`viewerId`, or `null` for spectator).
 * Guarantees hidden roles, opponents' hands, character draft choices, and drawPile order are NEVER leaked.
 */
export function sanitizeStateForPlayer(
  state: GameState,
  viewerId: string | null,
  spectatorRevealRoles = false,
): PlayerViewState {
  const viewer = viewerId ? state.players.find((p) => p.id === viewerId) ?? null : null;
  const isViewerDead = viewer ? !viewer.alive : true;
  const revealAllRoles =
    state.phase === 'GAME_OVER' ||
    state.players.length === 3 ||
    (isViewerDead && spectatorRevealRoles);

  const players: PublicPlayerView[] = state.players.map((p) => {
    const canSeeRole = revealAllRoles || p.roleRevealed || (viewer !== null && p.id === viewer.id);
    return {
      id: p.id,
      name: p.name,
      seatIndex: p.seatIndex,
      isBot: p.isBot,
      connected: p.connected,
      alive: p.alive,
      role: canSeeRole ? p.role : null,
      roleRevealed: p.roleRevealed,
      huntTargetRole: canSeeRole ? p.huntTargetRole : undefined,
      characterId: p.characterId,
      copiedCharacterId: p.copiedCharacterId,
      hp: p.hp,
      maxHp: p.maxHp,
      handCount: p.hand.length,
      tableCards: p.tableCards.map((c) => ({ ...c })),
      bangsPlayedThisTurn: p.bangsPlayedThisTurn,
      docHolydayUsedThisTurn: p.docHolydayUsedThisTurn,
      joseDelgadoUsesThisTurn: p.joseDelgadoUsesThisTurn,
    };
  });

  let activePrompt: SanitizedPendingPrompt | null = null;
  if (state.phase === 'CHARACTER_DRAFT' && viewer && viewer.characterId === null) {
    activePrompt = {
      type: 'CHOOSE_CHARACTER',
      playerId: viewer.id,
      choicesCount: viewer.characterChoices.length,
      myChoices: [...viewer.characterChoices],
    };
  } else if (state.resolutionStack.length > 0) {
    const top = state.resolutionStack[state.resolutionStack.length - 1];
    if (top.type === 'KIT_CARLSON_PICK') {
      activePrompt = {
        type: 'KIT_CARLSON_PICK',
        playerId: top.playerId,
        cardsCount: top.cards.length,
        myCards: viewer && viewer.id === top.playerId ? top.cards.map((c) => ({ ...c })) : undefined,
      };
    } else if (top.type === 'CHOOSE_CHARACTER') {
      activePrompt = {
        type: 'CHOOSE_CHARACTER',
        playerId: top.playerId,
        choicesCount: top.choices.length,
        myChoices: viewer && viewer.id === top.playerId ? [...top.choices] : undefined,
      };
    } else {
      activePrompt = structuredClone(top);
    }
  }

  return {
    gameId: state.gameId,
    viewerId,
    config: { ...state.config },
    phase: state.phase,
    turnNumber: state.turnNumber,
    currentTurnPlayerId: state.currentTurnPlayerId,
    myRole: viewer ? viewer.role : null,
    myHand: viewer ? viewer.hand.map((c) => ({ ...c })) : [],
    myCharacterChoices: viewer ? [...viewer.characterChoices] : [],
    players,
    drawPileCount: state.drawPile.length,
    topDiscardCard:
      state.discardPile.length > 0
        ? { ...state.discardPile[state.discardPile.length - 1] }
        : null,
    discardPileCount: state.discardPile.length,
    activePrompt,
    lastDrawCheck: state.lastDrawCheck ? structuredClone(state.lastDrawCheck) : null,
    winner: state.winner ? structuredClone(state.winner) : null,
    logs: state.logs.slice(-60),
    stats: { ...state.stats },
  };
}
