import type {
  Card,
  GameState,
  Player,
  PlayerId,
  RoundState,
  Suit,
} from './types';
import type { GameModeType } from '../data/arcade';
import {
  createSeededRng,
  dealCards,
  getNextPlayerId,
  sortHand,
} from './deck';
import {
  calculateRoundScoreDelta,
  getTrickWinner,
  isValidBid,
  isValidMove,
  PAIRED_NO_BID_FALLBACK,
} from './rules';
import { chooseBotBid, chooseBotCard, chooseBotTrump } from './bot';
import {
  calculatePairedPlayerScoreDeltas,
  chooseBotCardForMode,
  getTeamScores,
} from './matchModes';
import {
  getDummyPlayerId,
  getEffectiveControllerId,
  PARTNER_OF,
} from './partnerDummy';

export const PLAYER_ORDER: readonly PlayerId[] = ['south', 'west', 'north', 'east'];

export interface PendingTrick {
  winnerId: PlayerId;
  cards: Array<{ playerId: PlayerId; card: Card }>;
  isLastTrickOfRound: boolean;
}

export interface EngineState {
  game: GameState;
  trumpBroken: boolean;
  playedCardsHistory: Card[];
  consecutivePasses: number;
  lastTrickWinnerId: PlayerId | null;
  lastRoundDeltas: Record<PlayerId, number> | null;
  pendingTrick: PendingTrick | null;
  statusMessage: string;
}

export function getBaseMinBidForMode(mode: GameModeType): number {
  return mode === 'paired_auction' ? 8 : 5;
}

function createInitialPlayers(): Record<PlayerId, Player> {
  return {
    south: {
      id: 'south',
      name: 'Sen',
      isHuman: true,
      hand: [],
      score: 0,
      tricksWon: 0,
      bid: null,
    },
    west: {
      id: 'west',
      name: 'Batı (Temkinli)',
      isHuman: false,
      personality: 'cautious',
      hand: [],
      score: 0,
      tricksWon: 0,
      bid: null,
    },
    north: {
      id: 'north',
      name: 'Kuzey (Dengeli)',
      isHuman: false,
      personality: 'balanced',
      hand: [],
      score: 0,
      tricksWon: 0,
      bid: null,
    },
    east: {
      id: 'east',
      name: 'Doğu (Agresif)',
      isHuman: false,
      personality: 'aggressive',
      hand: [],
      score: 0,
      tricksWon: 0,
      bid: null,
    },
  };
}

function createRoundState(
  roundNumber: number,
  dealerId: PlayerId,
): RoundState {
  const firstBidderId = getNextPlayerId(PLAYER_ORDER, dealerId, 1);
  return {
    roundNumber,
    dealerId,
    turnId: firstBidderId,
    highestBidderId: null,
    highestBid: 0,
    trumpSuit: null,
    leadSuit: null,
    currentTrick: [],
    trickNumber: 1,
    bidHistory: [],
  };
}

/**
 * Yeni bir maç başlatır ve ilk eli dağıtır.
 */
export function createMatch(
  targetScore = 51,
  seed?: number,
): EngineState {
  const rng = seed !== undefined ? createSeededRng(seed) : Math.random;
  const basePlayers = createInitialPlayers();
  const dealerId: PlayerId = 'east';
  const dealtPlayers = dealCards(basePlayers, PLAYER_ORDER, dealerId, rng);
  const round = createRoundState(1, dealerId);

  return {
    game: {
      seed,
      targetScore,
      players: dealtPlayers,
      playerOrder: PLAYER_ORDER.slice(),
      phase: 'bidding',
      round,
    },
    trumpBroken: false,
    playedCardsHistory: [],
    consecutivePasses: 0,
    lastTrickWinnerId: null,
    lastRoundDeltas: null,
    pendingTrick: null,
    statusMessage: `Tur 1: İhale sırası ${dealtPlayers[round.turnId].name} oyuncusunda.`,
  };
}

/**
 * İhale teklifi (0 = pas, min..13 = ihale) işler.
 * Eşli ihalede taban 8'dir; herkes pas geçerse ilk oyuncu 7 ile ihaleyi alır.
 * Tekli ihalede taban 5'tir; herkes pas geçerse kartlar yeniden dağıtılır.
 */
