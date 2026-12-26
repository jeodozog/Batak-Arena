export type GameModeType = 'single_auction' | 'paired_auction' | 'koz_maca';

export type ArcadeMissionType =
  | 'tricks_only'
  | 'no_trump_break'
  | 'min_score'
  | 'no_bust';

export interface ArcadeStage {
  id: string; // örn: "r1-t1"
  regionId: number;
  tableNumber: number; // 1..30
  title: string;
  seed: number; // Her oyuncuya aynı eli dağıtmak için sabit seed
  trumpSuit: 'spades' | 'hearts' | 'diamonds' | 'clubs';
  starTargets: [number, number, number]; // [1 yıldız, 2 yıldız, 3 yıldız]
  missionType: ArcadeMissionType;
  missionLabel: string;
}

export interface ArcadeRegion {
  id: number;
  name: string;
  description: string;
  stages: ArcadeStage[];
}

const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const;

function buildMission(tableNumber: number, baseTarget: number): {
  missionType: ArcadeMissionType;
  missionLabel: string;
} {
  if (tableNumber % 4 === 0) {
    return {
      missionType: 'no_trump_break',
      missionLabel: 'Yan Görev: Koz kırmadan eli tamamla',
    };
  }
  if (tableNumber % 3 === 0) {
    return {
      missionType: 'min_score',
      missionLabel: `Yan Görev: En az ${baseTarget * 10} puan topla`,
    };
  }
  if (tableNumber % 5 === 0) {
    return {
      missionType: 'no_bust',
      missionLabel: 'Yan Görev: Hiç batmadan tamamla',
    };
  }
  return {
    missionType: 'tricks_only',
    missionLabel: `Hedef: En az ${baseTarget} el al`,
  };
}

export const ARCADE_REGIONS: ArcadeRegion[] = [
  {
    id: 1,
    name: '1. Bölge: Mahalle Kahvesi',
    description: 'Temel koz ve ihale bulmacaları. 30 masayı tamamla, üst bölgeyi aç.',
    stages: Array.from({ length: 30 }, (_, idx) => {
      const tableNumber = idx + 1;
      const baseTarget = tableNumber <= 10 ? 5 : tableNumber <= 20 ? 6 : 7;
      const mission = buildMission(tableNumber, baseTarget);
      return {
        id: `r1-t${tableNumber}`,
        regionId: 1,
        tableNumber,
        title: `Masa ${tableNumber}`,
        seed: 1000 + tableNumber * 37,
        trumpSuit: SUITS[idx % SUITS.length],
        starTargets: [baseTarget, baseTarget + 1, baseTarget + 2],
        ...mission,
      };
    }),
  },
  {
    id: 2,
    name: '2. Bölge: Şehir Turnuvası',
    description: 'Daha agresif botlar, yüksek el hedefleri ve özel yan görevler.',
    stages: Array.from({ length: 30 }, (_, idx) => {
      const tableNumber = idx + 1;
      const baseTarget = tableNumber <= 10 ? 7 : tableNumber <= 20 ? 8 : 9;
      const mission = buildMission(tableNumber, baseTarget);
      return {
        id: `r2-t${tableNumber}`,
        regionId: 2,
        tableNumber,
        title: `Masa ${tableNumber}`,
        seed: 2000 + tableNumber * 53,
        trumpSuit: SUITS[(idx + 1) % SUITS.length],
        starTargets: [baseTarget, baseTarget + 1, Math.min(13, baseTarget + 2)],
        ...mission,
      };
    }),
  },
];