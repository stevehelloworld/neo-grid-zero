import { describe, expect, it } from 'vitest';
import {
  buildShowcaseUrl,
  CAPSTONE_BOSSES,
  compileFlowchartToJava,
  createDefaultCapstoneProject,
  createSampleGalleryProjects,
  decodeShowcasePayload,
  encodeShowcasePayload,
  evaluateCapstoneAllBosses,
  exportGalleryCsv,
  matchFlowchartNode,
  parseShowcaseBatchInput,
  simulateCapstoneBoss,
} from './capstoneEngine';

describe('Capstone engine, flowchart compiler & showcase codec', () => {
  it('compiles flowchart rules into valid Ch.01-07 Java that clears Tier 1 & Tier 2 and computes rank', () => {
    const proj = createDefaultCapstoneProject('zh-Hant');
    const code = compileFlowchartToJava(proj.nodes, proj.defaultAction);
    const report = evaluateCapstoneAllBosses(code, proj.nodes);

    expect(report.ok).toBe(true);
    expect(report.syntaxError).toBeUndefined();
    expect(report.results[0].won).toBe(true);
    expect(report.results[1].won).toBe(true);
    expect(report.bossesCleared).toBeGreaterThanOrEqual(2);
    expect(report.totalScore).toBeGreaterThan(400);

    // Check branch tracing helper
    expect(matchFlowchartNode(proj.nodes, { hp: 80, bossHp: 25, energy: 50, turn: 2 })).toBe('r1');
    expect(matchFlowchartNode(proj.nodes, { hp: 80, bossHp: 100, energy: 30, turn: 3 })).toBe('r2');
    expect(matchFlowchartNode(proj.nodes, { hp: 30, bossHp: 100, energy: 20, turn: 2 })).toBe('r3');
    expect(matchFlowchartNode(proj.nodes, { hp: 90, bossHp: 100, energy: 20, turn: 2 })).toBe('default');

    // A 4-rule tuned flowchart strategy clears all 3 bosses and earns Rank S
    const rankSStrategy = [
      { ...proj.nodes[0] },
      { ...proj.nodes[1] },
      {
        id: 'r-spend',
        label: 'Spend high energy',
        primary: { variable: 'energy' as const, op: '>=' as const, value: 55 },
        combinator: 'none' as const,
        action: 'OVERDRIVE' as const,
      },
      {
        ...proj.nodes[2],
        primary: { variable: 'hp' as const, op: '<=' as const, value: 55 },
      },
    ];
    const sReport = evaluateCapstoneAllBosses(
      compileFlowchartToJava(rankSStrategy, 'STRIKE'),
      rankSStrategy,
    );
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
  });
});