export function submitBid(
  engine: EngineState,
  playerId: PlayerId,
  amount: number,
  mode: GameModeType = 'single_auction',
  rng: () => number = Math.random,
): EngineState {
  const { game } = engine;
  const { round, players } = game;

  if (game.phase !== 'bidding') return engine;
  if (round.turnId !== playerId) return engine;

  const baseMinBid = getBaseMinBidForMode(mode);
  if (!isValidBid(amount, round.highestBid, baseMinBid)) return engine;

  const isPass = amount === 0;
  const nextHighestBid = isPass ? round.highestBid : amount;
  const nextHighestBidderId = isPass ? round.highestBidderId : playerId;
  const nextPasses = isPass ? engine.consecutivePasses + 1 : 0;

  const updatedPlayers: Record<PlayerId, Player> = {
    ...players,
    [playerId]: {
      ...players[playerId],
      bid: amount,
    },
  };

  const bidHistory = [...round.bidHistory, { playerId, amount }];
  const actorName = players[playerId].name;

  if (nextPasses >= 4 && nextHighestBidderId === null) {
    if (mode === 'paired_auction') {
      const firstBidderId =
        bidHistory[0]?.playerId ?? getNextPlayerId(PLAYER_ORDER, round.dealerId, 1);
      const fallbackBid = PAIRED_NO_BID_FALLBACK;
      const winner = updatedPlayers[firstBidderId];

      const fallbackPlayers: Record<PlayerId, Player> = {
        ...updatedPlayers,
        [firstBidderId]: {
          ...updatedPlayers[firstBidderId],
          bid: fallbackBid,
        },
      };

      return {
        game: {
          ...game,
          players: fallbackPlayers,
          phase: 'trump_selection',
          round: {
            ...round,
            turnId: firstBidderId,
            highestBidderId: firstBidderId,
            highestBid: fallbackBid,
            bidHistory,
          },
        },
        trumpBroken: false,
        playedCardsHistory: [],
        consecutivePasses: 0,
        lastTrickWinnerId: null,
        lastRoundDeltas: null,
        pendingTrick: null,
        statusMessage: `Herkes pas dedi. İlk oyuncu ${winner.name} ihaleyi ${fallbackBid} ile aldı. Koz seçimi bekleniyor.`,
      };
    }

    const nextDealer = getNextPlayerId(PLAYER_ORDER, round.dealerId, 1);
    const redealt = dealCards(players, PLAYER_ORDER, nextDealer, rng);
    const nextRound = createRoundState(round.roundNumber, nextDealer);

    return {
      game: {
        ...game,
        players: redealt,
        round: nextRound,
      },
      trumpBroken: false,
      playedCardsHistory: [],
      consecutivePasses: 0,
      lastTrickWinnerId: null,
      lastRoundDeltas: null,
      pendingTrick: null,
      statusMessage: 'Herkes pas dedi. Dağıtıcı değişti ve kartlar yeniden dağıtıldı.',
    };
  }

  const biddingFinished = nextHighestBidderId !== null && nextPasses >= 3;

  if (biddingFinished) {
    const winner = updatedPlayers[nextHighestBidderId];
    return {
      game: {
        ...game,
        players: updatedPlayers,
        phase: 'trump_selection',
        round: {
          ...round,
          turnId: nextHighestBidderId,
          highestBidderId: nextHighestBidderId,
          highestBid: nextHighestBid,
          bidHistory,
        },
      },
      trumpBroken: false,
      playedCardsHistory: [],
      consecutivePasses: 0,
      lastTrickWinnerId: null,
      lastRoundDeltas: null,
      pendingTrick: null,
      statusMessage: `${winner.name} ihaleyi ${nextHighestBid} ile aldı. Koz seçimi bekleniyor.`,
    };
  }

  const nextTurnId = getNextPlayerId(PLAYER_ORDER, playerId, 1);
  return {
    ...engine,
    game: {
      ...game,
      players: updatedPlayers,
      round: {
        ...round,
        turnId: nextTurnId,
        highestBidderId: nextHighestBidderId,
        highestBid: nextHighestBid,
        bidHistory,
      },
    },
    consecutivePasses: nextPasses,
    statusMessage: isPass
      ? `${actorName} pas dedi.`
      : `${actorName} ${amount} ihale verdi.`,
  };
}

