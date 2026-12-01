import { BiText } from '../../engine/i18n/text';
import { RunResult, runStatements } from '../../engine/vm';
import { BreachLock } from '../types';

export const CH09_LOCKS: BreachLock[] = [
  {
    id: 'ch09-lock-1',
    title: { en: 'LINK LOCK 01 // ALIASING', zh: '聯防鎖 01 // 參照別名陷阱' },
    prompt: {
      en: 'After Squad a = new Squad("A", 50); Squad b = a; b.boost(20); what is a.getPower()?',
      zh: '執行 Squad a = new Squad("A", 50); Squad b = a; b.boost(20); 後，a.getPower() 是多少？',
    },
    options: [
      { en: '70 (a and b point to the same object)', zh: '70（a 與 b 指向同一個物件）' },
      { en: '50 (b is a separate copy)', zh: '50（b 是獨立複製品）' },
      { en: '20', zh: '20' },
      { en: '0', zh: '0' },
    ],
    correctIndex: 0,
    explanation: {
      en: 'b = a copies the object reference, NOT the object itself—mutating through b affects a!',
      zh: 'b = a 只複製參照指標，兩者共用同一份實體，改 b 就會同時改到 a。',
    },
  },
  {
    id: 'ch09-lock-2',
    title: { en: 'LINK LOCK 02 // STATIC METHODS', zh: '聯防鎖 02 // static 共享成員' },
    prompt: {
      en: 'How should a static helper compare(a, b) be invoked from outside its class?',
      zh: '類別裡的 static 方法或計數欄位屬於誰、通常如何呼叫？',
    },
    options: [
      { en: 'Via the Class name (e.g. Squad.getTotal())', zh: '屬於整個類別，直接用「類別名稱.方法()」呼叫' },
      { en: 'Impossible unless using this.compare', zh: '一定要用 this 才叫得到' },
      { en: 'Creates a private copy per variable', zh: '每個物件各自複製一份獨立值' },
      { en: 'Only runs inside loops', zh: '只能在迴圈裡使用' },
    ],
    correctIndex: 0,
    explanation: {
      en: 'static belongs to the class itself rather than individual object instances.',
      zh: 'static 成員由全類別共享，不依賴特定物件實例。',
    },
  },
  {
    id: 'ch09-lock-3',
    title: { en: 'LINK LOCK 03 // PURE QUERY VS MUTATE', zh: '聯防鎖 03 // 純查詢不破壞原物件' },
    prompt: {
      en: 'When stronger(Squad a, Squad b) inspects both objects, what should it avoid?',
      zh: '撰寫查詢方法 stronger(Squad a, Squad b) 比較兩隊戰力時，應該避免什麼？',
    },
    options: [
      {
        en: 'Calling mutators like a.boost(...) that alter caller objects',
        zh: '呼叫 boost() 等修改原物件狀態的副作用方法',
      },
      { en: 'Calling a.getPower()', zh: '呼叫 a.getPower() 讀取戰力' },
      { en: 'Returning a String name', zh: '回傳較強小隊的名字' },
      { en: 'Checking a.getPower() == b.getPower()', zh: '比較兩者是否平手' },
    ],
    correctIndex: 0,
    explanation: {
      en: 'Pure query methods only call read accessors without side-effecting the objects passed in.',
      zh: '純查詢方法只應讀取屬性比較，避免意外修改傳入物件的狀態。',
    },
  },
];

export const SQUAD_CLASS_HARNESS = `class Squad {
    private String name;
    private int power;
    static int totalCreated = 0;

    Squad(String name, int power) {
        this.name = name;
        this.power = power;
        totalCreated++;
    }

    String getName() {
        return name;
    }

    int getPower() {
        return power;
    }

    void boost(int pts) {
        power += pts;
    }

    static int getTotal() {
        return totalCreated;
    }
}`;

export const CH09_STARTER_CODE = `// Available Squad methods: a.getName(), a.getPower(), b.getName(), b.getPower()
static String stronger(Squad a, Squad b) {
    // Return the name of the squad with higher power.
    // If both have equal power, return "TIE".
    // Example: stronger(Alpha:80, Beta:65) -> "Alpha"
    // Example: stronger(UnitA:50, UnitB:50) -> "TIE"
    return "";
}`;

