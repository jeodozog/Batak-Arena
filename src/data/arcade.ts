export type GameModeType = 'single_auction' | 'paired_auction' | 'koz_maca';

export interface ArcadeStage {
  id: string; // örn: "r1-t1"
  regionId: number;
  tableNumber: number; // 1..30
  title: string;
  seed: number; // Her oyuncuya aynı eli dağıtmak için sabit seed
  trumpSuit: 'spades' | 'hearts' | 'diamonds' | 'clubs';
  starTargets: [number, number, number]; // [1 yıldız, 2 yıldız, 3 yıldız]
}

export interface ArcadeRegion {
  id: number;
  name: string;
  description: string;
  stages: ArcadeStage[];
}

const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const;

export const ARCADE_REGIONS: ArcadeRegion[] = [
  {
    id: 1,
    name: '1. Bölge: Mahalle Kahvesi',
    description: 'Temel koz ve ihale bulmacaları. 30 masayı tamamla, üst bölgeyi aç.',
    stages: Array.from({ length: 30 }, (_, idx) => {
      const tableNumber = idx + 1;
      const baseTarget = tableNumber <= 10 ? 5 : tableNumber <= 20 ? 6 : 7;
      return {
        id: `r1-t${tableNumber}`,
        regionId: 1,
        tableNumber,
        title: `Masa ${tableNumber}`,
        seed: 1000 + tableNumber * 37,
        trumpSuit: SUITS[idx % SUITS.length],
        starTargets: [baseTarget, baseTarget + 1, baseTarget + 2],
      };
    }),
  },
  {
    id: 2,
    name: '2. Bölge: Şehir Turnuvası',
    description: 'Daha agresif botlar ve yüksek el hedefleri.',
    stages: Array.from({ length: 30 }, (_, idx) => {
      const tableNumber = idx + 1;
      const baseTarget = tableNumber <= 10 ? 7 : tableNumber <= 20 ? 8 : 9;
      return {
        id: `r2-t${tableNumber}`,
        regionId: 2,
        tableNumber,
        title: `Masa ${tableNumber}`,
        seed: 2000 + tableNumber * 53,
        trumpSuit: SUITS[(idx + 1) % SUITS.length],
        starTargets: [baseTarget, baseTarget + 1, Math.min(13, baseTarget + 2)],
      };
    }),
  },
];