/**
 * İhaleyi kazanan oyuncunun koz rengini seçmesini sağlar ve 1. ele geçer.
 */
export function selectTrump(
  engine: EngineState,
  playerId: PlayerId,
  trumpSuit: Suit,
): EngineState {
  const { game } = engine;
  const { round, players } = game;

  if (game.phase !== 'trump_selection') return engine;
  if (round.highestBidderId !== playerId) return engine;

  const sortedPlayers = {} as Record<PlayerId, Player>;
  for (const id of PLAYER_ORDER) {
    sortedPlayers[id] = {
      ...players[id],
      hand: sortHand(players[id].hand, trumpSuit),
    };
  }

  return {
    game: {
      ...game,
      players: sortedPlayers,
      phase: 'playing',
      round: {
        ...round,
        trumpSuit,
        turnId: playerId,
        leadSuit: null,
        currentTrick: [],
        trickNumber: 1,
      },
    },
    trumpBroken: false,
    playedCardsHistory: [],
    consecutivePasses: 0,
    lastTrickWinnerId: null,
    lastRoundDeltas: null,
    pendingTrick: null,
    statusMessage: `Koz seçildi: ${trumpSuit}. İlk eli ${players[playerId].name} açıyor.`,
  };
}

/**
 * Oyuncunun elinden bir kart oynar. Eşli modda açık el sırasındayken
 * kartı ihaleyi kazanan oyuncu seçer/oynatır ve koz kırılmadan da kozla açılabilir.
 */
export function playCard(
  engine: EngineState,
  actorId: PlayerId,
  cardId: string,
  _zeroTrickPenalty = false,
  mode: GameModeType = 'single_auction',
): EngineState {
  const { game, pendingTrick } = engine;
  const { round, players } = game;

  if (pendingTrick) return engine;
  if (game.phase !== 'playing') return engine;
  if (!round.trumpSuit) return engine;

  const dummyId = getDummyPlayerId({
    mode: mode === 'paired_auction' ? 'paired_auction' : 'single_auction',
    highestBidderId: round.highestBidderId,
    turnId: round.turnId,
    phase: game.phase,
  });

  const isDummyTurn = dummyId !== null && round.turnId === dummyId;
  const authorizedActorId = isDummyTurn ? round.highestBidderId : round.turnId;

  if (actorId !== authorizedActorId && actorId !== round.turnId) {
    return engine;
  }

  if (isDummyTurn && actorId === dummyId && round.highestBidderId !== dummyId) {
    return engine;
  }

  const handOwnerId = round.turnId;
  const handOwner = players[handOwnerId];
  const card = handOwner.hand.find((c) => c.id === cardId);
  if (!card) return engine;

  const allowLeadTrumpWithoutBreak = mode === 'paired_auction';

  if (
    !isValidMove(
      card,
      handOwner.hand,
      round.currentTrick,
      round.trumpSuit,
      engine.trumpBroken,
      allowLeadTrumpWithoutBreak,
    )
  ) {
    return engine;
  }

  const nextHand = handOwner.hand.filter((c) => c.id !== cardId);
  const nextTrick = [...round.currentTrick, { playerId: handOwnerId, card }];
  const nextLeadSuit = round.leadSuit ?? card.suit;
  const nextTrumpBroken = engine.trumpBroken || card.suit === round.trumpSuit;

  const updatedPlayers: Record<PlayerId, Player> = {
    ...players,
    [handOwnerId]: {
      ...handOwner,
      hand: nextHand,
    },
  };

  const actorLabel =
    isDummyTurn && round.highestBidderId
      ? `${players[round.highestBidderId].name} (açık el: ${handOwner.name})`
      : handOwner.name;

  if (nextTrick.length < 4) {
    const nextTurnId = getNextPlayerId(PLAYER_ORDER, handOwnerId, 1);
    return {
      ...engine,
      trumpBroken: nextTrumpBroken,
      game: {
        ...game,
        players: updatedPlayers,
        round: {
          ...round,
          turnId: nextTurnId,
          leadSuit: nextLeadSuit,
          currentTrick: nextTrick,
        },
      },
      statusMessage: `${actorLabel} ${card.id} oynadı.`,
    };
  }

  const winnerId = getTrickWinner(nextTrick, round.trumpSuit)!;
  const winnerName = updatedPlayers[winnerId].name;
  const isLastTrickOfRound = round.trickNumber >= 13;

  return {
    ...engine,
    trumpBroken: nextTrumpBroken,
    game: {
      ...game,
      players: updatedPlayers,
      round: {
        ...round,
        leadSuit: nextLeadSuit,
        currentTrick: nextTrick,
      },
    },
    pendingTrick: {
      winnerId,
      cards: nextTrick,
      isLastTrickOfRound,
    },
    statusMessage: isLastTrickOfRound
      ? `Son eli ${winnerName} aldı. Tur özetini görmek için masaya dokun.`
      : `Eli ${winnerName} aldı. Yeni ele geçmek için masaya dokun.`,
  };
}

