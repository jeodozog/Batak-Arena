export type TableThemeId = 'emerald' | 'navy' | 'burgundy';
export type BadgeId = 'none' | 'coffee_master' | 'trump_king';

export interface ThemeReward {
  id: TableThemeId;
  name: string;
  cost: number;
  description: string;
  swatch: string;
}

export interface BadgeReward {
  id: BadgeId;
  name: string;
  cost: number;
  icon: string;
}

export const TABLE_THEMES: ThemeReward[] = [
  {
    id: 'emerald',
    name: 'Zümrüt Çuha',
    cost: 0,
    description: 'Klasik kahvehane yeşili masa.',
    swatch: '#065f46',
  },
  {
    id: 'navy',
    name: 'Boğaz Gecesi',
    cost: 12,
    description: 'Koyu lacivert turnuva masası.',
    swatch: '#1e3a8a',
  },
  {
    id: 'burgundy',
    name: 'Kulüp Bordosu',
    cost: 25,
    description: 'Kadife bordo VIP masa.',
    swatch: '#7f1d1d',
  },
];

export const PROFILE_BADGES: BadgeReward[] = [
  { id: 'none', name: 'Rozet Yok', cost: 0, icon: '•' },
  { id: 'coffee_master', name: 'Kahve Ustası', cost: 8, icon: '☕' },
  { id: 'trump_king', name: 'Koz Kralı', cost: 20, icon: '👑' },
];