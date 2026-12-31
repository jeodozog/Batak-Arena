import type { PlayerId } from './types';

export type MatchMode = 'single_auction' | 'paired_auction';

export const PARTNER_OF: Record<PlayerId, PlayerId> = {
  south: 'north',
  north: 'south',
  west: 'east',
  east: 'west',
};

export interface DummyControlState {
  mode: MatchMode;
  highestBidderId: PlayerId | null;
  turnId: PlayerId;
  phase: 'bidding' | 'trump_selection' | 'playing' | 'round_over' | 'match_over';
}

/** İhale bittikten sonra (playing / trump_selection) kazananın ortağı açık eldir. */
export function getDummyPlayerId(state: DummyControlState): PlayerId | null {
  if (state.mode !== 'paired_auction') return null;
  if (!state.highestBidderId) return null;
  if (state.phase === 'bidding') return null;
  return PARTNER_OF[state.highestBidderId];
}

/** Açık el masadaki herkes tarafından görünür mü? */
export function isHandVisibleToAll(
  playerId: PlayerId,
  state: DummyControlState,
): boolean {
  return getDummyPlayerId(state) === playerId;
}

/** Sıradaki kartı fiilen seçecek/oynatacak oyuncu (ortak sırasındaysa ihaleyi alan). */
export function getEffectiveControllerId(state: DummyControlState): PlayerId {
  const dummyId = getDummyPlayerId(state);
  if (dummyId && state.turnId === dummyId && state.highestBidderId) {
    return state.highestBidderId;
  }
  return state.turnId;
}