/**
 * Masada bekleyen 4 kartlık eli toplar, kazananın el sayısını günceller ve
 * gerekiyorsa tur sonu puanlamasını uygular.
 */
export function collectPendingTrick(
  engine: EngineState,
  _zeroTrickPenalty = false,
  mode: GameModeType = 'single_auction',
): EngineState {
  const { pendingTrick, game } = engine;
  if (!pendingTrick) return engine;

  const { round, players } = game;
  const winnerId = pendingTrick.winnerId;
  const winner = players[winnerId];

  const updatedPlayers: Record<PlayerId, Player> = {
    ...players,
    [winnerId]: {
      ...winner,
      tricksWon: winner.tricksWon + 1,
    },
  };

  const nextHistory = [
    ...engine.playedCardsHistory,
    ...pendingTrick.cards.map((p) => p.card),
  ];

  if (pendingTrick.isLastTrickOfRound) {
    const bidderId = round.highestBidderId!;
    const deltas =
      mode === 'paired_auction'
        ? calculatePairedPlayerScoreDeltas(
            updatedPlayers,
            bidderId,
            round.highestBid,
          )
        : (Object.fromEntries(
            PLAYER_ORDER.map((id) => [
              id,
              calculateRoundScoreDelta(
                updatedPlayers[id],
                bidderId,
                round.highestBid,
              ),
            ]),
          ) as Record<PlayerId, number>);

    let matchOver = false;
    for (const id of PLAYER_ORDER) {
      const delta = deltas[id];
      const newScore = updatedPlayers[id].score + delta;
      updatedPlayers[id] = {
        ...updatedPlayers[id],
        score: newScore,
      };
      if (mode !== 'paired_auction' && newScore >= game.targetScore) {
        matchOver = true;
      }
    }

    if (mode === 'paired_auction') {
      const teamScores = getTeamScores({
        south: updatedPlayers.south.score,
        north: updatedPlayers.north.score,
        west: updatedPlayers.west.score,
        east: updatedPlayers.east.score,
      });
      if (
        teamScores.ns >= game.targetScore ||
        teamScores.ew >= game.targetScore
      ) {
        matchOver = true;
      }
    }

    return {
      game: {
        ...game,
        players: updatedPlayers,
        phase: matchOver ? 'match_over' : 'round_over',
        round: {
          ...round,
          currentTrick: [],
          leadSuit: null,
        },
      },
      trumpBroken: engine.trumpBroken,
      playedCardsHistory: nextHistory,
      consecutivePasses: 0,
      lastTrickWinnerId: winnerId,
      lastRoundDeltas: deltas,
      pendingTrick: null,
      statusMessage: matchOver
        ? `Maç bitti! ${winner.name} son eli aldı.`
        : `Tur ${round.roundNumber} bitti! Son eli ${winner.name} aldı.`,
    };
  }

  return {
    game: {
      ...game,
      players: updatedPlayers,
      round: {
        ...round,
        turnId: winnerId,
        leadSuit: null,
        currentTrick: [],
        trickNumber: round.trickNumber + 1,
      },
    },
    trumpBroken: engine.trumpBroken,
    playedCardsHistory: nextHistory,
    consecutivePasses: 0,
    lastTrickWinnerId: winnerId,
    lastRoundDeltas: engine.lastRoundDeltas,
    pendingTrick: null,
    statusMessage: `Eli ${winner.name} aldı. ${round.trickNumber + 1}. el başlıyor.`,
  };
}

