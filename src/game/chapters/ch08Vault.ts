import { BiText } from '../../engine/i18n/text';
import { RunResult, runStatements } from '../../engine/vm';
import { BreachLock } from '../types';

export const CH08_LOCKS: BreachLock[] = [
  {
    id: 'ch08-lock-1',
    title: { en: 'VAULT LOCK 01 // PRIVATE GUARD', zh: '金庫鎖 01 // private 封裝防護' },
    prompt: {
      en: 'Why are instance variables like energy declared private instead of public?',
      zh: '為什麼類別內的欄位（例如 energy）要宣告成 private 而非 public？',
    },
    options: [
      {
        en: 'To block external direct edits and enforce validation inside methods',
        zh: '防止外部直接竄改，改由方法統一檢查合法規則',
      },
      {
        en: 'To let every method skip constructors completely',
        zh: '為了讓每個方法都能跳過建構子執行',
      },
      {
        en: 'To convert int fields into String automatically',
        zh: '自動把 int 欄位轉成 String 型別',
      },
      {
        en: 'To share a single copy of energy across all units',
        zh: '讓所有機甲強制共用同一份 energy 數值',
      },
    ],
    correctIndex: 0,
    explanation: {
      en: 'private hides fields from outside callers so invariants (like energy >= 0) stay protected inside methods.',
      zh: 'private 可隱藏內部狀態，強迫外部必須透過建構子與方法驗證條件（如不小於 0）。',
    },
  },
  {
    id: 'ch08-lock-2',
    title: { en: 'VAULT LOCK 02 // CONSTRUCTOR SHADOWING', zh: '金庫鎖 02 // 建構子 this 區分' },
    prompt: {
      en: 'In VaultUnit(String id, int energy), what assigns the parameter energy into the object field?',
      zh: '在 VaultUnit(String id, int energy) 中，哪一行才能把參數 energy 存進物件欄位？',
    },
    options: [
      { en: 'this.energy = energy;', zh: 'this.energy = energy;' },
      { en: 'energy = energy;', zh: 'energy = energy;' },
      { en: 'return energy;', zh: 'return energy;' },
      { en: 'VaultUnit.energy = energy;', zh: 'VaultUnit.energy = energy;' },
    ],
    correctIndex: 0,
    explanation: {
      en: 'this.energy refers to the instance field, separating it from the constructor parameter of the same name.',
      zh: '當參數與欄位同名時，this.energy 代表「這個物件自己的欄位」。',
    },
  },
  {
    id: 'ch08-lock-3',
    title: { en: 'VAULT LOCK 03 // CONSTRUCTOR SIGNATURE', zh: '金庫鎖 03 // 建構子語法特徵' },
    prompt: {
      en: 'Which rule makes a constructor valid in Java?',
      zh: '下列哪一個是 Java 建構子（Constructor）的正確規則？',
    },
    options: [
      {
        en: 'Matches the exact class name and has NO return type (not even void)',
        zh: '必須與類別完全同名，且不能寫回傳型別（連 void 都不能寫）',
      },
      {
        en: 'Always uses void and starts lowercase',
        zh: '必須宣告成 void 且首字母小寫',
      },
      {
        en: 'Must be marked static',
        zh: '必須加上 static 修飾詞',
      },
      {
        en: 'Requires a return statement',
        zh: '結尾一定要寫 return 物件',
      },
    ],
    correctIndex: 0,
    explanation: {
      en: 'Constructors have the exact class name and no return type; writing void turns it into a normal method!',
      zh: '建構子沒有回傳型別；一旦多寫了 void 就會變成普通方法而不會在 new 時執行！',
    },
  },
];

export const CH08_STARTER_CODE = `class VaultUnit {
    private String id;
    private int energy;

    VaultUnit(String id, int startEnergy) {
        // Store id & startEnergy (if startEnergy < 0, clamp to 0)
        this.id = id;
        this.energy = 0;
    }

    int getEnergy() {
        return energy;
    }

    boolean drain(int amount) {
        // Reject if amount < 0 or amount > energy (return false, leave energy unchanged)
        // Otherwise subtract amount and return true!
        return false;
    }
}`;

export interface Ch08TrialSpec {
  id: string;
  waveIndex: number;
  unitId: string;
  startEnergy: number;
  firstDrain: number;
  secondDrain: number;
}

