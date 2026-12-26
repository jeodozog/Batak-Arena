import type { ArcadeStage } from '../data/arcade';

export interface MissionCheckResult {
  passed: boolean;
  summary: string;
}

export function evaluateArcadeMission(
  stage: ArcadeStage,
  tricksWon: number,
  roundScore: number,
  trumpBroken: boolean,
): MissionCheckResult {
  switch (stage.missionType) {
    case 'no_trump_break': {
      const passed = !trumpBroken;
      return {
        passed,
        summary: passed
          ? 'Yan görev tamam: Koz kırılmadan bitti!'
          : 'Yan görev kaçtı: Koz kırıldı.',
      };
    }
    case 'min_score': {
      const target = stage.starTargets[0] * 10;
      const passed = roundScore >= target;
      return {
        passed,
        summary: passed
          ? `Yan görev tamam: ${roundScore}/${target} puan.`
          : `Yan görev kaçtı: ${roundScore}/${target} puan.`,
      };
    }
    case 'no_bust': {
      const passed = tricksWon >= stage.starTargets[0];
      return {
        passed,
        summary: passed
          ? 'Yan görev tamam: Batmadan bitirdin!'
          : `Yan görev kaçtı: ${stage.starTargets[0]} el gerekiyordu.`,
      };
    }
    default:
      return {
        passed: tricksWon >= stage.starTargets[0],
        summary: `${tricksWon} el alındı.`,
      };
  }
}