/**
 * Tur sonu ekranından sonra bir sonraki tura geçer.
 */
export function startNextRound(
  engine: EngineState,
  rng: () => number = Math.random,
): EngineState {
  if (engine.game.phase !== 'round_over') return engine;

  const nextDealer = getNextPlayerId(
    PLAYER_ORDER,
    engine.game.round.dealerId,
    1,
  );
  const dealt = dealCards(engine.game.players, PLAYER_ORDER, nextDealer, rng);
  const nextRoundNumber = engine.game.round.roundNumber + 1;
  const nextRound = createRoundState(nextRoundNumber, nextDealer);

  return {
    game: {
      ...engine.game,
      players: dealt,
      phase: 'bidding',
      round: nextRound,
    },
    trumpBroken: false,
    playedCardsHistory: [],
    consecutivePasses: 0,
    lastTrickWinnerId: null,
    lastRoundDeltas: null,
    pendingTrick: null,
    statusMessage: `Tur ${nextRoundNumber} başladı. İhale sırası ${dealt[nextRound.turnId].name} oyuncusunda.`,
  };
}

/**
 * Sıradaki hamleyi yapacak kontrolcü botsa tek bir bot hamlesi çalıştırır.
 * Eşli modda açık el sırasındayken kartı ihaleyi kazanan oyuncu seçer.
 */
export function stepBotTurn(
  engine: EngineState,
  mode: GameModeType = 'single_auction',
  zeroTrickPenalty = false,
  rng: () => number = Math.random,
): EngineState {
  if (engine.pendingTrick) return engine;

  const { game } = engine;
  const turnPlayer = game.players[game.round.turnId];
  if (!turnPlayer) return engine;

  const baseMinBid = getBaseMinBidForMode(mode);

  if (game.phase === 'bidding') {
    if (turnPlayer.isHuman) return engine;
    const bid = chooseBotBid(
      game,
      turnPlayer,
      baseMinBid,
      rng,
      mode === 'paired_auction',
    );
    return submitBid(engine, turnPlayer.id, bid, mode, rng);
  }

  if (game.phase === 'trump_selection') {
    if (turnPlayer.isHuman) return engine;
    const suit = chooseBotTrump(turnPlayer);
    return selectTrump(engine, turnPlayer.id, suit);
  }

  if (game.phase === 'playing') {
    const controllerId = getEffectiveControllerId({
      mode: mode === 'paired_auction' ? 'paired_auction' : 'single_auction',
      highestBidderId: game.round.highestBidderId,
      turnId: game.round.turnId,
      phase: game.phase,
    });
    const controller = game.players[controllerId];
    if (!controller || controller.isHuman) return engine;

    const dummyId = getDummyPlayerId({
      mode: mode === 'paired_auction' ? 'paired_auction' : 'single_auction',
      highestBidderId: game.round.highestBidderId,
      turnId: game.round.turnId,
      phase: game.phase,
    });
    const dummyPlayer = dummyId ? game.players[dummyId] : undefined;

    const allowLeadTrumpWithoutBreak = mode === 'paired_auction';

    const baseCard = chooseBotCard(
      game,
      turnPlayer,
      engine.playedCardsHistory,
      engine.trumpBroken,
      rng,
      allowLeadTrumpWithoutBreak,
    );
    const chosenCard = chooseBotCardForMode(
      mode,
      game,
      turnPlayer,
      engine.playedCardsHistory,
      engine.trumpBroken,
      baseCard,
      rng,
      dummyPlayer,
    );

    const actorId =
      dummyId &&
      game.round.turnId === dummyId &&
      game.round.highestBidderId
        ? game.round.highestBidderId
        : PARTNER_OF[controllerId] === turnPlayer.id
          ? controllerId
          : turnPlayer.id;

    return playCard(engine, actorId, chosenCard.id, zeroTrickPenalty, mode);
  }

  return engine;
}