import { describe, expect, it } from 'vitest';
import {
  advanceKnockoutMatch,
  buildKnockoutBracket,
  buildShowcaseUrl,
  CAPSTONE_BOSSES,
  CAPSTONE_DEBUG_CASES,
  CAPSTONE_PVP_MAX_TURNS,
  classifyMechaStyle,
  createCapstoneRivals,
  createDefaultCapstoneProject,
  createLeagueAiGalleryEntries,
  createRelayAiSquads,
  createSampleGalleryProjects,
  decodeShowcasePayload,
  diagnoseBattleResult,
  encodeShowcasePayload,
  evaluateCapstoneAllBosses,
  evaluateCapstoneChallenges,
  evaluateDebugCase,
  exportGalleryCsv,
  findFirstMistakeTurnIdx,
  matchFlowchartNode,
  parseClassGalleryJson,
  parseShowcaseBatchInput,
  predictBossNextAttack,
  runClassRoundRobin,
  serializeClassGalleryJson,
  simulateCapstoneBoss,
  simulateCapstonePvp,
  simulateSquadRelay,
} from './capstoneEngine';

describe('Capstone engine, flowchart compiler & showcase codec', () => {
  it('requires real progression across Boss 1-3 instead of winning on the starter template', () => {
    // 1. Default 1-rule beginner starter loses 0/3 (Rank C)
    const starter = createDefaultCapstoneProject('zh-Hant');
    const starterReport = evaluateCapstoneAllBosses(starter.code, starter.nodes);
    expect(starterReport.ok).toBe(true);
    expect(starterReport.syntaxError).toBeUndefined();
    expect(starterReport.bossesCleared).toBe(0);
    expect(starterReport.rank).toBe('C');
    expect(starterReport.results.every((r) => !r.won)).toBe(true);
    expect(matchFlowchartNode(starter.nodes, { hp: 25, bossHp: 100, energy: 20, turn: 2 })).toBe('r1');
    expect(matchFlowchartNode(starter.nodes, { hp: 80, bossHp: 100, energy: 20, turn: 2 })).toBe('default');

    // 2. Pure STRIKE spam fails Tier 1 (0/3)
    const pureStrike = `static String decideMove(int hp, int bossHp, int energy, int turn) { return "STRIKE"; }`;
    const strikeReport = evaluateCapstoneAllBosses(pureStrike);
    expect(strikeReport.bossesCleared).toBe(0);
    expect(strikeReport.rank).toBe('C');

    // 3. OVERDRIVE (energy >= 40) + STRIKE beats Tier 1 Sentinel, fails Tier 2 Pulse Titan (1/3, Rank B)
    const odOnly = `static String decideMove(int hp, int bossHp, int energy, int turn) {
      if (energy >= 40) return "OVERDRIVE";
      return "STRIKE";
    }`;
    const odReport = evaluateCapstoneAllBosses(odOnly);
    expect(odReport.results[0].won).toBe(true);
    expect(odReport.results[1].won).toBe(false);
    expect(odReport.bossesCleared).toBe(1);
    expect(odReport.rank).toBe('B');

    // 4. Dumb CHARGE + OVERDRIVE without SHIELD still cannot beat Tier 2 Pulse Titan (1/3)
    const noShield = `static String decideMove(int hp, int bossHp, int energy, int turn) {
      if (hp <= 55) return "CHARGE";
      if (energy >= 40) return "OVERDRIVE";
      return "STRIKE";
    }`;
    const noShieldReport = evaluateCapstoneAllBosses(noShield);
    expect(noShieldReport.results[0].won).toBe(true);
    expect(noShieldReport.results[1].won).toBe(false);
    expect(noShieldReport.bossesCleared).toBe(1);

    // 5. Well-structured 4-rule gallery samples climb from Rank A (2/3) to Rank S (3/3)
    const samples = createSampleGalleryProjects('zh-Hant');
    const aReport = evaluateCapstoneAllBosses(samples[0].project.code, samples[0].project.nodes);
    expect(aReport.bossesCleared).toBe(2);
    expect(aReport.rank).toBe('A');

    const sProj = samples[1].project;
    expect(matchFlowchartNode(sProj.nodes, { hp: 80, bossHp: 25, energy: 50, turn: 2 })).toBe('c1');
    expect(matchFlowchartNode(sProj.nodes, { hp: 80, bossHp: 100, energy: 30, turn: 3 })).toBe('c2');
    expect(matchFlowchartNode(sProj.nodes, { hp: 80, bossHp: 100, energy: 60, turn: 2 })).toBe('c3');
    expect(matchFlowchartNode(sProj.nodes, { hp: 40, bossHp: 100, energy: 20, turn: 2 })).toBe('c4');
    expect(matchFlowchartNode(sProj.nodes, { hp: 90, bossHp: 100, energy: 20, turn: 2 })).toBe('default');

    const sReport = evaluateCapstoneAllBosses(sProj.code, sProj.nodes);
    expect(sReport.bossesCleared).toBe(3);
    expect(sReport.rank).toBe('S');
    expect(sReport.totalScore).toBeGreaterThanOrEqual(780);
  });

  it('penalizes OVERDRIVE when energy < 40 and captures syntax errors safely', () => {
    const spamOverdrive = `static String decideMove(int hp, int bossHp, int energy, int turn) { return "OVERDRIVE"; }`;
    const res = simulateCapstoneBoss(spamOverdrive, CAPSTONE_BOSSES[0]);
    expect(res.logs[0].move).toBe('OVERDRIVE');
    expect(res.logs[0].playerDmg).toBe(5);
    expect(res.won).toBe(false);

    const brokenCode = `static String decideMove(int hp, int bossHp, int energy, int turn) { return 123; }`;
    const brokenReport = evaluateCapstoneAllBosses(brokenCode);
    expect(brokenReport.ok).toBe(false);
    expect(brokenReport.syntaxError).toBeDefined();
  });

  it('round-trips Traditional Chinese capstone projects cleanly through shareable showcase URLs', () => {
    const orig = createDefaultCapstoneProject('zh-Hant');
    orig.mechName = '蒼穹一號-ALPHA';
    orig.author = '林小安 302';
    orig.pitch = '第3回合盾抗＋殘血超載斬殺';
    orig.accent = 'lime';

    const encoded = encodeShowcasePayload(orig);
    expect(encoded.length).toBeGreaterThan(20);
    expect(encoded).not.toMatch(/[+/=]/);

    const url = buildShowcaseUrl(orig, 'https://stevehelloworld.github.io', '/neo-grid-zero/');
    expect(url).toContain('?showcase=');

    const decoded = decodeShowcasePayload(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded?.mechName).toBe('蒼穹一號-ALPHA');
    expect(decoded?.author).toBe('林小安 302');
    expect(decoded?.pitch).toBe('第3回合盾抗＋殘血超載斬殺');
    expect(decoded?.accent).toBe('lime');
    expect(decoded?.nodes).toHaveLength(orig.nodes.length);
    expect(decoded?.code).toBe(orig.code);

    expect(decodeShowcasePayload('not-valid-base64!!!')).toBeNull();
  });

  it('batch-imports student showcase URLs, creates RANK A vs RANK S demo pair, and exports sorted CSV', () => {
    const samples = createSampleGalleryProjects('zh-Hant');
    expect(samples).toHaveLength(2);

    const url1 = `https://stevehelloworld.github.io/neo-grid-zero/?showcase=${samples[0].rawPayload}`;
    const url2 = `https://stevehelloworld.github.io/neo-grid-zero/?showcase=${samples[1].rawPayload}`;

    const parsed = parseShowcaseBatchInput(`${url1}\n${url1}\nnot-a-valid-link\n${url2}`);
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.invalidCount).toBe(1);

    const evaluated = parsed.entries.map((e) => ({
      project: e.project,
      report: evaluateCapstoneAllBosses(e.project.code, e.project.nodes),
    }));
    const csv = exportGalleryCsv(evaluated);
    const lines = csv.split('\n');
    expect(lines[0]).toBe(
      'Rank,Author,MechName,TotalScore,BossesCleared,Grade,T1_Score,T2_Score,T3_Score,RulesCount',
    );
    // Row 1 must be Champion AEGIS-NOVA (RANK S), Row 2 BYTE-VANGUARD (RANK A)
    expect(lines[1]).toContain('AEGIS-NOVA');
    expect(lines[1]).toContain(',S,');
    expect(lines[2]).toContain('BYTE-VANGUARD');
    expect(lines[2]).toContain(',A,');

    // Separate import batches and language variants must never collide on entry IDs
    const batchA = parseShowcaseBatchInput(url1);
    const batchB = parseShowcaseBatchInput(url2);
    expect(batchA.entries[0].id).not.toBe(batchB.entries[0].id);

    const enSamples = createSampleGalleryProjects('en');
    const allIds = new Set([...samples, ...enSamples].map((s) => s.id));
    expect(allIds.size).toBe(4);

    // serializeClassGalleryJson -> parseClassGalleryJson round-trip + deduplication
    const jsonText = serializeClassGalleryJson([...samples, ...enSamples, samples[0]], 'AP CSA 302');
    const rawParsed = JSON.parse(jsonText) as { version: number; className: string; entries: Array<{ mechName?: string; author?: string }> };
    expect(rawParsed.version).toBe(1);
    expect(rawParsed.className).toBe('AP CSA 302');
    expect(rawParsed.entries[0].mechName).toBe('BYTE-VANGUARD');

    const roundTripped = parseClassGalleryJson(jsonText);
    expect(roundTripped.className).toBe('AP CSA 302');
    expect(roundTripped.entries).toHaveLength(4);
    expect(new Set(roundTripped.entries.map((e) => e.id)).size).toBe(4);
  });

  it('predicts boss attacks and diagnoses win, unshielded heavy defeat, and Overclock KO', () => {
    // Tier 1 steady 18 DMG before Turn 8, Overclock +12/turn from Turn 9+
    expect(predictBossNextAttack(CAPSTONE_BOSSES[0], 3, 105)).toEqual({
      dmg: 18,
      heavy: false,
      enraged: false,
      overclock: false,
    });
    expect(predictBossNextAttack(CAPSTONE_BOSSES[0], 10, 105)).toEqual({
      dmg: 42,
      heavy: false,
      enraged: false,
      overclock: true,
    });
    // Tier 2 heavy on turn 3 = 50 DMG
    expect(predictBossNextAttack(CAPSTONE_BOSSES[1], 3, 120)).toEqual({
      dmg: 50,
      heavy: true,
      enraged: false,
      overclock: false,
    });
    // Tier 3 turn 3 enraged (<= 65 HP) = 52 + 6 = 58 DMG
    expect(predictBossNextAttack(CAPSTONE_BOSSES[2], 3, 60)).toEqual({
      dmg: 58,
      heavy: true,
      enraged: true,
      overclock: false,
    });

    // Diagnosis: victory
    const champ = createSampleGalleryProjects('zh-Hant')[1].project;
    const winRes = simulateCapstoneBoss(champ.code, CAPSTONE_BOSSES[2], champ.nodes);
    const winMsg = diagnoseBattleResult(winRes, 'zh-Hant');
    expect(winMsg).toContain('擊破');

    // Diagnosis: unshielded heavy defeat against Pulse Titan
    const spamOd = `static String decideMove(int hp, int bossHp, int energy, int turn) {
      if (hp <= 55) return "CHARGE";
      if (energy >= 40) return "OVERDRIVE";
      return "STRIKE";
    }`;
    const timeoutOrDefeat = simulateCapstoneBoss(spamOd, CAPSTONE_BOSSES[1]);
    const diag1 = diagnoseBattleResult(timeoutOrDefeat, 'zh-Hant');
    expect(diag1).toMatch(/重砲|回合/);

    const pureStrikeT2 = simulateCapstoneBoss(
      `static String decideMove(int hp, int bossHp, int energy, int turn) { return "STRIKE"; }`,
      CAPSTONE_BOSSES[1],
    );
    expect(diagnoseBattleResult(pureStrikeT2, 'zh-Hant')).toContain('未用 SHIELD 格擋');

    // Diagnosis: Overclock KO on Tier 1 with all-shield/heal stalling
    const stallT1 = simulateCapstoneBoss(
      `static String decideMove(int hp, int bossHp, int energy, int turn) {
        if (energy >= 15) return "SHIELD";
        return "CHARGE";
      }`,
      CAPSTONE_BOSSES[0],
    );
    expect(stallT1.won).toBe(false);
    expect(stallT1.finalHp).toBe(0);
    expect(diagnoseBattleResult(stallT1, 'zh-Hant')).toContain('暴走');
  });

  it('supports mutators (rapid/siphon/mirror), 6 special challenges, 4 debug cases, and 1v1 PvP duels', () => {
    // 1. Mutators
    expect(predictBossNextAttack(CAPSTONE_BOSSES[0], 2, 105, 'rapid')).toEqual({
      dmg: 32,
      heavy: true,
      enraged: false,
      overclock: false,
    });
    expect(predictBossNextAttack(CAPSTONE_BOSSES[1], 2, 135, 'rapid')).toEqual({
      dmg: 38,
      heavy: true,
      enraged: false,
      overclock: false,
    });

    const strikeCode = `static String decideMove(int hp, int bossHp, int energy, int turn) { return "STRIKE"; }`;
    const siphonLog = simulateCapstoneBoss(strikeCode, CAPSTONE_BOSSES[0], [], 'siphon').logs[0];
    // Start 30 + 15 (STRIKE) - 10 (siphon) = 35 EN
    expect(siphonLog.endEnergy).toBe(35);

    const mirrorLog = simulateCapstoneBoss(strikeCode, CAPSTONE_BOSSES[0], [], 'mirror').logs[0];
    // Turn 1 odd: 30% of 14 = 4 reflected + 18 boss = 22 total dmg -> 100 - 22 = 78 HP
    expect(mirrorLog.endHp).toBe(78);

    // 4th Mutator: regen (+5 HP on <30 DMG turns; OVERDRIVE triggers Armor Break +8 DMG & blocks regen)
    const regenStrikeLog = simulateCapstoneBoss(strikeCode, CAPSTONE_BOSSES[1], [], 'regen').logs[0];
    expect(regenStrikeLog.endBossHp).toBe(135 - 14 + 5);
    const odCode = `static String decideMove(int hp, int bossHp, int energy, int turn) {
      if (energy >= 40) return "OVERDRIVE";
      return "STRIKE";
    }`;
    const regenOdLog = simulateCapstoneBoss(odCode, CAPSTONE_BOSSES[1], [], 'regen').logs[1];
    expect(regenOdLog.move).toBe('OVERDRIVE');
    expect(regenOdLog.playerDmg).toBe(44);
    expect(regenOdLog.note.en).toContain('Armor Break');

    // 2. 8 Special Constraint Challenges + Persistent Medal Unlocks
    const starter = createDefaultCapstoneProject('zh-Hant');
    const starterChallenges = evaluateCapstoneChallenges(
      starter,
      evaluateCapstoneAllBosses(starter.code, starter.nodes),
      [],
    );
    expect(starterChallenges).toHaveLength(8);
    expect(starterChallenges.every((c) => !c.passed)).toBe(true);

    const persistentStarter = evaluateCapstoneChallenges(
      starter,
      evaluateCapstoneAllBosses(starter.code, starter.nodes),
      ['rapid', 'siphon', 'mirror', 'regen'],
      ['speedrun'],
      5,
    );
    expect(persistentStarter.find((c) => c.id === 'speedrun')?.passed).toBe(true);
    expect(persistentStarter.find((c) => c.id === 'speedrun')?.passedNow).toBe(false);
    expect(persistentStarter.find((c) => c.id === 'mutator-all')?.passed).toBe(true);
    expect(persistentStarter.find((c) => c.id === 'pvp-gym')?.passed).toBe(true);

    const champ = createSampleGalleryProjects('zh-Hant')[1].project;
    expect(simulateCapstoneBoss(champ.code, CAPSTONE_BOSSES[1], champ.nodes, 'regen').won).toBe(true);
    const champChallenges = evaluateCapstoneChallenges(
      champ,
      evaluateCapstoneAllBosses(champ.code, champ.nodes),
      [],
    );
    expect(champChallenges.find((c) => c.id === 'zero-err')?.passed).toBe(true);
    expect(champChallenges.find((c) => c.id === 'noheal')?.passedNow).toBe(false);

    // Rebalanced rapid/regen mutators have clean 3/3 human solutions while generic AEGIS gets <3/3
    expect(evaluateCapstoneAllBosses(champ.code, [], 'rapid').bossesCleared).toBeLessThan(3);
    expect(evaluateCapstoneAllBosses(champ.code, [], 'regen').bossesCleared).toBeLessThan(3);

    const rapidHumanCode = `static String decideMove(int hp, int bossHp, int energy, int turn) {
      if (bossHp <= 36 && energy >= 40) return "OVERDRIVE";
      if (turn % 2 == 0 && energy >= 15) return "SHIELD";
      if (hp <= 55) return "CHARGE";
      if (energy >= 55) return "OVERDRIVE";
      return "STRIKE";
    }`;
    expect(evaluateCapstoneAllBosses(rapidHumanCode, [], 'rapid').bossesCleared).toBe(3);

    const regenHumanCode = `static String decideMove(int hp, int bossHp, int energy, int turn) {
      if (bossHp <= 36 && energy >= 40) return "OVERDRIVE";
      if (turn % 3 == 0 && energy >= 15) return "SHIELD";
      if (energy >= 55) return "OVERDRIVE";
      return "CHARGE";
    }`;
    expect(evaluateCapstoneAllBosses(regenHumanCode, [], 'regen').bossesCleared).toBe(3);

    const nohealCode = `static String decideMove(int hp, int bossHp, int energy, int turn) {
      if (bossHp <= 36 && energy >= 40) return "OVERDRIVE";
      if (turn % 3 == 0 && energy >= 15) return "SHIELD";
      if (energy >= 50) return "OVERDRIVE";
      if (hp <= 25) return "CHARGE";
      return "STRIKE";
    }`;
    const nohealChallenges = evaluateCapstoneChallenges(
      { ...champ, code: nohealCode },
      evaluateCapstoneAllBosses(nohealCode, []),
      [],
    );
    expect(nohealChallenges.find((c) => c.id === 'noheal')?.passedNow).toBe(true);

    const golfChamp = {
      ...champ,
      code: `static String decideMove(int hp, int bossHp, int energy, int turn) {
        if (turn % 3 == 0 && energy >= 15) return "SHIELD";
        if ((bossHp <= 36 && energy >= 40) || energy >= 55) return "OVERDRIVE";
        if (hp <= 55) return "CHARGE";
        return "STRIKE";
      }`,
    };
    const golfChallenges = evaluateCapstoneChallenges(
      golfChamp,
      evaluateCapstoneAllBosses(golfChamp.code, []),
      ['rapid'],
    );
    expect(golfChallenges.find((c) => c.id === 'golf')?.passed).toBe(true);
    expect(golfChallenges.find((c) => c.id === 'mutator')?.passed).toBe(true);

    // 3. All 8 Debug Clinic Cases: buggy fails, intended fix passes, findFirstMistakeTurnIdx locates mistake
    expect(CAPSTONE_DEBUG_CASES).toHaveLength(8);
    for (const dbg of CAPSTONE_DEBUG_CASES) {
      const res = evaluateDebugCase(dbg, dbg.buggyCode);
      expect(res.passed).toBe(false);
      const mistIdx = findFirstMistakeTurnIdx(res.result);
      expect(mistIdx).toBeGreaterThanOrEqual(0);
      expect(mistIdx).toBeLessThan(res.result.logs.length);
    }
    expect(
      evaluateDebugCase(
        CAPSTONE_DEBUG_CASES[0],
        CAPSTONE_DEBUG_CASES[0].buggyCode.replace('if (hp <= 90) {\n    return "STRIKE";\n  }\n', ''),
      ).passed,
    ).toBe(true);
    expect(
      evaluateDebugCase(
        CAPSTONE_DEBUG_CASES[1],
        CAPSTONE_DEBUG_CASES[1].buggyCode.replace('energy >= 25', 'energy >= 40'),
      ).passed,
    ).toBe(true);
    expect(
      evaluateDebugCase(
        CAPSTONE_DEBUG_CASES[2],
        CAPSTONE_DEBUG_CASES[2].buggyCode.replace('turn % 3 == 0 || energy >= 15', 'turn % 3 == 0 && energy >= 15'),
      ).passed,
    ).toBe(true);
    expect(
      evaluateDebugCase(
        CAPSTONE_DEBUG_CASES[3],
        CAPSTONE_DEBUG_CASES[3].buggyCode.replace('hp <= 25', 'hp <= 55'),
      ).passed,
    ).toBe(true);
    expect(
      evaluateDebugCase(
        CAPSTONE_DEBUG_CASES[4],
        CAPSTONE_DEBUG_CASES[4].buggyCode.replace('turn % 3 == 0', 'turn % 2 == 0'),
      ).passed,
    ).toBe(true);
    expect(
      evaluateDebugCase(
        CAPSTONE_DEBUG_CASES[5],
        CAPSTONE_DEBUG_CASES[5].buggyCode.replace('turn % 2 == 1', 'turn % 2 == 0'),
      ).passed,
    ).toBe(true);
    expect(
      evaluateDebugCase(
        CAPSTONE_DEBUG_CASES[6],
        CAPSTONE_DEBUG_CASES[6].buggyCode.replace('energy >= 75', 'energy >= 55'),
      ).passed,
    ).toBe(true);
    expect(
      evaluateDebugCase(
        CAPSTONE_DEBUG_CASES[7],
        CAPSTONE_DEBUG_CASES[7].buggyCode.replace('energy >= 95', 'energy >= 55'),
      ).passed,
    ).toBe(true);

    // 4. 1v1 PvP & 5 AI Rivals
    const rivals = createCapstoneRivals('zh-Hant');
    expect(rivals).toHaveLength(5);
    expect(rivals.map((r) => r.mechName)).toEqual([
      'BERSERKER-X',
      'IRON-AEGIS',
      'NOVA-PRIME',
      'MIRAGE-TURTLE',
      'APEX-PUNISHER',
    ]);
    for (const rival of rivals) {
      const rTest = simulateCapstonePvp(starter, rival);
      expect(rTest.rightError).toBeUndefined();
    }

    const pvpStarterVsNova = simulateCapstonePvp(starter, rivals[2]);
    expect(pvpStarterVsNova.winner).toBe('right');
    expect(pvpStarterVsNova.logs.length).toBeGreaterThan(0);

    // Simultaneous shield cuts 14 -> 4 DMG on Turn 1
    const shieldVsStrike = simulateCapstonePvp(
      { ...starter, code: `static String decideMove(int hp, int bossHp, int energy, int turn) { return "SHIELD"; }` },
      { ...starter, code: `static String decideMove(int hp, int bossHp, int energy, int turn) { return "STRIKE"; }` },
    );
    expect(shieldVsStrike.logs[0].leftShielded).toBe(true);
    expect(shieldVsStrike.logs[0].rightDmgDealt).toBe(4);
    expect(shieldVsStrike.logs[0].leftDmgDealt).toBe(10);

    // Pure 999-turn combat without Sudden Death runs to natural KO cleanly
    expect(CAPSTONE_PVP_MAX_TURNS).toBe(999);

    const rookieVsIron = simulateCapstonePvp(starter, rivals[1]);
    expect(rookieVsIron.turnsUsed).toBe(67);
    expect(rookieVsIron.leftFinalHp).toBe(0);
    expect(rookieVsIron.rightFinalHp).toBe(42);
    expect(rookieVsIron.winner).toBe('right');

    const [vanguardSample, aegisSample] = createSampleGalleryProjects('zh-Hant');
    const aegisVsVanguard = simulateCapstonePvp(aegisSample.project, vanguardSample.project);
    expect(aegisVsVanguard.turnsUsed).toBe(32);
    expect(aegisVsVanguard.winner).toBe('left');
    expect(aegisVsVanguard.rightFinalHp).toBe(0);

    const chargeBot = {
      ...starter,
      code: `static String decideMove(int hp, int bossHp, int energy, int turn) { return "CHARGE"; }`,
    };
    const t0 = performance.now();
    const chargeMirror = simulateCapstonePvp(chargeBot, chargeBot);
    const elapsedMs = performance.now() - t0;
    expect(chargeMirror.turnsUsed).toBe(999);
    expect(chargeMirror.leftFinalHp).toBe(100);
    expect(chargeMirror.rightFinalHp).toBe(100);
    expect(chargeMirror.winner).toBe('draw');
    expect(elapsedMs).toBeLessThan(500);
  });

  it('round-trips medals in showcase URLs and runs Class Round-Robin + Knockout Brackets cleanly', () => {
    const samples = createSampleGalleryProjects('zh-Hant');
    const badged = {
      ...samples[1].project,
      medals: ['zero-err', 'mutator-all', 'pvp-gym'],
    };
    const encoded = buildShowcaseUrl(badged, 'https://demo.local', '/').split('showcase=')[1];
    const decoded = decodeShowcasePayload(decodeURIComponent(encoded));
    expect(decoded?.medals).toEqual(['zero-err', 'mutator-all', 'pvp-gym']);

    const style = classifyMechaStyle(
      badged,
      evaluateCapstoneAllBosses(badged.code, badged.nodes),
    );
    expect(['shield', 'burst', 'sustain', 'balanced']).toContain(style.id);

    const rookieEntry = {
      id: 'gal-rookie',
      rawPayload: 'rookie',
      project: createDefaultCapstoneProject('zh-Hant'),
    };
    const pool = [...samples, rookieEntry];
    const rr = runClassRoundRobin(pool);
    expect(rr.standings).toHaveLength(3);
    expect(rr.standings[0].matches).toBe(2);

    const bracket3 = buildKnockoutBracket(pool, 8);
    expect(bracket3.size).toBe(4);
    expect(bracket3.rounds).toHaveLength(2);
    expect(bracket3.rounds[0][0].status).toBe('done');
    expect(bracket3.rounds[0][0].summary).toBe('BYE');
    expect(bracket3.rounds[0][1].status).toBe('ready');

    const readyMatch = bracket3.rounds[0][1];
    const step1 = advanceKnockoutMatch(bracket3, readyMatch.id, readyMatch.leftId!, 'Win 1');
    expect(step1.rounds[1][0].status).toBe('ready');
    const step2 = advanceKnockoutMatch(step1, step1.rounds[1][0].id, readyMatch.leftId!, 'Champ');
    expect(step2.championId).toBe(readyMatch.leftId);

    const e4 = { ...rookieEntry, id: 'gal-4' };
    const e5 = { ...rookieEntry, id: 'gal-5' };
    const bracket5 = buildKnockoutBracket([...pool, e4, e5], 8);
    expect(bracket5.size).toBe(8);
    expect(bracket5.rounds).toHaveLength(3);
  });

  it('supports 4 PvP rule variants, 3v3 KOF squad relay, and 5-AI league gallery helper', () => {
    const starter = createDefaultCapstoneProject('zh-Hant');
    const chargeBot = {
      ...starter,
      code: `static String decideMove(int hp, int bossHp, int energy, int turn) { return "CHARGE"; }`,
    };
    const strikeBot = {
      ...starter,
      code: `static String decideMove(int hp, int bossHp, int energy, int turn) { return "STRIKE"; }`,
    };
    const shieldBot = {
      ...starter,
      code: `static String decideMove(int hp, int bossHp, int energy, int turn) { return "SHIELD"; }`,
    };

    // no-heal disables CHARGE HP restoration (breaks infinite stall cleanly)
    const noHealRes = simulateCapstonePvp(chargeBot, strikeBot, { rule: 'no-heal' });
    expect(noHealRes.rule).toBe('no-heal');
    expect(noHealRes.winner).toBe('right');
    expect(noHealRes.logs[0].leftHealed).toBe(0);

    // max-energy starts both at 100 EN
    const maxEnRes = simulateCapstonePvp(strikeBot, strikeBot, { rule: 'max-energy' });
    expect(maxEnRes.logs[0].leftStartEn).toBe(100);
    expect(maxEnRes.logs[0].rightStartEn).toBe(100);

    // thorns deals 20 raw counter damage on SHIELD
    const thornsRes = simulateCapstonePvp(shieldBot, strikeBot, { rule: 'thorns' });
    expect(thornsRes.logs[0].leftDmgDealt).toBe(20);

    // 3v3 KOF Squad Relay carries winner HP + 15 pit repair
    const aiSquads = createRelayAiSquads('zh-Hant');
    expect(aiSquads).toHaveLength(2);
    const champ = createSampleGalleryProjects('zh-Hant')[1].project;
    const relay = simulateSquadRelay([champ, champ, champ], aiSquads[0].squad, 'standard');
    expect(relay.bouts.length).toBeGreaterThanOrEqual(3);
    expect(relay.bouts[0].leftStartHp).toBe(100);

    // 5-AI League Roster creates 5 unique valid gallery entries
    const leagueEntries = createLeagueAiGalleryEntries('zh-Hant');
    expect(leagueEntries).toHaveLength(5);
    expect(new Set(leagueEntries.map((e) => e.id)).size).toBe(5);
  });
});
