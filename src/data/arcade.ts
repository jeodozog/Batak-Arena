import type { PlayerId } from '../engine/types';

export type GameModeType = 'single_auction' | 'paired_auction' | 'koz_maca';

export type ArcadeMissionType =
  | 'tricks_only'
  | 'no_trump_break'
  | 'min_score'
  | 'no_bust';

export type RegionThemeKey = 'student_flat' | 'neighborhood_cafe' | 'las_vegas';

export interface BotCharacter {
  id: Exclude<PlayerId, 'south'>;
  name: string;
  role: string;
  avatarSrc: string;
  quote: string;
}

export interface MapPoint {
  x: number; // 0..100 (%)
  y: number; // 0..100 (%)
}

export interface ArcadeStage {
  id: string; // örn: "r1-t1"
  regionId: number;
  tableNumber: number; // 1..20
  title: string;
  seed: number;
  trumpSuit: 'spades' | 'hearts' | 'diamonds' | 'clubs';
  starTargets: [number, number, number];
  missionType: ArcadeMissionType;
  missionLabel: string;
  mapCoords: MapPoint;
  isFullMatch?: boolean;
}

export interface ArcadeRegion {
  id: number;
  themeKey: RegionThemeKey;
  name: string;
  description: string;
  mapImage: string;
  tableImage: string;
  accessories: string[];
  bots: Record<Exclude<PlayerId, 'south'>, BotCharacter>;
  stages: ArcadeStage[];
}

export const STAGES_PER_REGION = 20;

const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const;

const REGION_MAP_PATHS: Record<number, MapPoint[]> = {
  1: [
    { x: 14, y: 76 }, { x: 21, y: 66 }, { x: 28, y: 57 }, { x: 23, y: 45 }, { x: 32, y: 37 },
    { x: 41, y: 44 }, { x: 37, y: 58 }, { x: 46, y: 69 }, { x: 43, y: 82 }, { x: 54, y: 84 },
    { x: 59, y: 71 }, { x: 53, y: 58 }, { x: 49, y: 44 }, { x: 58, y: 36 }, { x: 66, y: 49 },
    { x: 74, y: 59 }, { x: 70, y: 38 }, { x: 78, y: 29 }, { x: 86, y: 38 }, { x: 83, y: 74 },
  ],
  2: [
    { x: 12, y: 82 }, { x: 21, y: 74 }, { x: 28, y: 64 }, { x: 24, y: 50 }, { x: 34, y: 44 },
    { x: 42, y: 54 }, { x: 38, y: 69 }, { x: 48, y: 79 }, { x: 57, y: 82 }, { x: 55, y: 67 },
    { x: 50, y: 55 }, { x: 60, y: 46 }, { x: 67, y: 58 }, { x: 62, y: 37 }, { x: 51, y: 31 },
    { x: 41, y: 34 }, { x: 68, y: 32 }, { x: 76, y: 46 }, { x: 75, y: 66 }, { x: 85, y: 74 },
  ],
  3: [
    { x: 14, y: 84 }, { x: 21, y: 73 }, { x: 19, y: 59 }, { x: 28, y: 53 }, { x: 36, y: 65 },
    { x: 33, y: 80 }, { x: 44, y: 82 }, { x: 48, y: 67 }, { x: 44, y: 52 }, { x: 53, y: 45 },
    { x: 61, y: 55 }, { x: 56, y: 69 }, { x: 66, y: 77 }, { x: 73, y: 64 }, { x: 69, y: 47 },
    { x: 77, y: 37 }, { x: 66, y: 30 }, { x: 54, y: 27 }, { x: 82, y: 54 }, { x: 86, y: 77 },
  ],
};