export interface Ch09TrialSpec {
  id: string;
  waveIndex: number;
  aName: string;
  aPower: number;
  bName: string;
  bPower: number;
  expected: string;
}

export interface Ch09TrialResult {
  spec: Ch09TrialSpec;
  waveIndex: number;
  passed: boolean;
  actual: string;
  unchanged: boolean;
  run: RunResult;
}

export interface Ch09BattleResult {
  passed: boolean;
  wavesCleared: number;
  totalWaves: number;
  trials: Ch09TrialResult[];
  failedTrial?: Ch09TrialResult;
}

export const CH09_WAVES: Ch09TrialSpec[][] = [
  [
    { id: 'c9-w1-1', waveIndex: 0, aName: 'Alpha', aPower: 80, bName: 'Beta', bPower: 65, expected: 'Alpha' },
    { id: 'c9-w1-2', waveIndex: 0, aName: 'Nova', aPower: 40, bName: 'Apex', bPower: 95, expected: 'Apex' },
  ],
  [
    { id: 'c9-w2-1', waveIndex: 1, aName: 'UnitA', aPower: 50, bName: 'UnitB', bPower: 50, expected: 'TIE' },
    { id: 'c9-w2-2', waveIndex: 1, aName: 'Zero', aPower: 0, bName: 'One', bPower: 1, expected: 'One' },
  ],
  [
    { id: 'c9-w3-1', waveIndex: 2, aName: 'Titan', aPower: 120, bName: 'Echo', bPower: 120, expected: 'TIE' },
    { id: 'c9-w3-2', waveIndex: 2, aName: 'Vanguard', aPower: 150, bName: 'Shadow', bPower: 149, expected: 'Vanguard' },
  ],
];

export function evaluateSquadronBattle(
  source: string,
  custom?: { aName: string; aPower: number; bName: string; bPower: number },
): Ch09BattleResult {
  const waves: Ch09TrialSpec[][] = custom
    ? [
        [
          {
            id: `gm-${Date.now()}`,
            waveIndex: 0,
            aName: custom.aName,
            aPower: custom.aPower,
            bName: custom.bName,
            bPower: custom.bPower,
            expected:
              custom.aPower > custom.bPower
                ? custom.aName
                : custom.bPower > custom.aPower
                  ? custom.bName
                  : 'TIE',
          },
        ],
      ]
    : CH09_WAVES;

  const trials: Ch09TrialResult[] = [];
  let wavesCleared = 0;
  let failedTrial: Ch09TrialResult | undefined;

  for (let w = 0; w < waves.length; w++) {
    let waveOk = true;
    for (const sp of waves[w]) {
      const harness = `${SQUAD_CLASS_HARNESS}

${source}

Squad a = new Squad("${sp.aName}", ${sp.aPower});
Squad b = new Squad("${sp.bName}", ${sp.bPower});
String ans = stronger(a, b);
int pa = a.getPower();
int pb = b.getPower();
System.out.println(ans + ":" + pa + ":" + pb);
`;
      const run = runStatements(harness, { maxSteps: 900 });
      const parts = run.ok ? run.stdout.trim().split(':') : ['ERR', '0', '0'];
      const actual = parts[0] ?? 'ERR';
      const unchanged = run.ok && Number(parts[1]) === sp.aPower && Number(parts[2]) === sp.bPower;
      const passed = run.ok && actual === sp.expected && unchanged;
      const tr: Ch09TrialResult = {
        spec: sp,
        waveIndex: w,
        passed,
        actual: unchanged ? actual : `${actual} (mutated power!)`,
        unchanged,
        run,
      };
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

export const CH09_TUTOR_PROMPTS: Record<string, BiText[]> = {
  recon: [
    {
      en: 'Point to both arrows sharing Object #1 when b = a vs pointing to two distinct objects after new Squad(...).',
      zh: '請學生觀察 b = a 時兩支指標指向同一個物件，改用 new Squad(...) 才真正建立第二台！',
    },
  ],
  battle: [
    {
      en: 'Why must stronger(a, b) compare a.getPower() and b.getPower() cleanly without calling boost()?',
      zh: '為什麼比較戰力時不能修改傳進來的物件，且要記得處理平手回傳 "TIE"？',
    },
  ],
};
