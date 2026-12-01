import { BiText } from '../engine/i18n/text';
import { RunResult } from '../engine/vm';
import {
  CH01_REACTOR_STARTER,
  CH01_SWAP_STARTER,
  evaluateReactorEncounter,
  evaluateSwapEncounter,
} from './chapters/ch01Reactor';
import {
  CH02_SPLITTER_STARTER,
  CH02_TITAN_STARTER,
  evaluateSplitterEncounter,
  evaluateTitanEncounter,
} from './chapters/ch02Market';
import {
  CH03_INITIALS_STARTER,
  CH03_ROUTE_STARTER,
  evaluateInitialsEncounter,
  evaluateRouteEncounter,
} from './chapters/ch03Archive';
import { CH04_STARTER_CODE, evaluateSentinelBattle } from './chapters/ch04Sentinel';
import { CH05_STARTER_CODE, evaluateSurgeBattle } from './chapters/ch05Surge';
import { CH06_STARTER_CODE, evaluateScannerBattle } from './chapters/ch06Scanner';
import { CH07_STARTER_CODE, evaluateRadarBattle } from './chapters/ch07Radar';
import { CH08_STARTER_CODE, evaluateVaultBattle } from './chapters/ch08Vault';
import { CH09_STARTER_CODE, evaluateSquadronBattle } from './chapters/ch09Squadron';

export interface EncounterMeta {
  key: string;
  label: BiText;
  starterCode: string;
}

export interface SpotlightTrialSummary {
  label: string;
  passed: boolean;
  detail: string;
}

export interface SpotlightRunOutput {
  passed: boolean;
  wavesCleared: number;
  totalWaves: number;
  summary: BiText;
  primaryRun: RunResult;
  trials: SpotlightTrialSummary[];
}

const CHAPTER_ENCOUNTERS: Record<number, EncounterMeta[]> = {
  1: [
    { key: 'swap', label: { en: '1 · Signal Swap', zh: '1 · 訊號交換' }, starterCode: CH01_SWAP_STARTER },
    { key: 'reactor', label: { en: '2 · Reactor Core', zh: '2 · 反應爐核心' }, starterCode: CH01_REACTOR_STARTER },
  ],
  2: [
    { key: 'splitter', label: { en: '1 · Token Split', zh: '1 · 代幣平分' }, starterCode: CH02_SPLITTER_STARTER },
    { key: 'titan', label: { en: '2 · Titan Ledger', zh: '2 · 泰坦帳務' }, starterCode: CH02_TITAN_STARTER },
  ],
  3: [
    { key: 'initials', label: { en: '1 · Initials Parser', zh: '1 · 縮寫解析' }, starterCode: CH03_INITIALS_STARTER },
    { key: 'route', label: { en: '2 · Route Suffix', zh: '2 · 航道後綴' }, starterCode: CH03_ROUTE_STARTER },
  ],
  4: [{ key: 'sentinel', label: { en: 'Sky-Gate Access', zh: '空中閘門判定' }, starterCode: CH04_STARTER_CODE }],
  5: [{ key: 'surge', label: { en: 'Capacitor Charge', zh: '電容充能回合' }, starterCode: CH05_STARTER_CODE }],
  6: [{ key: 'scanner', label: { en: 'Longest Streak', zh: '最長連續掃描' }, starterCode: CH06_STARTER_CODE }],
  7: [{ key: 'radar', label: { en: 'Triangle Sweep', zh: '三角雷達掃描' }, starterCode: CH07_STARTER_CODE }],
  8: [{ key: 'vault', label: { en: 'VaultUnit Class', zh: '金庫封裝類別' }, starterCode: CH08_STARTER_CODE }],
  9: [{ key: 'squadron', label: { en: 'Squadron Query', zh: '雙機戰力比較' }, starterCode: CH09_STARTER_CODE }],
};

export function getChapterEncounters(chapterId: number): EncounterMeta[] {
  return CHAPTER_ENCOUNTERS[chapterId] ?? CHAPTER_ENCOUNTERS[1];
}

