import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Card, PlayerId, Suit } from './engine/types';
import { getMinValidBid, getValidCards } from './engine/rules';
import {
  collectPendingTrick,
  createMatch,
  PLAYER_ORDER,
  playCard,
  selectTrump,
  startNextRound,
  stepBotTurn,
  submitBid,
  type EngineState,
} from './engine/state';
import {
  createMatchForMode,
  getBidderTeamSummary,
  getTeamScores,
  getTeamTricks,
} from './engine/matchModes';
import {
  getDummyPlayerId,
  getEffectiveControllerId,
  PARTNER_OF,
} from './engine/partnerDummy';
import { evaluateArcadeMission } from './engine/missions';
import {
  buildDynamicStarTargets,
  estimateMaxTricks,
  type MissionDifficulty,
} from './engine/trickPotential';
import {
  clearMatchState,
  loadMatchState,
  loadPlayerStats,
  recordMatchResult,
  saveMatchState,
  type PlayerStats,
} from './engine/storage';
import {
  buyOrEquipBadge,
  buyOrEquipTheme,
  loadArcadeProgress,
  loadArcadeProgressRemote,
  loadUser,
  logoutUser,
  saveArcadeStageResult,
  saveUser,
  type ArcadeProgress,
  type UserProfile,
} from './engine/account';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { ARCADE_REGIONS, type ArcadeStage } from './data/arcade';
import type { BadgeId, TableThemeId } from './data/rewards';
import {
  pickRoamingBots,
  resolveSceneKey,
  TABLE_SCENES,
  type CharacterProfile,
  type TableSceneKey,
} from './data/tableAtmosphere';
import {
  ArcadeMapScreen,
  AuthScreen,
  LobbyScreen,
  QuickSetupScreen,
  StarShopScreen,
  type QuickMatchConfig,
} from './components/LobbyScreens';
import './App.css';

type Screen = 'auth' | 'lobby' | 'arcade_map' | 'quick_setup' | 'shop' | 'game';

interface ActiveSession {
  kind: 'quick' | 'arcade';
  config: QuickMatchConfig;
  stage?: ArcadeStage;
  stageGlobalIndex?: number;
}

interface DragState {
  cardId: string;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
}

const SUIT_META: Record<Suit, { symbol: string; label: string; isRed: boolean }> = {
  spades: { symbol: '♠', label: 'Maça', isRed: false },
  hearts: { symbol: '♥', label: 'Kupa', isRed: true },
  diamonds: { symbol: '♦', label: 'Karo', isRed: true },
  clubs: { symbol: '♣', label: 'Sinek', isRed: false },
};

const PIP_LAYOUTS: Record<number, Array<{ x: number; y: number; invert?: boolean }>> = {
  2: [
    { x: 50, y: 24 },
    { x: 50, y: 76, invert: true },
  ],
  3: [
    { x: 50, y: 22 },
    { x: 50, y: 50 },
    { x: 50, y: 78, invert: true },
  ],
  4: [
    { x: 28, y: 24 },
    { x: 72, y: 24 },
    { x: 28, y: 76, invert: true },
    { x: 72, y: 76, invert: true },
  ],
  5: [
    { x: 28, y: 24 },
    { x: 72, y: 24 },
    { x: 50, y: 50 },
    { x: 28, y: 76, invert: true },
    { x: 72, y: 76, invert: true },
  ],
  6: [
    { x: 28, y: 24 },
    { x: 72, y: 24 },
    { x: 28, y: 50 },
    { x: 72, y: 50 },
    { x: 28, y: 76, invert: true },
    { x: 72, y: 76, invert: true },
  ],
  7: [
    { x: 28, y: 22 },
    { x: 72, y: 22 },
    { x: 50, y: 36 },
    { x: 28, y: 50 },
    { x: 72, y: 50 },
    { x: 28, y: 76, invert: true },
    { x: 72, y: 76, invert: true },
  ],
  8: [
    { x: 28, y: 22 },
    { x: 72, y: 22 },
    { x: 50, y: 36 },
    { x: 28, y: 50 },
    { x: 72, y: 50 },
    { x: 50, y: 64, invert: true },
    { x: 28, y: 78, invert: true },
    { x: 72, y: 78, invert: true },
  ],
  9: [
    { x: 28, y: 20 },
    { x: 72, y: 20 },
    { x: 28, y: 40 },
    { x: 72, y: 40 },
    { x: 50, y: 50 },
    { x: 28, y: 60, invert: true },
    { x: 72, y: 60, invert: true },
    { x: 28, y: 80, invert: true },
    { x: 72, y: 80, invert: true },
  ],
  10: [
    { x: 28, y: 20 },
    { x: 72, y: 20 },
    { x: 50, y: 30 },
    { x: 28, y: 40 },
    { x: 72, y: 40 },
    { x: 28, y: 60, invert: true },
    { x: 72, y: 60, invert: true },
    { x: 50, y: 70, invert: true },
    { x: 28, y: 80, invert: true },
    { x: 72, y: 80, invert: true },
  ],
};

const TRICK_STACK_OFFSETS: Array<{ x: number; y: number; rot: number }> = [
  { x: -24, y: -10, rot: -8 },
  { x: -8, y: -16, rot: -2 },
  { x: 8, y: -8, rot: 4 },
  { x: 18, y: 8, rot: 9 },
];

function formatRank(rank: Card['rank']): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

function getCourtImagePath(card: Card): string | null {
  if (card.rank === 13) return `/cards/k-${card.suit}.jpg`;
  if (card.rank === 12) return `/cards/q-${card.suit}.jpg`;
  if (card.rank === 11) return `/cards/j-${card.suit}.jpg`;
  return null;
}

function normalizeImageSrc(raw?: string): string | undefined {
  const src = raw?.trim();
  if (!src) return undefined;
  if (src.startsWith('http') || src.startsWith('data:') || src.startsWith('/')) {
    return src;
  }
  return `/${src}`;
}

