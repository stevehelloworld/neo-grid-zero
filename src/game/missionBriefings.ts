import { BiText } from '../engine/i18n/text';

export interface PhaseBriefingSpec {
  title: BiText;
  steps: BiText[];
  clearTitle: BiText;
  takeaway: BiText;
}

export interface ChapterBriefingSpec {
  recon: PhaseBriefingSpec;
  breach: PhaseBriefingSpec;
  battle: PhaseBriefingSpec & {
    warmupClearTitle?: BiText;
    bossName: BiText;
  };
}

export const MISSION_BRIEFINGS: Record<number, ChapterBriefingSpec> = {
  1: {
    recon: {
      title: { en: 'Why Memory Stays Stale', zh: '找出記憶體不同步的原因' },
      steps: [
        { en: 'Drag Supply → 120 and Usage → 45.', zh: '把 Supply 拉到 120、Usage 拉到 45。' },
        { en: 'Predict remaining and press EXECUTE.', zh: '輸入預測結果後按下 EXECUTE。' },
      ],
      clearTitle: { en: 'Recon Complete!', zh: '現場偵查完成！' },
      takeaway: {
        en: 'Variables store a snapshot computed at assignment time (=); they never auto-update later.',
        zh: '變數儲存的是執行 = 當下的數值快照，舊變數變動時不會回頭重算。',
      },
    },
    breach: {
      title: { en: 'Crack Reactor Locks', zh: '破解兩道反應爐鎖' },
      steps: [
        { en: 'Trace each = assignment line by line.', zh: '逐行追蹤每一次 = 賦值後的變數值。' },
        { en: 'Pick the true final register output.', zh: '選出最終真正印出或存入的結果。' },
      ],
      clearTitle: { en: 'Firewall Breached!', zh: '防火牆突破！' },
      takeaway: {
        en: 'Always execute statements top-to-bottom and remember that = overwrites memory.',
        zh: '程式由上往下逐行覆寫記憶體，務必追蹤到最後一個賦值語句。',
      },
    },
    battle: {
      title: { en: 'Defeat Overload Core', zh: '迎戰過載反應爐' },
      steps: [
        { en: 'Pass 01 Channel Swap with an int temp variable.', zh: '先用 int temp 通關 01 頻道交換。' },
        { en: 'Snapshot initialRemaining, then defeat Overload Core.', zh: '再於 02 關先備份快照並擊破三波測試。' },
      ],
      warmupClearTitle: { en: 'Warm-Up Cleared!', zh: '暖身關卡過關！' },
      bossName: { en: 'OVERLOAD CORE', zh: '過載反應爐' },
      clearTitle: { en: 'Overload Core Defeated!', zh: '過載反應爐擊破！' },
      takeaway: {
        en: 'Use a temp variable to swap cleanly and snapshot values before mutating inputs.',
        zh: '交換雙變數必備 temp，且需在修改原始輸入前先拍下初始值快照。',
      },
    },
  },
  2: {
    recon: {
      title: { en: 'Spot Integer Truncation', zh: '抓出整數除法截斷' },
      steps: [
        { en: 'Predict 17 / 5 (/), 17 % 5 (%), and exact decimal.', zh: '先預測 17 / 5 商數、餘數與精確小數。' },
        { en: 'Press DISPATCH CARGO to verify the split.', zh: '按下「鎖定預測並分配貨物」驗證結果。' },
      ],
      clearTitle: { en: 'Recon Complete!', zh: '夜市偵查完成！' },
      takeaway: {
        en: 'int / int drops decimals silently; cast one operand to (double) first to keep precision.',
        zh: '兩個 int 相除會無聲捨去小數；除法前至少有一邊需轉型為 (double)。',
      },
    },
    breach: {
      title: { en: 'Crack Ledger Locks', zh: '破解三道夜市計價鎖' },
      steps: [
        { en: 'Apply operator precedence before assignment.', zh: '先依運算優先序算完右側，再存入左側。' },
        { en: 'Watch where (double) is placed in casts.', zh: '看清楚 (double) 括號轉型套用在誰身上。' },
      ],
      clearTitle: { en: 'Ledger Breached!', zh: '夜市帳本解鎖！' },
      takeaway: {
        en: 'Casting (double) after int / int finishes is too late—the fraction is already lost.',
        zh: '若等 int / int 算完才包 (double)，小數早就被截斷救不回來。',
      },
    },
    battle: {
      title: { en: 'Defeat Truncation Titan', zh: '迎戰截斷泰坦' },
      steps: [
        { en: 'Clear 01 Cargo Splitter using /, %, and (double).', zh: '用 /、% 與 (double) 通關 01 貨物分配器。' },
        { en: 'Deploy compound ops & casting vs Truncation Titan.', zh: '再以複合指定與轉型擊破 Truncation Titan。' },
      ],
      warmupClearTitle: { en: 'Splitter Cleared!', zh: '分配器驗證完成！' },
      bossName: { en: 'TRUNCATION TITAN', zh: '截斷泰坦' },
      clearTitle: { en: 'Truncation Titan Defeated!', zh: '截斷泰坦擊破！' },
      takeaway: {
        en: 'Combine %, integer division, and early (double) casting for exact financial math.',
        zh: '善用 % 取餘數與「先轉型再除法」即可精準處理分帳與單位換算。',
      },
    },
  },
  3: {
    recon: {
      title: { en: 'Slice String Indexes', zh: '掌握字串切片與越界陷阱' },
      steps: [
        {
          en: 'Drag begin & end to slice "RON" from "DRONE" (begin is included, end stops BEFORE that index).',
          zh: '拖動拉桿從 "DRONE" 切出 "RON"（包含 begin，但停在 end 前一格！）。',
        },
        {
          en: 'Click 1 String Trap demo below to see out-of-bounds errors or String immutability.',
          zh: '點選下方任一「字串陷阱示範」，觀察超出範圍報錯或字串不可變性。',
        },
      ],
      clearTitle: { en: 'Recon Complete!', zh: '檔案偵查完成！' },
      takeaway: {
        en: 'substring(a, b) keeps [a, b-1]; out-of-range throws an exception and Strings never mutate in place.',
        zh: 'substring(a, b) 包含 a 不含 b；超出長度立即爆錯，且呼叫方法不會直接改動原字串。',
      },
    },
    breach: {
      title: { en: 'Crack Archive Locks', zh: '破解三道檔案館鎖' },
      steps: [
        { en: 'Count zero-based character indexes carefully.', zh: '從 0 開始數清楚每個字元的索引位置。' },
        { en: 'Check Math static bounds and .equals() logic.', zh: '留意 Math 靜態方法區間與 .equals() 判定。' },
      ],
      clearTitle: { en: 'Archive Unlocked!', zh: '檔案館解鎖！' },
      takeaway: {
        en: 'Always reassign returned Strings and compare Strings with .equals(), never ==.',
        zh: '字串不可變性要求把結果存回變數，比較字串內容永遠用 .equals()。',
      },
    },
    battle: {
      title: { en: 'Defeat Immutable Archivist', zh: '迎戰不變檔案官' },
      steps: [
        {
          en: '01 Initials Slicer: return "F.L." with dots, keeping original case ("Ada","Lovelace" → "A.L.").',
          zh: '01 首字母切片：回傳含句點的 "F.L." 並保留原大小寫（"Ada","Lovelace" → "A.L."）。',
        },
        {
          en: '02 Route Extractor: use indexOf("-") to return everything after "-" ("west-42" → "42").',
          zh: '02 路線代碼提取：用 indexOf("-") 找到 "-" 並回傳後方全部字元（"west-42" → "42"）。',
        },
      ],
      warmupClearTitle: { en: 'Slicer Cleared!', zh: '首字母切片過關！' },
      bossName: { en: 'IMMUTABLE ARCHIVIST', zh: '不變檔案官' },
      clearTitle: { en: 'Archivist Neutralized!', zh: '不變檔案官瓦解！' },
      takeaway: {
        en: 'Combine indexOf("-") + 1 with substring(start) to slice variable-length suffixes cleanly.',
        zh: '搭配 indexOf("-") + 1 與單參數 substring(start)，無論前綴多長都能準確切出後半段。',
      },
    },
  },
  4: {
    recon: {
      title: { en: 'Catch Priority Hijacking', zh: '揪出條件優先順序漏洞' },
      steps: [
        { en: 'First click TEST CORRUPTED AUTOPILOT to see the bug.', zh: '先按「測試故障自動駕駛」親眼目擊撞毀原因。' },
        { en: 'Then route all 3 incoming drones into the right gates.', zh: '再依優先規則手動引導 3 架無人機進正確航道。' },
      ],
      clearTitle: { en: 'Recon Complete!', zh: '空域偵查完成！' },
      takeaway: {
        en: 'In an if / else-if chain, the first true branch wins—check the strictest rule first!',
        zh: 'if / else if 只會執行第一個成立的分支，最嚴格的高優先規則必須放最上面！',
      },
    },
    breach: {
      title: { en: 'Crack Sky-Gate Locks', zh: '破解三道空域邏輯鎖' },
      steps: [
        { en: 'Evaluate && and || with short-circuit order.', zh: '依序追蹤 && / || 短路求值與 De Morgan 反轉。' },
        { en: 'Verify inclusive boundary checks (>= vs >).', zh: '看清邊界包含 (>= 與 >) 及括號優先順序。' },
      ],
      clearTitle: { en: 'Sky-Gate Breached!', zh: '空域閘門解鎖！' },
      takeaway: {
        en: 'Double-check boundary equality (>=) and negation flipping (De Morgan’s Law).',
        zh: '判斷臨界值務必檢查等號，取反整個條件時 && 與 || 必須互換（笛摩根定律）。',
      },
    },
    battle: {
      title: { en: 'Defeat Sentinel Gatekeeper', zh: '迎戰哨兵閘門王' },
      steps: [
        { en: 'Check CLEAR (trained && age >= 16) first.', zh: '最優先檢查 trained && age >= 16 回傳 "CLEAR"。' },
        { en: 'Then check PRACTICE (mentor && age >= 13), else WAIT.', zh: '接著檢查 mentor && age >= 13，其餘回傳 "WAIT"。' },
      ],
      bossName: { en: 'SENTINEL GATEKEEPER', zh: '哨兵閘門王' },
      clearTitle: { en: 'Gatekeeper Defeated!', zh: '哨兵閘門王擊破！' },
      takeaway: {
        en: 'Putting the most specific boolean rule first prevents edge pilots from being shadowed.',
        zh: '把限制最嚴格的條件排在第一位，就能徹底防止高資格條件被提早攔截。',
      },
    },
  },
  5: {
    recon: {
      title: { en: 'Fix the Broken Loop', zh: '修復壞掉的充電迴圈' },
      steps: [
        { en: 'Flip the red line charge -= 4 into charge += 4.', zh: '點紅色錯誤行 charge -= 4 切換成 charge += 4。' },
        { en: 'Fire 3 pulses (3 → 7 → 11 → 15) to hit >= 14.', zh: '連按 3 次「發射脈衝」充到 >= 14 就過關！' },
      ],
      clearTitle: { en: 'Circuit Fixed!', zh: '迴圈修復完成！' },
      takeaway: {
        en: 'Every loop step must move closer to the stop condition (>= target).',
        zh: '迴圈每一步都要朝終止條件 (>= target) 前進，才不會陷入無窮迴圈。',
      },
    },
    breach: {
      title: { en: 'Crack 3 Loop Locks', zh: '破解 3 道迴圈邏輯鎖' },
      steps: [
        { en: 'Each correct lock blasts the Infinite Coil Boss!', zh: '每答對一鎖就會發射雷射重創無窮電圈王！' },
        { en: 'Watch boundary checks (< vs <=) carefully.', zh: '小心起點與終點的邊界條件。' },
      ],
      clearTitle: { en: 'Shields Exposed!', zh: '電圈核心暴露！' },
      takeaway: {
        en: 'Off-by-one bugs hide at the loop start or final boundary.',
        zh: '迴圈差一錯誤通常發生在「一開始就結束」或「最後一圈邊界」。',
      },
    },
    battle: {
      title: { en: 'Defeat Infinite Coil', zh: '寫迴圈擊倒無窮電圈王' },
      steps: [
        { en: 'Add gain to charge in while (charge < target) and count++.', zh: '用 while (charge < target) 累加 charge += gain; 並計數 count++;。' },
        { en: 'Hit Fire Code at Boss to shatter all 3 shields!', zh: '按下「發射程式攻擊 BOSS」打破 3 層護盾！' },
      ],
      bossName: { en: 'INFINITE COIL', zh: '無窮電圈王' },
      clearTitle: { en: 'Infinite Coil KO!', zh: '無窮電圈王擊破！' },
      takeaway: {
        en: 'while (charge < target) naturally returns 0 when start is already >= target.',
        zh: 'while (charge < target) 先檢查條件再執行，已達標時自然回傳 0 次！',
      },
    },
  },
  6: {
    recon: {
      title: { en: 'Track Current & Best Streaks', zh: '追蹤即時連續與歷史最佳極值' },
      steps: [
        { en: 'Click STEP PULSE through all 8 signals ("OOXOOOXO").', zh: '點按 STEP PULSE 掃完 8 格脈衝訊號。' },
        { en: 'Enter the longest unbroken O streak and lock it.', zh: '填入過程出現過的最長連續 O 長度並鎖定。' },
      ],
      clearTitle: { en: 'Recon Complete!', zh: '掃描偵查完成！' },
      takeaway: {
        en: 'Reset currentRun on bad items while continuously saving Math.max(bestRun, currentRun).',
        zh: '遇到雜訊只歸零 current，但要隨時用 max(best, current) 把歷史巔峰鎖住。',
      },
    },
    breach: {
      title: { en: 'Crack Scanner Locks', zh: '破解四道掃描演算法鎖' },
      steps: [
        { en: 'Avoid initializing max to 0 on negative inputs!', zh: '留意全負數輸入時 max 不可錯設為 0！' },
        { en: 'Follow digit peeling (% 10 / /= 10) and streak updates.', zh: '追蹤位數拆解 (% 10 與 /= 10) 及連續狀態更新。' },
      ],
      clearTitle: { en: 'Scanner Breached!', zh: '掃描核心解鎖！' },
      takeaway: {
        en: 'Initialize extrema from the first element (or sentinel) rather than assuming positive numbers.',
        zh: '找極值請用第一筆真實資料當起點，才不會在全負數測資被 0 騙過。',
      },
    },
    battle: {
      title: { en: 'Defeat Noise Phantom', zh: '迎戰雜訊幻影' },
      steps: [
        { en: 'Scan readings with charAt(i) == \'O\' or substring.', zh: '用 for 迴圈搭配 charAt(i) == \'O\' 或 substring 逐字元掃描。' },
        { en: 'Maintain both cur and best in one pass ("" → 0).', zh: '單次掃描同時更新 cur 與 best（空字串回傳 0）。' },
      ],
      bossName: { en: 'NOISE PHANTOM', zh: '雜訊幻影' },
      clearTitle: { en: 'Noise Phantom Defeated!', zh: '雜訊幻影清除！' },
      takeaway: {
        en: 'Dual-register tracking solves streak problems cleanly in O(n) single pass.',
        zh: '一組 cur + best 雙暫存器即可在單次走訪 O(n) 解出所有連續極值題型。',
      },
    },
  },
  7: {
    recon: {
      title: { en: 'Compare Nested Loop Shapes', zh: '觀察巢狀迴圈掃描形狀' },
      steps: [
        { en: 'Choose Triangle or Rectangle & set rows.', zh: '選擇三角形 (c <= r) 或矩形掃描並設定列數。' },
        { en: 'Press SWEEP RADAR to watch outer × inner visits.', zh: '按 SWEEP RADAR 觀察內外層執行格數差異。' },
      ],
      clearTitle: { en: 'Recon Complete!', zh: '雷達偵查完成！' },
      takeaway: {
        en: 'Linking the inner bound (c <= r) to the outer variable creates a growing triangular sweep.',
        zh: '把內層上限綁到外層變數 (c <= r) 會掃出三角形；固定上限則掃出矩形。',
      },
    },
    breach: {
      title: { en: 'Crack Radar Locks', zh: '破解三道巢狀雷達鎖' },
      steps: [
        { en: 'Multiply outer iterations by inner iterations.', zh: '將外層與內層的真實執行次數展開相乘。' },
        { en: 'Predict how doubling n multiplies total grid visits.', zh: '思考 n 變成 2 倍時，二維運算量會暴增幾倍。' },
      ],
      clearTitle: { en: 'Radar Breached!', zh: '雷達陣列解鎖！' },
      takeaway: {
        en: 'Nested n × n loops scale quadratically—doubling n multiplies work by 4x.',
        zh: '雙層 n × n 巢狀迴圈呈平方級成長，當 n 加倍時總運算次數會暴增 4 倍。',
      },
    },
    battle: {
      title: { en: 'Defeat Quadratic Hydra', zh: '迎戰平方九頭蛇' },
      steps: [
        { en: 'Implement sweep(rows): build rows lines where line r has r "#" symbols.', zh: '實作 sweep(rows) 輸出第 r 列含 r 個 # 的三角形。' },
        { en: 'Join lines with "\\n" (no trailing newline, sweep(0) -> "").', zh: '列間加 "\\n" 但最末行不可加（sweep(0) 回傳 ""）。' },
      ],
      bossName: { en: 'QUADRATIC HYDRA', zh: '平方九頭蛇' },
      clearTitle: { en: 'Quadratic Hydra Defeated!', zh: 'Act II 平方九頭蛇擊破！' },
      takeaway: {
        en: 'Guard fenceposts cleanly: append "\\n" only when r < rows so no trailing newline leaks.',
        zh: '只要在 r < rows 時才補 "\\n"，就能乾淨避開最常見的柵欄柱尾行換行錯誤。',
      },
    },
  },
  8: {
    recon: {
      title: { en: 'Seal Exposed Vault Fields', zh: '測試欄位外洩與 private 封裝' },
      steps: [
        { en: 'Notice public energy lets u.energy = -999 corrupt the vault.', zh: '點「試著入侵」觀察 public 欄位被外部直接改壞的情況。' },
        { en: 'Toggle to private int energy and test valid u.drain(40).', zh: '切換成 private int energy 並用 u.drain(40) 驗證合法扣款。' },
      ],
      clearTitle: { en: 'Vault Guard Online!', zh: '金庫防護上鎖！' },
      takeaway: {
        en: 'private fields force callers to pass through validated constructors and mutator methods.',
        zh: '把欄位宣告為 private，就能逼迫所有外部程式經由建構子與方法驗證規則。',
      },
    },
    breach: {
      title: { en: 'Crack 3 Encapsulation Locks', zh: '破解三道物件封裝邏輯鎖' },
      steps: [
        { en: 'Separate instance fields from constructor parameters with this.', zh: '用 this 區分同名的物件欄位與建構子參數。' },
        { en: 'Verify valid constructor rules (exact class name, no return type).', zh: '檢查建構子必須與類別同名且連 void 都不能寫。' },
      ],
      clearTitle: { en: 'Foundry Breached!', zh: '工廠機甲邏輯鎖破解！' },
      takeaway: {
        en: 'Constructors have no return type and initialize private state safely using this.field.',
        zh: '建構子沒有回傳型別，並使用 this.欄位 幫新物件建立合法初始狀態。',
      },
    },
    battle: {
      title: { en: 'Seal Leaked Chassis', zh: '封鎖外洩裝甲' },
      steps: [
        { en: 'Keep id and energy private; clamp startEnergy < 0 to 0.', zh: '確保 id 與 energy 為 private，且建構子將負初始電量設為 0。' },
        { en: 'Implement drain(amount): return false if amount < 0 or > energy.', zh: '實作 drain(amount)：不合法就維持電量不變並回傳 false。' },
      ],
      bossName: { en: 'LEAKED CHASSIS', zh: '外洩裝甲' },
      clearTitle: { en: 'Leaked Chassis Sealed!', zh: '外洩裝甲已封鎖！' },
      takeaway: {
        en: 'Class invariants hold when private state can only change inside guarded methods.',
        zh: '只要欄位私有且建構子與修改方法都有防守檢查，物件狀態永遠安全一致。',
      },
    },
  },
  9: {
    recon: {
      title: { en: 'Inspect Reference Aliasing', zh: '實測物件參照別名（Aliasing）' },
      steps: [
        { en: 'Run b.boost(20) while b = a to watch BOTH a and b mutate.', zh: '在 Squad b = a; 狀態下執行 b.boost(20)，觀察 a 為何跟著變 70！' },
        { en: 'Switch to new Squad("B", 50) to spawn a distinct object.', zh: '改寫成 new Squad("B", 50) 才真正獨立出第二台機甲。' },
      ],
      clearTitle: { en: 'Aliasing Trap Neutralized!', zh: '參照別名陷阱已解除！' },
      takeaway: {
        en: 'Assignment (b = a) copies a reference handle; only new allocates a separate object.',
        zh: '變數賦值 b = a 只會複製同一把物件鑰匙；只有 new 才會真正蓋出新物件。',
      },
    },
    breach: {
      title: { en: 'Crack 3 Squadron Link Locks', zh: '破解三道物件聯防邏輯鎖' },
      steps: [
        { en: 'Trace shared aliases, static class members, and pure queries.', zh: '釐清參照共用、static 類別方法與純查詢函式的差別。' },
      ],
      clearTitle: { en: 'Squadron Bus Synchronized!', zh: '聯防總線破解成功！' },
      takeaway: {
        en: 'static helpers belong to the class and inspect object parameters without mutating them.',
        zh: 'static 輔助方法屬於整個類別，比較傳入物件時只讀取欄位狀態、不該偷偷修改它們。',
      },
    },
    battle: {
      title: { en: 'Defeat Mirror Specter', zh: '擊破鏡像幽靈' },
      steps: [
        { en: 'Compare a.getPower() and b.getPower(), or return "TIE" on equal power.', zh: '比較 a.getPower() 與 b.getPower() 回傳較強小隊名稱，平手回傳 "TIE"。' },
        { en: 'Never mutate a or b with boost() inside stronger().', zh: '絕對不要在 stronger() 裡面呼叫 boost() 更動兩隊戰力。' },
      ],
      bossName: { en: 'MIRROR SPECTER', zh: '鏡像幽靈' },
      clearTitle: { en: 'Act III Squadron Link Complete!', zh: 'Act III 雙機聯防破關！' },
      takeaway: {
        en: 'Pure comparison methods leave caller objects untouched while cleanly breaking ties.',
        zh: '純查詢比較方法既能處理平手邊界，又能完整保留呼叫端的物件狀態不被破壞。',
      },
    },
  },
};
