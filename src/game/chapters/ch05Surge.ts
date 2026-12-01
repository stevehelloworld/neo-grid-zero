import { BiText } from '../../engine/i18n/text';
import { RunResult, runMethodCall } from '../../engine/vm';
import { BreachLock } from '../types';

export const CH05_INFINITE_DEMO = `int charge = 0;
while (charge < 12) {
    charge -= 3;
}`;

export const CH05_LOCKS: BreachLock[] = [
  {
    id: 'ch05-lock-1',
    title: { en: 'LOCK 01 // LOOP COUNT', zh: '電圈鎖 01 // 迴圈次數' },
    prompt: {
      en: 'How many times does the loop body execute?',
      zh: '以下迴圈會印出幾次數字？',
    },
    code: `for (int i = 1; i <= 5; i += 2) {
    System.out.print(i);
}`,
    options: [
      { en: '3', zh: '3 次' },
      { en: '2', zh: '2 次' },
      { en: '5', zh: '5 次' },
      { en: '6', zh: '6 次' },
    ],
    correctIndex: 0,
    explanation: {
      en: 'i hits 1, 3, and 5 (3 runs), then stops at 7.',
      zh: 'i 依序為 1、3、5 共 3 次，變成 7 時條件結束。',
    },
    traceSource: `for (int i = 1; i <= 5; i += 2) {
    System.out.print(i);
}`,
  },
  {
    id: 'ch05-lock-2',
    title: { en: 'LOCK 02 // SENTINEL STOP', zh: '電圈鎖 02 // 哨兵停損' },
    prompt: {
      en: 'Sum numbers until -1 appears. What total comes from: 4, 7, -1, 20?',
      zh: '累加讀值直到遇到 -1 就停止。輸入 4, 7, -1, 20 總和為多少？',
    },
    options: [
      { en: '11', zh: '11' },
      { en: '10', zh: '10' },
      { en: '30', zh: '30' },
      { en: '31', zh: '31' },
    ],
    correctIndex: 0,
    explanation: {
      en: 'Stop on -1 before adding, so only 4 + 7 = 11 counts.',
      zh: '遇到 -1 立刻停止且不計入總和，因此為 4 + 7 = 11。',
    },
  },
  {
    id: 'ch05-lock-3',
    title: { en: 'LOCK 03 // FIX INFINITE LOOP', zh: '電圈鎖 03 // 修復無窮迴圈' },
    prompt: {
      en: 'Which line lets charge reach 12 instead of looping forever?',
      zh: '換成哪一行才能讓 charge 充到 12 正常結束？',
    },
    code: `int charge = 0;
while (charge < 12) {
    charge -= 3;
}`,
    options: [
      { en: 'charge += 3;', zh: 'charge += 3;' },
      { en: 'charge = 3;', zh: 'charge = 3;' },
      { en: 'charge -= 6;', zh: 'charge -= 6;' },
      { en: 'charge = charge;', zh: 'charge = charge;' },
    ],
    correctIndex: 0,
    explanation: {
      en: 'charge += 3; moves charge upward toward >= 12.',
      zh: 'charge += 3; 會讓數值朝著 >= 12 前進並停止。',
    },
  },
];

export const CH05_STARTER_CODE = `static int rounds(int start, int gain, int target) {
    // Start at \`start\`. Add \`gain\` each shot until charge >= target.
    // Return how many shots (count) it takes!
    // Example 1: rounds(3, 4, 14) -> 3   (3 -> 7 -> 11 -> 15)
    // Example 2: rounds(15, 4, 15) -> 0  (already >= target)
    int charge = start;
    int count = 0;

    // TODO: write a while (charge < target) loop here

    return count;
}`;

export interface Ch05TrialSpec {
  id: string;
  start: number;
  gain: number;
  target: number;
  expected: number;
}

export const CH05_WAVES: Ch05TrialSpec[][] = [
  [
    { id: 'c5-w1-1', start: 3, gain: 4, target: 15, expected: 3 },
    { id: 'c5-w1-2', start: 0, gain: 5, target: 20, expected: 4 },
    { id: 'c5-w1-3', start: 10, gain: 2, target: 16, expected: 3 },
  ],
  [
    { id: 'c5-w2-1', start: 3, gain: 4, target: 14, expected: 3 },
    { id: 'c5-w2-2', start: 1, gain: 6, target: 15, expected: 3 },
    { id: 'c5-w2-3', start: 2, gain: 10, target: 5, expected: 1 },
  ],
  [
    { id: 'c5-w3-1', start: 15, gain: 4, target: 15, expected: 0 },
    { id: 'c5-w3-2', start: 20, gain: 4, target: 15, expected: 0 },
    { id: 'c5-w3-3', start: 0, gain: 1, target: 7, expected: 7 },
  ],
];

export interface Ch05TrialResult {
  spec: Ch05TrialSpec;
  waveIndex: number;
  actual: number | null;
  passed: boolean;
  run: RunResult;
}

export interface Ch05BattleResult {
  passed: boolean;
  wavesCleared: number;
  totalWaves: number;
  trials: Ch05TrialResult[];
  failedTrial?: Ch05TrialResult;
}

export function expectedRounds(start: number, gain: number, target: number): number {
  if (start >= target || gain <= 0) return 0;
  return Math.ceil((target - start) / gain);
}

export function evaluateSurgeBattle(
  source: string,
  custom?: Ch05TrialSpec,
): Ch05BattleResult {
  const waves = custom ? [[custom]] : CH05_WAVES;
  const trials: Ch05TrialResult[] = [];
  let wavesCleared = 0;
  let failedTrial: Ch05TrialResult | undefined;

  for (let w = 0; w < waves.length; w++) {
    let waveOk = true;
    for (const spec of waves[w]) {
      const run = runMethodCall(source, 'rounds', [spec.start, spec.gain, spec.target], {
        maxSteps: 600,
      });
      const actual = run.ok && run.returnValue?.type === 'int' ? Number(run.returnValue.value) : null;
      const passed = run.ok && actual === spec.expected;
      const tr: Ch05TrialResult = { spec, waveIndex: w, actual, passed, run };
      trials.push(tr);
      if (!passed) {
        waveOk = false;
        if (!failedTrial) failedTrial = tr;
      }
    }
    if (waveOk && !failedTrial) wavesCleared++;
    else break;
  }

  return {
    passed: !failedTrial && wavesCleared === waves.length,
    wavesCleared,
    totalWaves: waves.length,
    trials,
    failedTrial,
  };
}

export const CH05_TUTOR_PROMPTS: Record<string, BiText[]> = {
  recon: [
    {
      en: 'Why does the while loop stop at 15 instead of exactly 14 when charging from 3 by +4?',
      zh: '從 3 每次加 4 到目標 14 時，為什麼會在 15 停下來而不是停在 14？',
    },
  ],
  breach: [
    {
      en: 'Why do we check a sentinel value before adding it into the accumulator?',
      zh: '為什麼必須在加總進 accumulator 之前先檢查是不是哨兵值 -1？',
    },
  ],
  battle: [
    {
      en: 'Why does Wave 3 test start == target and start > target? What should rounds() return without entering the loop?',
      zh: '第 3 波為什麼要測 start == target 與 start > target？while 迴圈零次都不進去時應該回傳什麼？',
    },
  ],
  debrief: [
    {
      en: 'Scrub a trial in Time-Travel Trace and ask the student to count how many times the while condition evaluates to TRUE vs FALSE.',
      zh: '用時間軸追蹤任一輪充電測試，請學生數一數 while 條件總共判定了幾次 TRUE、幾次 FALSE。',
    },
  ],
};