export interface Ch08TrialResult {
  label: string;
  waveIndex: number;
  passed: boolean;
  actual: string;
  expected: string;
  privateOk: boolean;
  unitId: string;
  startEnergy: number;
  finalEnergy: number;
  run: RunResult;
}

export interface Ch08BattleResult {
  passed: boolean;
  wavesCleared: number;
  totalWaves: number;
  trials: Ch08TrialResult[];
  failedTrial?: Ch08TrialResult;
}

export const CH08_WAVES: Ch08TrialSpec[] = [
  { id: 'c8-w1', waveIndex: 0, unitId: 'V1', startEnergy: 100, firstDrain: 40, secondDrain: 80 },
  { id: 'c8-w2', waveIndex: 1, unitId: 'V2', startEnergy: 50, firstDrain: -10, secondDrain: 50 },
  { id: 'c8-w3', waveIndex: 2, unitId: 'V3', startEnergy: -25, firstDrain: 10, secondDrain: 0 },
];

export function evaluateVaultBattle(
  source: string,
  custom?: { id: string; startEnergy: number; drainAmount: number },
): Ch08BattleResult {
  const specs: Ch08TrialSpec[] = custom
    ? [
        {
          id: `gm-${Date.now()}`,
          waveIndex: 0,
          unitId: custom.id,
          startEnergy: custom.startEnergy,
          firstDrain: custom.drainAmount,
          secondDrain: 10,
        },
      ]
    : CH08_WAVES;

  const hasPrivateEnergy = /\bprivate\s+int\s+energy\b/.test(source);
  const hasPrivateId = /\bprivate\s+String\s+id\b/.test(source);
  const privateOk = hasPrivateEnergy && hasPrivateId;

  const trials: Ch08TrialResult[] = [];
  let wavesCleared = 0;
  let failedTrial: Ch08TrialResult | undefined;

  for (const sp of specs) {
    const safeStart = Math.max(0, sp.startEnergy);
    const expOk1 = sp.firstDrain >= 0 && sp.firstDrain <= safeStart;
    const after1 = expOk1 ? safeStart - sp.firstDrain : safeStart;
    const expOk2 = sp.secondDrain >= 0 && sp.secondDrain <= after1;
    const after2 = expOk2 ? after1 - sp.secondDrain : after1;
    const expected = `${expOk1}:${after1}:${expOk2}:${after2}`;

    const harness = `${source}

VaultUnit unit = new VaultUnit("${sp.unitId}", ${sp.startEnergy});
boolean ok1 = unit.drain(${sp.firstDrain});
int e1 = unit.getEnergy();
boolean ok2 = unit.drain(${sp.secondDrain});
int e2 = unit.getEnergy();
System.out.println(ok1 + ":" + e1 + ":" + ok2 + ":" + e2);
`;

    const run = runStatements(harness, { maxSteps: 1000 });
    const actualRaw = run.ok ? run.stdout.trim() : 'ERR';
    const passed = run.ok && privateOk && actualRaw === expected;
    const finalEnergy = run.ok ? Number(run.finalLocals.e2?.value ?? safeStart) : safeStart;

    const tr: Ch08TrialResult = {
      label: `${sp.unitId}(${sp.startEnergy}) → drain(${sp.firstDrain}, ${sp.secondDrain})`,
      waveIndex: sp.waveIndex,
      passed,
      actual: privateOk ? actualRaw : `${actualRaw} (missing private)`,
      expected,
      privateOk,
      unitId: sp.unitId,
      startEnergy: safeStart,
      finalEnergy: Number.isNaN(finalEnergy) ? 0 : finalEnergy,
      run,
    };
    trials.push(tr);
    if (passed && !failedTrial) {
      wavesCleared++;
    } else if (!failedTrial) {
      failedTrial = tr;
      break;
    }
  }

  return {
    passed: !failedTrial && wavesCleared === specs.length,
    wavesCleared,
    totalWaves: specs.length,
    trials,
    failedTrial,
  };
}

export const CH08_TUTOR_PROMPTS: Record<string, BiText[]> = {
  recon: [
    {
      en: 'Why does changing public int energy to private int energy break u.energy = -999;?',
      zh: '把 public 換成 private 之後，為什麼外部直接寫 u.energy = -999; 會被編譯器擋下？',
    },
  ],
  battle: [
    {
      en: 'Check why drain(-10) must check bounds (amount < 0 || amount > energy) BEFORE modifying energy.',
      zh: '確認學生在扣減 energy 之前，有先檢查合法範圍並回傳 false！',
    },
  ],
};