function toNumericSeed(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const text = String(value ?? '');
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function resolveStageDifficulty(stage: ArcadeStage): MissionDifficulty {
  const maybeDifficulty = (stage as { difficulty?: string }).difficulty;
  if (
    maybeDifficulty === 'easy' ||
    maybeDifficulty === 'normal' ||
    maybeDifficulty === 'hard'
  ) {
    return maybeDifficulty;
  }
  if (stage.isFullMatch) return 'hard';
  const regionNum = toNumericSeed(stage.regionId);
  if (regionNum >= 3) return 'hard';
  if (regionNum >= 2) return 'normal';
  return 'easy';
}

function resolveQuickSceneKey(
  config: QuickMatchConfig,
  equippedTheme: TableThemeId,
): TableSceneKey {
  if (config.sceneKey === 'auto') {
    return resolveSceneKey(undefined, equippedTheme);
  }
  if (config.sceneKey in TABLE_SCENES) {
    return config.sceneKey as TableSceneKey;
  }
  return resolveSceneKey(config.sceneKey, equippedTheme);
}

function applyRoamingBotsToEngine(
  engineState: EngineState,
  bots: Record<Exclude<PlayerId, 'south'>, CharacterProfile>,
): EngineState {
  return {
    ...engineState,
    game: {
      ...engineState.game,
      players: {
        ...engineState.game.players,
        west: { ...engineState.game.players.west, name: bots.west.name },
        north: { ...engineState.game.players.north, name: bots.north.name },
        east: { ...engineState.game.players.east, name: bots.east.name },
      },
    },
  };
}

function resolveTrickWinnerId(pendingTrick: unknown): PlayerId | null {
  if (!pendingTrick || typeof pendingTrick !== 'object') return null;
  const obj = pendingTrick as Record<string, unknown>;
  const candidate = obj.winnerId ?? obj.winner ?? obj.playerId;
  if (
    candidate === 'north' ||
    candidate === 'west' ||
    candidate === 'east' ||
    candidate === 'south'
  ) {
    return candidate;
  }
  return null;
}

function App() {
  const initialUser = loadUser();
  const [user, setUser] = useState<UserProfile | null>(initialUser);
  const [screen, setScreen] = useState<Screen>(initialUser ? 'lobby' : 'auth');
  const [progress, setProgress] = useState<ArcadeProgress>(() =>
    loadArcadeProgress(initialUser),
  );
  const [shopFeedback, setShopFeedback] = useState('');
  const [session, setSession] = useState<ActiveSession>({
    kind: 'quick',
    config: {
      mode: 'single_auction',
      endType: 'score',
      targetScore: 51,
      maxRounds: 5,
      sceneKey: 'auto',
    },
  });

  const [engine, setEngine] = useState<EngineState>(
    () => loadMatchState() ?? createMatch(51),
  );
  const [isDealing, setIsDealing] = useState(false);
  const [isCollectingTrick, setIsCollectingTrick] = useState(false);
  const [collectingWinnerId, setCollectingWinnerId] = useState<PlayerId | null>(null);
  const [isScoreDrawerOpen, setIsScoreDrawerOpen] = useState(false);
  const [stats, setStats] = useState<PlayerStats>(() => loadPlayerStats());
  const [earnedStageStars, setEarnedStageStars] = useState<number | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [userAvatarFailed, setUserAvatarFailed] = useState(false);
  const recordedMatchRef = useRef(false);
  const recordedArcadeRef = useRef(false);
  const roamCounterRef = useRef(1);
  const collectTimerRef = useRef<number | null>(null);
  const autoCollectTimerRef = useRef<number | null>(null);

  const { game, trumpBroken, lastRoundDeltas, pendingTrick } = engine;
  const { round, players, phase } = game;

  useEffect(() => {
    const preventGesture = (e: Event) => {
      e.preventDefault();
    };
    const preventMultiTouch = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    };
    let lastTouchEnd = 0;
    const preventDoubleTap = (e: TouchEvent) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 280) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    };

    document.addEventListener('gesturestart', preventGesture, { passive: false });
    document.addEventListener('gesturechange', preventGesture, { passive: false });
    document.addEventListener('gestureend', preventGesture, { passive: false });
    document.addEventListener('touchstart', preventMultiTouch, { passive: false });
    document.addEventListener('touchend', preventDoubleTap, { passive: false });

    return () => {
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('gestureend', preventGesture);
      document.removeEventListener('touchstart', preventMultiTouch);
      document.removeEventListener('touchend', preventDoubleTap);
    };
  }, []);

  const activeRegion = useMemo(() => {
    if (session.kind !== 'arcade' || !session.stage) return null;
    return (
      ARCADE_REGIONS.find((r) => r.id === session.stage?.regionId) ?? null
    );
  }, [session]);

  const activeSceneKey: TableSceneKey = useMemo(() => {
    if (session.kind === 'quick') {
      return resolveQuickSceneKey(session.config, progress.equippedTheme);
    }
    return resolveSceneKey(activeRegion?.themeKey, progress.equippedTheme);
  }, [session, activeRegion?.themeKey, progress.equippedTheme]);

  const activeScene = TABLE_SCENES[activeSceneKey] ?? TABLE_SCENES.student_flat;

  const [roamingBots, setRoamingBots] = useState<
    Record<Exclude<PlayerId, 'south'>, CharacterProfile>
  >(() => pickRoamingBots(activeSceneKey, 1));

  const humanPlayer = players.south;
  const themeClass = `theme-${activeSceneKey}`;
  const activeMode =
    session.kind === 'arcade' ? 'single_auction' : session.config.mode;
  const isPairedAuction = activeMode === 'paired_auction';

  const dummyPlayerId = useMemo<PlayerId | null>(() => {
    if (!isPairedAuction || !round.highestBidderId) return null;
    if (phase === 'bidding' || phase === 'trump_selection') return null;
    return (
      getDummyPlayerId({
        mode: 'paired_auction',
        highestBidderId: round.highestBidderId,
        turnId: round.turnId,
        phase: 'playing',
      }) ?? PARTNER_OF[round.highestBidderId]
    );
  }, [isPairedAuction, round.highestBidderId, round.turnId, phase]);

  const effectiveControllerId = useMemo(
    () =>
      getEffectiveControllerId({
        mode: isPairedAuction ? 'paired_auction' : 'single_auction',
        highestBidderId: round.highestBidderId,
        turnId: round.turnId,
        phase,
      }),
    [isPairedAuction, round.highestBidderId, round.turnId, phase],
  );

  const isSouthControllingDummy =
    isPairedAuction &&
    phase === 'playing' &&
    round.highestBidderId === 'south' &&
    dummyPlayerId === 'north' &&
    round.turnId === 'north';

  const isSouthDummy = isPairedAuction && dummyPlayerId === 'south';

  const activeHandPlayerId: PlayerId = isSouthControllingDummy ? 'north' : 'south';
  const activeHandPlayer = players[activeHandPlayerId];

  const exposedDummyPlayer = useMemo(() => {
    if (!dummyPlayerId || phase === 'bidding' || phase === 'trump_selection') {
      return null;
    }
    return players[dummyPlayerId];
  }, [dummyPlayerId, phase, players]);

  const userAvatarUrl = useMemo(() => {
    if (!user) return undefined;
    const raw =
      (user as { avatarUrl?: string; avatar_url?: string }).avatarUrl ??
      (user as { avatarUrl?: string; avatar_url?: string }).avatar_url;
    return normalizeImageSrc(raw);
  }, [user]);

  const equippedBadgeIcon = useMemo(() => {
    if (!progress.equippedBadge) return null;
    const badgeIcons: Record<string, string> = {
      veteran: '🏅',
      master: '👑',
      shark: '🦈',
      vip: '💎',
      rookie: '🌱',
      ace: '🃏',
      legend: '🔥',
    };
    return badgeIcons[String(progress.equippedBadge)] ?? '★';
  }, [progress.equippedBadge]);

  useEffect(() => {
    setUserAvatarFailed(false);
  }, [userAvatarUrl]);

  const triggerDealAnimation = () => {
    setSelectedCardId(null);
    setDragState(null);
    setIsDealing(true);
    window.setTimeout(() => {
      setIsDealing(false);
    }, 950);
  };

  useEffect(() => {
    return () => {
      if (collectTimerRef.current !== null) {
        window.clearTimeout(collectTimerRef.current);
      }
      if (autoCollectTimerRef.current !== null) {
        window.clearTimeout(autoCollectTimerRef.current);
      }
    };
  }, []);

  const handleCollectTrick = useCallback(() => {
    if (!pendingTrick || isCollectingTrick) return;
    if (autoCollectTimerRef.current !== null) {
      window.clearTimeout(autoCollectTimerRef.current);
      autoCollectTimerRef.current = null;
    }
    const winnerId = resolveTrickWinnerId(pendingTrick) ?? round.turnId;
    setCollectingWinnerId(winnerId);
    setIsCollectingTrick(true);
    if (collectTimerRef.current !== null) {
      window.clearTimeout(collectTimerRef.current);
    }
    collectTimerRef.current = window.setTimeout(() => {
      setEngine((prev) => collectPendingTrick(prev, false, activeMode));
      setIsCollectingTrick(false);
      setCollectingWinnerId(null);
      collectTimerRef.current = null;
    }, 760);
  }, [pendingTrick, isCollectingTrick, activeMode, round.turnId]);

  useEffect(() => {
    if (!pendingTrick || isCollectingTrick) return;
    autoCollectTimerRef.current = window.setTimeout(() => {
      autoCollectTimerRef.current = null;
      handleCollectTrick();
    }, 1000);

    return () => {
      if (autoCollectTimerRef.current !== null) {
        window.clearTimeout(autoCollectTimerRef.current);
        autoCollectTimerRef.current = null;
      }
    };
  }, [pendingTrick, isCollectingTrick, handleCollectTrick]);

  useEffect(() => {
    if (
      isDealing ||
      pendingTrick ||
      isCollectingTrick ||
      phase !== 'playing' ||
      effectiveControllerId !== 'south'
    ) {
      setSelectedCardId(null);
      setDragState(null);
    }
  }, [
    isDealing,
    pendingTrick,
    isCollectingTrick,
    phase,
    effectiveControllerId,
  ]);

  useEffect(() => {
    if (!initialUser || initialUser.isGuest) return;
    let cancelled = false;
    void loadArcadeProgressRemote(initialUser).then((remoteProgress) => {
      if (!cancelled) {
        setProgress(remoteProgress);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    const { data } = supabase.auth.onAuthStateChange((event, authSession) => {
      if (event === 'SIGNED_OUT') {
        logoutUser();
        setUser(null);
        setProgress(loadArcadeProgress(null));
        setScreen('auth');
        return;
      }

      if (
        (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') &&
        authSession?.user
      ) {
        const syncedUser: UserProfile = {
          id: authSession.user.id,
          username:
            (authSession.user.user_metadata?.username as string | undefined) ??
            authSession.user.email?.split('@')[0] ??
            'Oyuncu',
          isGuest: false,
        };
        saveUser(syncedUser);
        setUser(syncedUser);
        void loadArcadeProgressRemote(syncedUser).then((remoteProgress) => {
          setProgress(remoteProgress);
        });
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (user && !user.isGuest && screen === 'game') {
      saveMatchState(engine);
    }
  }, [engine, user, screen]);

  useEffect(() => {
    if (
      session.kind === 'quick' &&
      phase === 'match_over' &&
      !recordedMatchRef.current &&
      user &&
      !user.isGuest
    ) {
      recordedMatchRef.current = true;
      setStats(recordMatchResult(engine));
    }
  }, [phase, engine, session.kind, user]);

  useEffect(() => {
    if (
      session.kind !== 'arcade' ||
      session.stage === undefined ||
      session.stageGlobalIndex === undefined ||
      recordedArcadeRef.current ||
      !user
    ) {
      return;
    }

    const shouldFinishArcade = session.stage.isFullMatch
      ? phase === 'match_over'
      : phase === 'round_over';

    if (!shouldFinishArcade) return;

    recordedArcadeRef.current = true;
    const tricks = players.south.tricksWon;
    const score = players.south.score;
    const targets = session.stage.starTargets;
    const stars = session.stage.isFullMatch
      ? score >= 51
        ? 3
        : score >= 31
          ? 2
          : score >= 11
            ? 1
            : 0
      : tricks >= targets[2]
        ? 3
        : tricks >= targets[1]
          ? 2
          : tricks >= targets[0]
            ? 1
            : 0;
    setEarnedStageStars(stars);

    const missionPassed = session.stage.isFullMatch
      ? score >= 51
      : evaluateArcadeMission(session.stage, tricks, score, trumpBroken).passed;

    const nextProgress = saveArcadeStageResult(
      user,
      session.stage.id,
      session.stageGlobalIndex,
      tricks,
      score,
      targets,
      session.stage.regionId,
      session.stage.tableNumber,
      missionPassed,
    );
    setProgress(nextProgress);
  }, [phase, session, players.south, trumpBroken, user]);

  useEffect(() => {
    if (screen !== 'game') return;
    if (isDealing || pendingTrick || isCollectingTrick) return;
    if (phase === 'round_over' || phase === 'match_over') return;

    const controller = players[effectiveControllerId];
    if (!controller || controller.isHuman) return;

    const timer = window.setTimeout(() => {
      setEngine((prev) => stepBotTurn(prev, activeMode));
    }, 950);

    return () => window.clearTimeout(timer);
  }, [
    screen,
    isDealing,
    pendingTrick,
    isCollectingTrick,
    phase,
    effectiveControllerId,
    players,
    round.turnId,
    round.trickNumber,
    round.currentTrick.length,
    round.bidHistory.length,
    activeMode,
  ]);

  const validCardIds = useMemo(() => {
    if (
      isDealing ||
      pendingTrick ||
      isCollectingTrick ||
      phase !== 'playing' ||
      effectiveControllerId !== 'south' ||
      isSouthDummy ||
      !round.trumpSuit
    ) {
      return new Set<string>();
    }
    const valid = getValidCards(
      activeHandPlayer.hand,
      round.currentTrick,
      round.trumpSuit,
      trumpBroken,
    );
    return new Set(valid.map((c) => c.id));
  }, [
    isDealing,
    pendingTrick,
    isCollectingTrick,
    phase,
    effectiveControllerId,
    isSouthDummy,
    round.trumpSuit,
    round.currentTrick,
    activeHandPlayer.hand,
    trumpBroken,
  ]);

  const baseMinBid = isPairedAuction ? 8 : 5;
  const minBid = getMinValidBid(round.highestBid, baseMinBid);
  const bidOptions = useMemo(() => {
    const list: number[] = [];
    for (let b = minBid; b <= 13; b++) list.push(b);
    return list;
  }, [minBid]);

  const bidFeedItems = useMemo(() => {
    if (phase !== 'bidding' && phase !== 'trump_selection') return [];
    return round.bidHistory.slice(-4).map((entry, idx) => {
      const pid = entry.playerId;
      const name =
        pid === 'south'
          ? user?.username.split(' ')[0] ?? 'Sen'
          : players[pid].name.split(' ')[0];
      const text = entry.amount === 0 ? 'Pas' : `${entry.amount}`;
      return { key: `${pid}-${idx}`, label: `${name}: ${text}` };
    });
  }, [phase, round.bidHistory, players, user?.username]);

  const handleLogin = (profile: UserProfile) => {
    saveUser(profile);
    setUser(profile);
    const localProgress = loadArcadeProgress(profile);
    setProgress(localProgress);
    setShopFeedback('');
    setScreen('lobby');

    if (!profile.isGuest) {
      void loadArcadeProgressRemote(profile).then((remoteProgress) => {
        setProgress(remoteProgress);
      });
    }
  };

  const handleLogout = () => {
    logoutUser();
    setUser(null);
    setProgress(loadArcadeProgress(null));
    setShopFeedback('');
    setScreen('auth');
  };

  const handleSelectTheme = (themeId: TableThemeId, cost: number) => {
    if (!user) return;
    const res = buyOrEquipTheme(user, themeId, cost);
    setProgress(res.progress);
    setShopFeedback(res.ok ? 'Masa teması güncellendi.' : (res.error ?? ''));
  };

  const handleSelectBadge = (badgeId: BadgeId, cost: number) => {
    if (!user) return;
    const res = buyOrEquipBadge(user, badgeId, cost);
    setProgress(res.progress);
    setShopFeedback(res.ok ? 'Profil rozeti güncellendi.' : (res.error ?? ''));
  };

  const handleStartQuickMatch = (config: QuickMatchConfig) => {
    recordedMatchRef.current = false;
    recordedArcadeRef.current = false;
    setEarnedStageStars(null);
    setIsCollectingTrick(false);
    setCollectingWinnerId(null);
    setSession({ kind: 'quick', config });

    const sceneKey = resolveQuickSceneKey(config, progress.equippedTheme);
    roamCounterRef.current += 1;
    const nextBots = pickRoamingBots(sceneKey, roamCounterRef.current);
    setRoamingBots(nextBots);

    const baseEngine = createMatchForMode(
      config.mode,
      config.endType === 'score' ? config.targetScore : 999,
    );
    setEngine(applyRoamingBotsToEngine(baseEngine, nextBots));
    triggerDealAnimation();
    setScreen('game');
  };

  const handleStartArcadeStage = (stage: ArcadeStage, globalIndex: number) => {
    recordedMatchRef.current = false;
    recordedArcadeRef.current = false;
    setEarnedStageStars(null);
    setIsCollectingTrick(false);
    setCollectingWinnerId(null);

    const region = ARCADE_REGIONS.find((r) => r.id === stage.regionId);
    const sceneKey = resolveSceneKey(region?.themeKey, progress.equippedTheme);
    roamCounterRef.current += 1;
    const stageSeed = toNumericSeed(stage.id);
    const nextBots = pickRoamingBots(
      sceneKey,
      roamCounterRef.current + stageSeed,
    );
    setRoamingBots(nextBots);

    const isFullMatch = Boolean(stage.isFullMatch);
    const baseEngine = createMatch(isFullMatch ? 51 : 999, stage.seed);
    const maxTricks = estimateMaxTricks(
      baseEngine.game.players.south.hand,
      stage.trumpSuit,
    );
    const difficulty = resolveStageDifficulty(stage);
    const dynamicTargets = buildDynamicStarTargets(maxTricks, difficulty);

    const tunedStage: ArcadeStage = {
      ...stage,
      starTargets: dynamicTargets,
      missionLabel: isFullMatch
        ? `Final Maçı (51 Puan) • İlk el maks: ${maxTricks}`
        : `Hedef: ${dynamicTargets[0]}★ / ${dynamicTargets[1]}★★ / ${dynamicTargets[2]}★★★ (Maks: ${maxTricks})`,
    };

    setSession({
      kind: 'arcade',
      config: {
        mode: 'single_auction',
        endType: isFullMatch ? 'score' : 'rounds',
        targetScore: isFullMatch ? 51 : 999,
        maxRounds: isFullMatch ? 99 : 1,
        sceneKey: 'auto',
      },
      stage: tunedStage,
      stageGlobalIndex: globalIndex,
    });

    const configured = applyRoamingBotsToEngine(
      {
        ...baseEngine,
        game: {
          ...baseEngine.game,
          phase: 'playing',
          round: {
            ...baseEngine.game.round,
            highestBidderId: 'south',
            highestBid: dynamicTargets[0],
            trumpSuit: stage.trumpSuit,
            turnId: 'south',
          },
        },
        statusMessage: `${stage.regionId}. Bölge • ${tunedStage.title} — ${tunedStage.missionLabel}`,
      },
      nextBots,
    );
    setEngine(configured);
    triggerDealAnimation();
    setScreen('game');
  };

  const handleRestartMatch = () => {
    recordedMatchRef.current = false;
    recordedArcadeRef.current = false;
    setEarnedStageStars(null);
    setIsCollectingTrick(false);
    setCollectingWinnerId(null);
    if (
      session.kind === 'arcade' &&
      session.stage &&
      session.stageGlobalIndex !== undefined
    ) {
      handleStartArcadeStage(session.stage, session.stageGlobalIndex);
      return;
    }
    clearMatchState();
    roamCounterRef.current += 1;
    const nextBots = pickRoamingBots(activeSceneKey, roamCounterRef.current);
    setRoamingBots(nextBots);
    const baseEngine = createMatchForMode(
      session.config.mode,
      session.config.endType === 'score' ? session.config.targetScore : 999,
    );
    setEngine(applyRoamingBotsToEngine(baseEngine, nextBots));
    triggerDealAnimation();
  };

  const handleNextRound = () => {
    if (
      session.kind === 'quick' &&
      session.config.endType === 'rounds' &&
      round.roundNumber >= session.config.maxRounds
    ) {
      setEngine((prev) => ({
        ...prev,
        game: { ...prev.game, phase: 'match_over' },
      }));
      return;
    }
    roamCounterRef.current += 1;
    const nextBots = pickRoamingBots(activeSceneKey, roamCounterRef.current);
    setRoamingBots(nextBots);
    setEngine((prev) =>
      applyRoamingBotsToEngine(startNextRound(prev), nextBots),
    );
    triggerDealAnimation();
  };

  const playHumanCard = (cardId: string) => {
    setSelectedCardId(null);
    setDragState(null);
    setEngine((prev) => playCard(prev, 'south', cardId, false, activeMode));
  };

  const trumpMeta = round.trumpSuit ? SUIT_META[round.trumpSuit] : null;
  const teamScores = getTeamScores({
    south: players.south.score,
    north: players.north.score,
    west: players.west.score,
    east: players.east.score,
  });
  const teamTricks = getTeamTricks(players);
  const bidderTeamSummary = isPairedAuction
    ? getBidderTeamSummary(players, round.highestBidderId, round.highestBid)
    : null;

  const pairedContractStatus = useMemo(() => {
    if (!isPairedAuction || !bidderTeamSummary) return null;

    const bidderDelta =
      lastRoundDeltas?.[round.highestBidderId ?? 'south'] ?? null;

    if (
      bidderDelta !== null &&
      (phase === 'round_over' || phase === 'match_over')
    ) {
      const succeeded = bidderDelta >= 0;
      return {
        team: bidderTeamSummary.team,
        label: bidderTeamSummary.label,
        target: bidderTeamSummary.target,
        tricks: bidderTeamSummary.tricks,
        succeeded,
        badgeText: succeeded
          ? `Tuttu +${bidderTeamSummary.target}`
          : `Battı -${bidderTeamSummary.target}`,
        tone: succeeded ? 'success' : 'danger',
      } as const;
    }

    return {
      team: bidderTeamSummary.team,
      label: bidderTeamSummary.label,
      target: bidderTeamSummary.target,
      tricks: bidderTeamSummary.tricks,
      succeeded: bidderTeamSummary.tricks >= bidderTeamSummary.target,
      badgeText: `Hedef ${bidderTeamSummary.target}`,
      tone: 'neutral',
    } as const;
  }, [
    isPairedAuction,
    bidderTeamSummary,
    lastRoundDeltas,
    round.highestBidderId,
    phase,
  ]);

  const pairedMatchWinnerLabel = useMemo(() => {
    if (!isPairedAuction || phase !== 'match_over') return null;
    const nsName = `${user?.username ?? 'Sen'} + ${players.north.name.split(' ')[0]}`;
    const ewName = `${players.west.name.split(' ')[0]} + ${players.east.name.split(' ')[0]}`;
    if (teamScores.ns === teamScores.ew) {
      return `Berabere (${teamScores.ns} - ${teamScores.ew})`;
    }
    if (teamScores.ns > teamScores.ew) {
      return `Kazanan: ${nsName} (${teamScores.ns} - ${teamScores.ew})`;
    }
    return `Kazanan: ${ewName} (${teamScores.ew} - ${teamScores.ns})`;
  }, [isPairedAuction, phase, user?.username, players, teamScores]);

  if (screen === 'auth' || !user) {
    return (
      <div className={`batak-shell lobby-shell ${themeClass}`}>
        <AuthScreen onLogin={handleLogin} />
      </div>
    );
  }

  if (screen === 'lobby') {
    return (
      <div className={`batak-shell lobby-shell ${themeClass}`}>
        <LobbyScreen
          user={user}
          progress={progress}
          onOpenArcade={() => setScreen('arcade_map')}
          onOpenQuickSetup={() => setScreen('quick_setup')}
          onOpenShop={() => {
            setShopFeedback('');
            setScreen('shop');
          }}
          onLogout={handleLogout}
        />
      </div>
    );
  }

  if (screen === 'shop') {
    return (
      <div className={`batak-shell lobby-shell ${themeClass}`}>
        <StarShopScreen
          user={user}
          progress={progress}
          onBack={() => setScreen('lobby')}
          onSelectTheme={handleSelectTheme}
          onSelectBadge={handleSelectBadge}
          feedback={shopFeedback}
        />
      </div>
    );
  }

  if (screen === 'arcade_map') {
    return (
      <div className={`batak-shell lobby-shell ${themeClass}`}>
        <ArcadeMapScreen
          user={user}
          progress={progress}
          onBack={() => setScreen('lobby')}
          onStartStage={handleStartArcadeStage}
        />
      </div>
    );
  }

  if (screen === 'quick_setup') {
    return (
      <div className={`batak-shell lobby-shell ${themeClass}`}>
        <QuickSetupScreen
          onBack={() => setScreen('lobby')}
          onStartQuickMatch={handleStartQuickMatch}
        />
      </div>
    );
  }

  const getBotProfile = (pid: PlayerId): CharacterProfile | undefined => {
    if (pid === 'south') return undefined;
    return roamingBots[pid];
  };

  const isArcadeFinalOver =
    session.kind === 'arcade' &&
    (session.stage?.isFullMatch ? phase === 'match_over' : phase === 'round_over');

  const isSouthTurnToPlay =
    !isDealing &&
    !pendingTrick &&
    !isCollectingTrick &&
    phase === 'playing' &&
    effectiveControllerId === 'south' &&
    !isSouthDummy;

  const orderedTrick = round.currentTrick;

  return (
    <div
      className={`batak-shell ${themeClass}`}
      onClickCapture={(e) => {
        if (!pendingTrick) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-no-collect="true"]')) return;
        e.preventDefault();
        e.stopPropagation();
        handleCollectTrick();
      }}
    >
      <header className="batak-header">
        <div>
          <div className="batak-meta">
            <span>{activeScene.title}</span>
            <span>•</span>
            <span>
              {session.kind === 'arcade' && session.stage
                ? `${session.stage.regionId}. Bölge • ${session.stage.title}`
                : `Tur ${round.roundNumber}`}
            </span>
            <span>•</span>
            <span>El {round.trickNumber}/13</span>
            {(session.stage?.isFullMatch ||
              (session.kind === 'quick' && session.config.endType === 'score')) && (
              <>
                <span>•</span>
                <span>Hedef: {game.targetScore}</span>
              </>
            )}
          </div>
        </div>

        <div className="batak-header-actions">
          <div
            className={`batak-trump-badge ${
              trumpMeta ? (trumpMeta.isRed ? 'active-red' : 'active-dark') : ''
            }`}
          >
            Koz:{' '}
            {trumpMeta ? (
              <strong>
                {trumpMeta.symbol} {trumpMeta.label}
              </strong>
            ) : (
              <span>Belirsiz</span>
            )}
          </div>
          <div className="batak-header-buttons" data-no-collect="true">
            <button
              type="button"
              onClick={() =>
                setScreen(session.kind === 'arcade' ? 'arcade_map' : 'lobby')
              }
            >
              Çık
            </button>
            <button
              type="button"
              aria-expanded={isScoreDrawerOpen}
              onClick={() => setIsScoreDrawerOpen((open) => !open)}
            >
              Skor
            </button>
            <button type="button" onClick={handleRestartMatch}>
              Yeni
            </button>
          </div>
        </div>
      </header>

      <main className="batak-main">
        <section className="batak-table batak-table-3d">
          <div className="batak-north-seat">
            <PlayerBadge
              player={players.north}
              profile={getBotProfile('north')}
              isTurn={
                !isDealing &&
                !pendingTrick &&
                !isCollectingTrick &&
                phase !== 'round_over' &&
                phase !== 'match_over' &&
                round.turnId === 'north'
              }
              isBidder={round.highestBidderId === 'north'}
              isDummy={dummyPlayerId === 'north'}
              highestBid={round.highestBid}
            />
            {exposedDummyPlayer && dummyPlayerId === 'north' && (
              <DummySeatHand
                player={exposedDummyPlayer}
                position="north"
                canPlay={isSouthControllingDummy}
                validCardIds={validCardIds}
                trumpSuit={round.trumpSuit}
                onPlayCard={playHumanCard}
              />
            )}
          </div>

          <div className="batak-middle-row">
            <div className="batak-side-seat pos-west">
              <PlayerBadge
                player={players.west}
                profile={getBotProfile('west')}
                isTurn={
                  !isDealing &&
                  !pendingTrick &&
                  !isCollectingTrick &&
                  phase !== 'round_over' &&
                  phase !== 'match_over' &&
                  round.turnId === 'west'
                }
                isBidder={round.highestBidderId === 'west'}
                isDummy={dummyPlayerId === 'west'}
                highestBid={round.highestBid}
              />
              {exposedDummyPlayer && dummyPlayerId === 'west' && (
                <DummySeatHand
                  player={exposedDummyPlayer}
                  position="west"
                  canPlay={false}
                  validCardIds={validCardIds}
                  trumpSuit={round.trumpSuit}
                  onPlayCard={playHumanCard}
                />
              )}
            </div>

            <div
              className={`batak-trick-zone ${
                pendingTrick ? 'awaiting-collect' : ''
              } ${
                isCollectingTrick
                  ? `collecting winner-${collectingWinnerId ?? 'south'}`
                  : ''
              }`}
            >
              {orderedTrick.map((play, idx) => {
                const offset =
                  TRICK_STACK_OFFSETS[idx % TRICK_STACK_OFFSETS.length];
                return (
                  <div
                    key={`${play.playerId}-${play.card.id}`}
                    className={`batak-trick-slot from-${play.playerId}`}
                    style={
                      {
                        zIndex: idx + 1,
                        '--stack-x': `${offset.x}px`,
                        '--stack-y': `${offset.y}px`,
                        '--stack-rot': `${offset.rot}deg`,
                      } as React.CSSProperties
                    }
                  >
                    <CardFace
                      card={play.card}
                      isTrump={round.trumpSuit === play.card.suit}
                    />
                  </div>
                );
              })}
            </div>

            <div className="batak-side-seat pos-east">
              <PlayerBadge
                player={players.east}
                profile={getBotProfile('east')}
                isTurn={
                  !isDealing &&
                  !pendingTrick &&
                  !isCollectingTrick &&
                  phase !== 'round_over' &&
                  phase !== 'match_over' &&
                  round.turnId === 'east'
                }
                isBidder={round.highestBidderId === 'east'}
                isDummy={dummyPlayerId === 'east'}
                highestBid={round.highestBid}
              />
              {exposedDummyPlayer && dummyPlayerId === 'east' && (
                <DummySeatHand
                  player={exposedDummyPlayer}
                  position="east"
                  canPlay={false}
                  validCardIds={validCardIds}
                  trumpSuit={round.trumpSuit}
                  onPlayCard={playHumanCard}
                />
              )}
            </div>
          </div>

          {!isDealing &&
            !pendingTrick &&
            !isCollectingTrick &&
            phase === 'bidding' &&
            round.turnId === 'south' && (
              <div className="batak-panel" data-no-collect="true">
                <span>İhalen (Min {minBid > 13 ? '-' : minBid}):</span>
                <button
                  type="button"
                  onClick={() =>
                    setEngine((prev) => submitBid(prev, 'south', 0, activeMode))
                  }
                >
                  Pas
                </button>
                {bidOptions.map((bid) => (
                  <button
                    key={bid}
                    type="button"
                    onClick={() =>
                      setEngine((prev) => submitBid(prev, 'south', bid, activeMode))
                    }
                  >
                    {bid}
                  </button>
                ))}
              </div>
            )}

          {!isDealing &&
            !pendingTrick &&
            !isCollectingTrick &&
            phase === 'trump_selection' &&
            round.highestBidderId === 'south' && (
              <div className="batak-panel" data-no-collect="true">
                <span>Koz Seç (Seçimden sonra ortak elini açar):</span>
                {(Object.keys(SUIT_META) as Suit[]).map((suit) => (
                  <button
                    key={suit}
                    type="button"
                    onClick={() =>
                      setEngine((prev) => selectTrump(prev, 'south', suit))
                    }
                  >
                    {SUIT_META[suit].symbol} {SUIT_META[suit].label}
                  </button>
                ))}
              </div>
            )}

          {session.kind === 'arcade' &&
            session.stage?.isFullMatch &&
            phase === 'round_over' && (
              <div className="batak-panel" data-no-collect="true">
                <div>
                  <strong>
                    Tur {round.roundNumber} Bitti • Puanın: {humanPlayer.score}/
                    {game.targetScore}
                  </strong>
                </div>
                <button type="button" onClick={handleNextRound}>
                  Sonraki Tur
                </button>
              </div>
            )}

          {(isArcadeFinalOver ||
            (session.kind === 'quick' &&
              (phase === 'round_over' || phase === 'match_over'))) && (
            <div className="batak-panel" data-no-collect="true">
              <div>
                <strong>
                  {session.kind === 'arcade'
                    ? `Kazandığın Yıldız: ${'★'.repeat(earnedStageStars ?? 0)}${'☆'.repeat(3 - (earnedStageStars ?? 0))} (${humanPlayer.score} puan)`
                    : phase === 'match_over'
                      ? pairedMatchWinnerLabel ?? 'Maç Tamamlandı'
                      : `Tur ${round.roundNumber} Özeti`}
                </strong>

                {isPairedAuction && pairedContractStatus && (
                  <div className="batak-deltas">
                    <span className={`contract-badge is-${pairedContractStatus.tone}`}>
                      {pairedContractStatus.label}: {pairedContractStatus.badgeText} (
                      {pairedContractStatus.tricks}/{pairedContractStatus.target} el)
                    </span>
                  </div>
                )}

                {lastRoundDeltas && (
                  <div className="batak-deltas">
                    {isPairedAuction ? (
                      <>
                        <span>
                          {players.south.name.split(' ')[0]} +{' '}
                          {players.north.name.split(' ')[0]}: Toplam {teamTricks.ns}{' '}
                          el (
                          {lastRoundDeltas.south >= 0
                            ? `+${lastRoundDeltas.south}`
                            : lastRoundDeltas.south}
                          )
                        </span>
                        <span>
                          {players.west.name.split(' ')[0]} +{' '}
                          {players.east.name.split(' ')[0]}: Toplam {teamTricks.ew}{' '}
                          el (
                          {lastRoundDeltas.west >= 0
                            ? `+${lastRoundDeltas.west}`
                            : lastRoundDeltas.west}
                          )
                        </span>
                      </>
                    ) : (
                      PLAYER_ORDER.map((id) => {
                        const d = lastRoundDeltas[id];
                        return (
                          <span key={id}>
                            {players[id].name.split(' ')[0]}:{' '}
                            {d >= 0 ? `+${d}` : d}
                          </span>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {session.kind === 'arcade' ? (
                <button type="button" onClick={() => setScreen('arcade_map')}>
                  Haritaya Dön
                </button>
              ) : phase === 'round_over' ? (
                <button type="button" onClick={handleNextRound}>
                  Sonraki Tur
                </button>
              ) : (
                <button type="button" onClick={handleRestartMatch}>
                  Tekrar Oyna
                </button>
              )}
            </div>
          )}
        </section>
      </main>

      {isScoreDrawerOpen && (
        <div
          className="batak-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Skor Tablosu"
          data-no-collect="true"
          onClick={() => setIsScoreDrawerOpen(false)}
        >
          <aside className="batak-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="batak-drawer-head">
              <h2>Skor Tablosu</h2>
              <button
                type="button"
                onClick={() => setIsScoreDrawerOpen(false)}
              >
                Kapat
              </button>
            </div>

            {isPairedAuction && (
              <div className="batak-stats-grid">
                <div>
                  <span>
                    {user.username} + {players.north.name.split(' ')[0]}
                  </span>
                  <strong>
                    {teamScores.ns} ({teamTricks.ns} el)
                  </strong>
                </div>
                <div>
                  <span>
                    {players.west.name.split(' ')[0]} +{' '}
                    {players.east.name.split(' ')[0]}
                  </span>
                  <strong>
                    {teamScores.ew} ({teamTricks.ew} el)
                  </strong>
                </div>
                <div>
                  <span>İhale Hedefi</span>
                  <strong>
                    {bidderTeamSummary
                      ? `${bidderTeamSummary.label}: ${bidderTeamSummary.target}`
                      : '-'}
                  </strong>
                </div>
              </div>
            )}

            <table>
              <thead>
                <tr>
                  <th>{isPairedAuction ? 'Takım' : 'Oyuncu'}</th>
                  <th>{isPairedAuction ? 'Hedef' : 'İhale'}</th>
                  <th>{isPairedAuction ? 'Toplam El' : 'El'}</th>
                  <th>Puan</th>
                </tr>
              </thead>
              <tbody>
                {isPairedAuction ? (
                  <>
                    <tr>
                      <td>
                        {user.username} + {players.north.name.split(' ')[0]}
                        {pairedContractStatus?.team === 'ns' && (
                          <span className={`contract-badge is-${pairedContractStatus.tone}`}>
                            ★ {pairedContractStatus.badgeText}
                          </span>
                        )}
                      </td>
                      <td>
                        {pairedContractStatus?.team === 'ns'
                          ? pairedContractStatus.target
                          : '-'}
                      </td>
                      <td>{teamTricks.ns}</td>
                      <td>{teamScores.ns}</td>
                    </tr>
                    <tr>
                      <td>
                        {players.west.name.split(' ')[0]} +{' '}
                        {players.east.name.split(' ')[0]}
                        {pairedContractStatus?.team === 'ew' && (
                          <span className={`contract-badge is-${pairedContractStatus.tone}`}>
                            ★ {pairedContractStatus.badgeText}
                          </span>
                        )}
                      </td>
                      <td>
                        {pairedContractStatus?.team === 'ew'
                          ? pairedContractStatus.target
                          : '-'}
                      </td>
                      <td>{teamTricks.ew}</td>
                      <td>{teamScores.ew}</td>
                    </tr>
                  </>
                ) : (
                  PLAYER_ORDER.map((id) => {
                    const p = players[id];
                    const isBidder = round.highestBidderId === id;
                    const isDummyRow = dummyPlayerId === id;
                    return (
                      <tr key={id}>
                        <td>
                          {id === 'south' ? user.username : p.name.split(' ')[0]}
                          {isBidder && ' ★'}
                          {isDummyRow && ' (Açık)'}
                        </td>
                        <td>
                          {p.bid === null ? '-' : p.bid === 0 ? 'Pas' : p.bid}
                        </td>
                        <td>{p.tricksWon}</td>
                        <td>{p.score}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            <div className="batak-stats-grid">
              <div>
                <span>Maç</span>
                <strong>{stats.matchesPlayed}</strong>
              </div>
              <div>
                <span>Galibiyet</span>
                <strong>{stats.matchesWon}</strong>
              </div>
              <div>
                <span>En İyi</span>
                <strong>{stats.bestScore}</strong>
              </div>
            </div>
          </aside>
        </div>
      )}

      <footer className="batak-hand-area">
        {bidFeedItems.length > 0 && (
          <div className="batak-bid-ticker" aria-live="polite">
            {bidFeedItems.map((item) => (
              <span key={item.key} className="batak-bid-chip">
                {item.label}
              </span>
            ))}
          </div>
        )}

        <div className="batak-hand-info">
          <span className="batak-hand-user">
            {userAvatarUrl && !userAvatarFailed ? (
              <img
                src={userAvatarUrl}
                alt={user.username}
                className="batak-hand-avatar"
                onError={() => setUserAvatarFailed(true)}
              />
            ) : (
              <span className="batak-hand-monogram">
                {user.username.charAt(0).toUpperCase()}
              </span>
            )}
            <span>
              {isSouthControllingDummy
                ? `${user.username} → Kuzey (Açık El)`
                : user.username}
            </span>
            {equippedBadgeIcon && (
              <span aria-label="Profil rozeti">{equippedBadgeIcon}</span>
            )}
            <span>•</span>
            <span>
              {isPairedAuction ? (
                <>
                  Takım El: <strong>{teamTricks.ns}</strong>
                  {bidderTeamSummary?.team === 'ns' &&
                    ` / Hedef: ${bidderTeamSummary.target}`}
                </>
              ) : (
                <>
                  El: <strong>{activeHandPlayer.tricksWon}</strong>
                  {round.highestBidderId === 'south' &&
                    ` / Hedef: ${round.highestBid}`}
                </>
              )}
            </span>
          </span>
          {isSouthDummy ? (
            <span className="batak-hand-hint">
              Ortağın ihaleyi aldı; elin açık
            </span>
          ) : (
            isSouthTurnToPlay && (
              <span className="batak-hand-hint">
                {selectedCardId
                  ? 'Atmak için tekrar dokun veya yukarı çek'
                  : 'Yukarı çek veya 2x dokun'}
              </span>
            )
          )}
        </div>

        <div className={`batak-hand-cards ${isDealing ? 'dealing' : ''}`}>
          {activeHandPlayer.hand.map((card, idx) => {
            const isPlayable = isSouthTurnToPlay && validCardIds.has(card.id);
            const dimmed = isSouthTurnToPlay && !isPlayable;
            const isSelected = selectedCardId === card.id && isPlayable;
            const isDragging = dragState?.cardId === card.id;
            const centerIdx = (activeHandPlayer.hand.length - 1) / 2;
            const offset = idx - centerIdx;
            const fanRotate = offset * 0.9;
            const fanLift = Math.abs(offset) * 0.65;

            return (
              <button
                key={card.id}
                type="button"
                aria-disabled={!isPlayable && !pendingTrick}
                onPointerDown={(e) => {
                  if (pendingTrick || !isPlayable) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDragState({
                    cardId: card.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    dx: 0,
                    dy: 0,
                  });
                }}
                onPointerMove={(e) => {
                  if (!dragState || dragState.cardId !== card.id) return;
                  const dx = e.clientX - dragState.startX;
                  const dy = Math.min(12, e.clientY - dragState.startY);
                  setDragState((prev) => (prev ? { ...prev, dx, dy } : null));
                }}
                onPointerUp={(e) => {
                  if (pendingTrick) {
                    handleCollectTrick();
                    return;
                  }
                  if (!isPlayable) return;

                  const activeDrag =
                    dragState?.cardId === card.id ? dragState : null;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }

                  if (activeDrag && activeDrag.dy <= -36) {
                    playHumanCard(card.id);
                    return;
                  }

                  const movedFar =
                    activeDrag &&
                    (Math.abs(activeDrag.dx) > 10 ||
                      Math.abs(activeDrag.dy) > 10);
                  setDragState(null);
                  if (movedFar) return;

                  if (selectedCardId === card.id) {
                    playHumanCard(card.id);
                  } else {
                    setSelectedCardId(card.id);
                  }
                }}
                onPointerCancel={() => {
                  setDragState(null);
                }}
                style={
                  {
                    '--fan-rot': `${fanRotate}deg`,
                    '--fan-y': `${fanLift}px`,
                    '--deal-delay': `${idx * 45}ms`,
                    '--drag-x': isDragging ? `${dragState.dx}px` : '0px',
                    '--drag-y': isDragging ? `${dragState.dy}px` : '0px',
                    zIndex: isDragging ? 30 : isSelected ? 25 : idx + 1,
                  } as React.CSSProperties
                }
                className={`batak-card-btn fanned ${
                  isPlayable ? 'playable' : ''
                } ${isSelected ? 'selected' : ''} ${
                  isDragging ? 'dragging' : ''
                } ${dimmed ? 'dimmed' : ''}`}
              >
                <CardFace
                  card={card}
                  isTrump={round.trumpSuit === card.suit}
                />
              </button>
            );
          })}
        </div>
      </footer>
    </div>
  );
}

function DummySeatHand({
  player,
  position,
  canPlay,
  validCardIds,
  trumpSuit,
  onPlayCard,
}: {
  player: { hand: Card[]; name: string };
  position: 'north' | 'west' | 'east' | 'south';
  canPlay: boolean;
  validCardIds: Set<string>;
  trumpSuit: Suit | null;
  onPlayCard: (cardId: string) => void;
}) {
  return (
    <div
      className={`batak-dummy-seat pos-${position} ${
        canPlay ? 'controllable' : ''
      }`}
      aria-label={`${player.name} açık eli`}
    >
      {player.hand.map((card, idx) => {
        const isPlayable = canPlay && validCardIds.has(card.id);
        const center = (player.hand.length - 1) / 2;
        const offset = idx - center;
        return (
          <button
            key={card.id}
            type="button"
            disabled={!isPlayable}
            onClick={() => isPlayable && onPlayCard(card.id)}
            style={
              {
                '--dummy-rot': `${offset * 2.4}deg`,
                '--dummy-shift': `${offset * 18}px`,
                zIndex: idx + 1,
              } as React.CSSProperties
            }
            className={`batak-dummy-card-btn ${isPlayable ? 'playable' : ''}`}
          >
            <CardFace card={card} isTrump={trumpSuit === card.suit} />
          </button>
        );
      })}
    </div>
  );
}

function PlayerBadge({
  player,
  profile,
  isTurn,
  isBidder,
  isDummy,
  highestBid,
}: {
  player: { name: string; score: number; tricksWon: number; bid: number | null };
  profile?: CharacterProfile;
  isTurn: boolean;
  isBidder: boolean;
  isDummy?: boolean;
  highestBid: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const shortName = player.name.split(' ')[0];
  const initial = shortName.charAt(0).toUpperCase();
  const normalizedAvatarSrc = useMemo(
    () => normalizeImageSrc(profile?.avatarSrc),
    [profile?.avatarSrc],
  );

  useEffect(() => {
    setImgFailed(false);
  }, [normalizedAvatarSrc]);

  return (
    <div
      className={`batak-player portrait-badge ${
        isTurn ? 'active-turn' : ''
      } ${isDummy ? 'compact-dummy' : ''}`}
      style={profile ? { borderColor: `${profile.accent}77` } : undefined}
    >
      <div className="batak-player-top">
        {normalizedAvatarSrc && !imgFailed ? (
          <img
            src={normalizedAvatarSrc}
            alt={shortName}
            className="player-badge-avatar"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <span
            className="player-badge-monogram"
            style={profile ? { backgroundColor: profile.accent } : undefined}
          >
            {initial}
          </span>
        )}
        <div className="batak-player-identity">
          <span>{shortName}</span>
          {isBidder && <span className="bidder-chip">★{highestBid}</span>}
          {isDummy && <span className="bidder-chip">AÇIK</span>}
        </div>
      </div>
      <div className="batak-player-sub">
        El: {player.tricksWon} • Puan: {player.score}
      </div>
      {profile && <div className="batak-player-role">{profile.role}</div>}
    </div>
  );
}

function CardFace({
  card,
  isTrump = false,
}: {
  card: Card;
  isTrump?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = SUIT_META[card.suit];
  const rankLabel = formatRank(card.rank);
  const courtSrc = getCourtImagePath(card);
  const pips = PIP_LAYOUTS[card.rank];

  useEffect(() => {
    setImgFailed(false);
  }, [courtSrc]);

  return (
    <div
      className={`batak-card ${meta.isRed ? 'red' : 'black'} ${
        isTrump ? 'is-trump' : ''
      }`}
    >
      <div className="batak-card-corner">
        <span>{rankLabel}</span>
        <span>{meta.symbol}</span>
      </div>

      {courtSrc && !imgFailed ? (
        <div className="batak-card-court">
          <img
            src={courtSrc}
            alt={`${rankLabel} ${meta.label}`}
            onError={() => setImgFailed(true)}
          />
        </div>
      ) : pips ? (
        <div className="batak-card-pips" aria-hidden="true">
          {pips.map((pip, i) => (
            <span
              key={i}
              className="batak-pip"
              style={{
                left: `${pip.x}%`,
                top: `${pip.y}%`,
                transform: `translate(-50%, -50%) ${
                  pip.invert ? 'rotate(180deg)' : ''
                }`,
              }}
            >
              {meta.symbol}
            </span>
          ))}
        </div>
      ) : (
        <div className="batak-card-center ace">{meta.symbol}</div>
      )}

      <div className="batak-card-corner bottom">
        <span>{rankLabel}</span>
        <span>{meta.symbol}</span>
      </div>
    </div>
  );
}

export default App;