function buildMission(
  tableNumber: number,
  baseTarget: number,
  isFullMatch: boolean,
): {
  missionType: ArcadeMissionType;
  missionLabel: string;
} {
  if (isFullMatch) {
    return {
      missionType: 'no_bust',
      missionLabel: 'Final Maçı (51 Puan): Tam oyun olarak tamamla',
    };
  }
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

function getMapCoord(regionId: number, index: number): MapPoint {
  const path = REGION_MAP_PATHS[regionId] ?? REGION_MAP_PATHS[1];
  return path[index % path.length];
}

function createStages(
  regionId: number,
  seedOffset: number,
  seedMultiplier: number,
  suitShift: number,
  targetTier: [number, number, number],
): ArcadeStage[] {
  return Array.from({ length: STAGES_PER_REGION }, (_, idx) => {
    const tableNumber = idx + 1;
    const isFullMatch = tableNumber >= 18;
    const baseTarget =
      tableNumber <= 7
        ? targetTier[0]
        : tableNumber <= 14
          ? targetTier[1]
          : targetTier[2];
    const mission = buildMission(tableNumber, baseTarget, isFullMatch);
    const complexityBump = Math.floor((tableNumber - 1) / 7);

    return {
      id: `r${regionId}-t${tableNumber}`,
      regionId,
      tableNumber,
      title: isFullMatch ? `Masa ${tableNumber} (Final)` : `Masa ${tableNumber}`,
      seed: seedOffset + tableNumber * seedMultiplier + complexityBump * 997,
      trumpSuit: SUITS[(idx + suitShift) % SUITS.length],
      starTargets: [
        Math.min(12, baseTarget),
        Math.min(13, baseTarget + 1),
        Math.min(13, baseTarget + 2),
      ],
      ...mission,
      mapCoords: getMapCoord(regionId, idx),
      isFullMatch,
    };
  });
}

export const ARCADE_REGIONS: ArcadeRegion[] = [
  {
    id: 1,
    themeKey: 'student_flat',
    name: '1. Bölge: Öğrenci Evi',
    description:
      'Gece yarısı termos kahve, ranzalı oda ve ilk koz denemeleri. Son 3 masa tam maçtır.',
    mapImage: '/maps/region-student-flat.jpg',
    tableImage: '/tables/student-flat.jpg',
    accessories: ['Termos', 'Kupa', 'Vize Notu', 'Masa Lambası'],
    bots: {
      west: {
        id: 'west',
        name: 'Kaan',
        role: 'Bütçe Hesapçısı',
        avatarSrc: '/avatars/student-kaan.jpg',
        quote: 'Kredi kartı limitim gibi elimi de idareli harcarım.',
      },
      north: {
        id: 'north',
        name: 'Zeynep',
        role: 'Kütüphane Müdavimi',
        avatarSrc: '/avatars/student-zeynep.jpg',
        quote: 'Düşen kartları not aldım, kozun nerede belli.',
      },
      east: {
        id: 'east',
        name: 'Emre',
        role: 'Final Gecesi Riskçisi',
        avatarSrc: '/avatars/student-emre.jpg',
        quote: 'Ya geçeriz ya kalırız, ortaya atlıyorum.',
      },
    },
    stages: createStages(1, 1000, 37, 0, [5, 6, 7]),
  },
  {
    id: 2,
    themeKey: 'neighborhood_cafe',
    name: '2. Bölge: Mahalle Kahvesi',
    description:
      'İnce belli çay, taş sesleri ve eski ustalar. Son 3 masa tam maçtır.',
    mapImage: '/maps/region-cafe.jpg',
    tableImage: '/tables/cafe.jpg',
    accessories: ['İnce Belli Çay', 'Şekerlik', 'Kül Tablası', 'Tavla Kenarı'],
    bots: {
      west: {
        id: 'west',
        name: 'Rıza Usta',
        role: 'Köşe Masası',
        avatarSrc: '/avatars/cafe-riza.jpg',
        quote: 'Bu eli kırk yıldır çeviririm, acele etme.',
      },
      north: {
        id: 'north',
        name: 'Hülya Abla',
        role: 'Günün Hakimi',
        avatarSrc: '/avatars/cafe-hulya.jpg',
        quote: 'Çay soğumadan ihaleyi bağlayalım.',
      },
      east: {
        id: 'east',
        name: 'Cengiz',
        role: 'Çaycı Çırağı',
        avatarSrc: '/avatars/cafe-cengiz.jpg',
        quote: 'Bir koz kesersem ortalık karışır.',
      },
    },
    stages: createStages(2, 2000, 53, 1, [6, 7, 8]),
  },
  {
    id: 3,
    themeKey: 'las_vegas',
    name: '3. Bölge: Las Vegas',
    description:
      'Neon ışıklar, yüksek bahis masaları ve en sert maçlar. Son 3 masa tam maçtır.',
    mapImage: '/maps/region-vegas.jpg',
    tableImage: '/tables/vegas.jpg',
    accessories: ['Altın Fişler', 'Kokteyl Bardağı', 'Kese Zar', 'Neon Kenar'],
    bots: {
      west: {
        id: 'west',
        name: 'Victor',
        role: 'Kasa Analisti',
        avatarSrc: '/avatars/vegas-victor.jpg',
        quote: 'Olasılıklar masada değil, son elde belli olur.',
      },
      north: {
        id: 'north',
        name: 'Elena',
        role: 'VIP Krupiye',
        avatarSrc: '/avatars/vegas-elena.jpg',
        quote: 'Gülümsemen güzel ama kozun yetecek mi?',
      },
      east: {
        id: 'east',
        name: 'Dante',
        role: 'All-In Ustası',
        avatarSrc: '/avatars/vegas-dante.jpg',
        quote: 'Masadaki tüm fişler tek bir ele bakar.',
      },
    },
    stages: createStages(3, 3000, 79, 2, [7, 8, 9]),
  },
];