export function runSpotlightDraft(
  chapterId: number,
  encounterKey: string,
  code: string,
): SpotlightRunOutput {
  if (chapterId === 1) {
    const res =
      encounterKey === 'swap' ? evaluateSwapEncounter(code) : evaluateReactorEncounter(code);
    return {
      passed: res.passed,
      wavesCleared: res.wavesCleared,
      totalWaves: res.totalWaves,
      summary: {
        en: `${res.wavesCleared}/${res.totalWaves} waves passed`,
        zh: `通過 ${res.wavesCleared}/${res.totalWaves} 波測試`,
      },
      primaryRun: res.primaryRun,
      trials: res.waveDetails.map((w) => ({
        label: w.label.en,
        passed: w.passed,
        detail: w.checks.map((c) => `${c.ok ? '✓' : '✗'} ${c.label.en}`).join(' · '),
      })),
    };
  }

  if (chapterId === 2) {
    const res =
      encounterKey === 'splitter' ? evaluateSplitterEncounter(code) : evaluateTitanEncounter(code);
    return {
      passed: res.passed,
      wavesCleared: res.wavesCleared,
      totalWaves: res.totalWaves,
      summary: {
        en: `${res.wavesCleared}/${res.totalWaves} waves passed`,
        zh: `通過 ${res.wavesCleared}/${res.totalWaves} 波測試`,
      },
      primaryRun: res.primaryRun,
      trials: res.waveDetails.map((w) => ({
        label: w.label.en,
        passed: w.passed,
        detail: w.checks.map((c) => `${c.ok ? '✓' : '✗'} ${c.label.en}`).join(' · '),
      })),
    };
  }

  if (chapterId === 3) {
    const res =
      encounterKey === 'initials' ? evaluateInitialsEncounter(code) : evaluateRouteEncounter(code);
    const primary = res.failedTrial?.run ?? res.trials[res.trials.length - 1].run;
    return {
      passed: res.passed,
      wavesCleared: res.wavesCleared,
      totalWaves: res.totalWaves,
      summary: {
        en: `${res.wavesCleared}/${res.totalWaves} waves · ${res.trials.filter((t) => t.passed).length}/${res.trials.length} trials`,
        zh: `通過 ${res.wavesCleared}/${res.totalWaves} 波 · ${res.trials.filter((t) => t.passed).length}/${res.trials.length} 項測試`,
      },
      primaryRun: primary,
      trials: res.trials.map((tr) => ({
        label: tr.inputCall,
        passed: tr.passed,
        detail: `"${tr.actual}" vs "${tr.expected}"`,
      })),
    };
  }

  if (chapterId === 4) {
    const res = evaluateSentinelBattle(code);
    const primary = res.failedFlight?.run ?? res.flights[res.flights.length - 1].run;
    return {
      passed: res.passed,
      wavesCleared: res.wavesCleared,
      totalWaves: res.totalWaves,
      summary: {
        en: `${res.wavesCleared}/${res.totalWaves} waves · ${res.flights.filter((f) => f.passed).length}/${res.flights.length} drones`,
        zh: `通過 ${res.wavesCleared}/${res.totalWaves} 波 · ${res.flights.filter((f) => f.passed).length}/${res.flights.length} 架無人機`,
      },
      primaryRun: primary,
      trials: res.flights.map((f) => ({
        label: `${f.drone.callsign} (${f.drone.age}, ${f.drone.trained}, ${f.drone.mentor})`,
        passed: f.passed,
        detail: `${f.actual} vs ${f.drone.expected}`,
      })),
    };
  }

  if (chapterId === 5) {
    const res = evaluateSurgeBattle(code);
    const primary = res.failedTrial?.run ?? res.trials[res.trials.length - 1].run;
    return {
      passed: res.passed,
      wavesCleared: res.wavesCleared,
      totalWaves: res.totalWaves,
      summary: {
        en: `${res.wavesCleared}/${res.totalWaves} waves · ${res.trials.filter((t) => t.passed).length}/${res.trials.length} trials`,
        zh: `通過 ${res.wavesCleared}/${res.totalWaves} 波 · ${res.trials.filter((t) => t.passed).length}/${res.trials.length} 項測試`,
      },
      primaryRun: primary,
      trials: res.trials.map((tr) => ({
        label: `rounds(${tr.spec.start}, ${tr.spec.gain}, ${tr.spec.target})`,
        passed: tr.passed,
        detail: `${tr.actual ?? 'ERR'} vs ${tr.spec.expected}`,
      })),
    };
  }

  if (chapterId === 6) {
    const res = evaluateScannerBattle(code);
    const primary = res.failedTrial?.run ?? res.trials[res.trials.length - 1].run;
    return {
      passed: res.passed,
      wavesCleared: res.wavesCleared,
      totalWaves: res.totalWaves,
      summary: {
        en: `${res.wavesCleared}/${res.totalWaves} waves · ${res.trials.filter((t) => t.passed).length}/${res.trials.length} streams`,
        zh: `通過 ${res.wavesCleared}/${res.totalWaves} 波 · ${res.trials.filter((t) => t.passed).length}/${res.trials.length} 條串流`,
      },
      primaryRun: primary,
      trials: res.trials.map((tr) => ({
        label: `"${tr.spec.stream}"`,
        passed: tr.passed,
        detail: `${tr.actual ?? 'ERR'} vs ${tr.spec.expected}`,
      })),
    };
  }

  if (chapterId === 7) {
    const res = evaluateRadarBattle(code);
    const primary = res.failedTrial?.run ?? res.trials[res.trials.length - 1].run;
    return {
      passed: res.passed,
      wavesCleared: res.wavesCleared,
      totalWaves: res.totalWaves,
      summary: {
        en: `${res.wavesCleared}/${res.totalWaves} waves · ${res.trials.filter((t) => t.passed).length}/${res.trials.length} grids`,
        zh: `通過 ${res.wavesCleared}/${res.totalWaves} 波 · ${res.trials.filter((t) => t.passed).length}/${res.trials.length} 組網格`,
      },
      primaryRun: primary,
      trials: res.trials.map((tr) => ({
        label: `sweep(${tr.spec.rows})`,
        passed: tr.passed,
        detail: tr.passed ? 'Exact match' : 'Mismatch',
      })),
    };
  }

  if (chapterId === 8) {
    const res = evaluateVaultBattle(code);
    const primary = res.failedTrial?.run ?? res.trials[res.trials.length - 1].run;
    return {
      passed: res.passed,
      wavesCleared: res.wavesCleared,
      totalWaves: res.totalWaves,
      summary: {
        en: `${res.wavesCleared}/${res.totalWaves} units verified`,
        zh: `通過 ${res.wavesCleared}/${res.totalWaves} 組金庫驗證`,
      },
      primaryRun: primary,
      trials: res.trials.map((tr) => ({
        label: tr.label,
        passed: tr.passed,
        detail: `${tr.actual} vs ${tr.expected}`,
      })),
    };
  }

  const res = evaluateSquadronBattle(code);
  const primary = res.failedTrial?.run ?? res.trials[res.trials.length - 1].run;
  return {
    passed: res.passed,
    wavesCleared: res.wavesCleared,
    totalWaves: res.totalWaves,
    summary: {
      en: `${res.wavesCleared}/${res.totalWaves} waves · ${res.trials.filter((t) => t.passed).length}/${res.trials.length} duels`,
      zh: `通過 ${res.wavesCleared}/${res.totalWaves} 波 · ${res.trials.filter((t) => t.passed).length}/${res.trials.length} 場比對`,
    },
    primaryRun: primary,
    trials: res.trials.map((tr) => ({
      label: `${tr.spec.aName}(${tr.spec.aPower}) vs ${tr.spec.bName}(${tr.spec.bPower})`,
      passed: tr.passed,
      detail: `${tr.actual} vs ${tr.spec.expected}`,
    })),
  };
}
