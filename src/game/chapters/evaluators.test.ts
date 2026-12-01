import { describe, expect, it } from 'vitest';
import {
  evaluateReactorEncounter,
  evaluateSwapEncounter,
} from './ch01Reactor';
import {
  evaluateSplitterEncounter,
  evaluateTitanEncounter,
} from './ch02Market';
import {
  evaluateInitialsEncounter,
  evaluateRouteEncounter,
} from './ch03Archive';
import { evaluateSentinelBattle } from './ch04Sentinel';
import { evaluateSurgeBattle } from './ch05Surge';
import { evaluateScannerBattle } from './ch06Scanner';
import { evaluateRadarBattle } from './ch07Radar';
import { evaluateVaultBattle } from './ch08Vault';
import { evaluateSquadronBattle } from './ch09Squadron';
import { runSpotlightDraft } from '../evaluateDraft';

describe('Chapter 01–09 evaluators', () => {
  it('Ch.01 swap & reactor pass valid solutions and reject stale bugs', () => {
    const swapOk = evaluateSwapEncounter(`int left = 7;\nint right = 12;\nint temp = left;\nleft = right;\nright = temp;\nSystem.out.println("Left: " + left);\nSystem.out.println("Right: " + right);`);
    expect(swapOk.passed).toBe(true);
    expect(swapOk.wavesCleared).toBe(2);

    const swapBad = evaluateSwapEncounter(`int left = 7;\nint right = 12;\nleft = right;\nright = left;\nSystem.out.println("Left: " + left);\nSystem.out.println("Right: " + right);`);
    expect(swapBad.passed).toBe(false);

    const reactorOk = evaluateReactorEncounter(`int energy = 120;\nint used = 45;\nint remaining = energy - used;\nint initialRemaining = remaining;\nenergy = 150;\nused = 65;\nremaining = energy - used;\nboolean online = true;\nSystem.out.println("Initial: " + initialRemaining);\nSystem.out.println("Updated: " + remaining);\nSystem.out.println("Online: " + online);`);
    expect(reactorOk.passed).toBe(true);
    expect(reactorOk.wavesCleared).toBe(3);

    const reactorBad = evaluateReactorEncounter(`int energy = 120;\nint used = 45;\nint remaining = energy - used;\nint initialRemaining = remaining;\nenergy = 150;\nused = 65;\nboolean online = true;\nSystem.out.println("Initial: " + initialRemaining);\nSystem.out.println("Updated: " + remaining);\nSystem.out.println("Online: " + online);`);
    expect(reactorBad.passed).toBe(false);
  });

  it('Ch.02 splitter & titan pass valid solutions and reject truncation bugs', () => {
    const splitOk = evaluateSplitterEncounter(`int tokens = 17;\nint squads = 5;\nint perSquad = tokens / squads;\nint leftovers = tokens % squads;\ndouble exactPerSquad = (double) tokens / squads;\nSystem.out.println(perSquad);\nSystem.out.println(leftovers);\nSystem.out.println(exactPerSquad);`);
    expect(splitOk.passed).toBe(true);

    const splitBad = evaluateSplitterEncounter(`int tokens = 17;\nint squads = 5;\nint perSquad = tokens / squads;\nint leftovers = tokens % squads;\ndouble exactPerSquad = tokens / squads;\nSystem.out.println(perSquad);\nSystem.out.println(leftovers);\nSystem.out.println(exactPerSquad);`);
    expect(splitBad.passed).toBe(false);

    const titanOk = evaluateTitanEncounter(`int subtotalCents = 5000;\ndouble taxRate = 0.08;\ndouble discountRate = 0.05;\nint crewSize = 3;\nint taxCents = (int) (subtotalCents * taxRate);\nint discountCents = (int) (subtotalCents * discountRate);\nint totalCents = subtotalCents;\ntotalCents += taxCents;\ntotalCents -= discountCents;\nint shareCents = totalCents / crewSize;\nint leftoverCents = totalCents % crewSize;\ndouble exactShare = (double) totalCents / crewSize;\nint orders = 2;\norders++;\nSystem.out.println("Tax cents: " + taxCents);\nSystem.out.println("Discount cents: " + discountCents);\nSystem.out.println("Total cents: " + totalCents);\nSystem.out.println("Each gets: " + shareCents);\nSystem.out.println("Left over: " + leftoverCents);\nSystem.out.println("Exact share: " + exactShare);\nSystem.out.println("Orders: " + orders);`);
    expect(titanOk.passed).toBe(true);
    expect(titanOk.wavesCleared).toBe(3);

    const titanBad = evaluateTitanEncounter(`int subtotalCents = 5000;\ndouble taxRate = 0.08;\ndouble discountRate = 0.05;\nint crewSize = 3;\nint taxCents = (int) (subtotalCents * taxRate);\nint discountCents = (int) (subtotalCents * discountRate);\nint totalCents = subtotalCents + taxCents - discountCents;\nint shareCents = totalCents / crewSize;\nint leftoverCents = totalCents % crewSize;\ndouble exactShare = totalCents / crewSize;\nint orders = 2;\norders = orders + 1;\nSystem.out.println("Tax cents: " + taxCents);`);
    expect(titanBad.passed).toBe(false);
  });

  it('Ch.03 initials & route pass valid solutions and reject off-by-one slices', () => {
    const initOk = evaluateInitialsEncounter(`static String initials(String first, String last) { return first.substring(0, 1) + "." + last.substring(0, 1) + "."; }`);
    expect(initOk.passed).toBe(true);

    const initBad = evaluateInitialsEncounter(`static String initials(String first, String last) { return first.substring(0, 2) + "." + last.substring(0, 1) + "."; }`);
    expect(initBad.passed).toBe(false);

    const routeOk = evaluateRouteEncounter(`static String routeSuffix(String route) { int dash = route.indexOf("-"); return route.substring(dash + 1); }`);
    expect(routeOk.passed).toBe(true);

    const routeBad = evaluateRouteEncounter(`static String routeSuffix(String route) { return route.substring(route.indexOf("-")); }`);
    expect(routeBad.passed).toBe(false);
  });

  it('Ch.04 sentinel access enforces priority ordering', () => {
    const ok = evaluateSentinelBattle(`static String access(int age, boolean trained, boolean mentor) {\n if (trained && age >= 16) return "CLEAR";\n if (mentor && age >= 13) return "PRACTICE";\n return "WAIT";\n}`);
    expect(ok.passed).toBe(true);
    expect(ok.wavesCleared).toBe(3);

    const wrongOrder = evaluateSentinelBattle(`static String access(int age, boolean trained, boolean mentor) {\n if (mentor && age >= 13) return "PRACTICE";\n if (trained && age >= 16) return "CLEAR";\n return "WAIT";\n}`);
    expect(wrongOrder.passed).toBe(false);
  });

  it('Ch.05 surge rounds counts overshoot and zero-round cases', () => {
    const ok = evaluateSurgeBattle(`static int rounds(int start, int gain, int target) {\n int charge = start;\n int count = 0;\n while (charge < target) { charge += gain; count++; }\n return count;\n}`);
    expect(ok.passed).toBe(true);

    const doWhileBug = evaluateSurgeBattle(`static int rounds(int start, int gain, int target) {\n int charge = start + gain;\n int count = 1;\n while (charge < target) { charge += gain; count++; }\n return count;\n}`);
    expect(doWhileBug.passed).toBe(false);
  });

  it('Ch.06 longestRun handles streaks at end and empty strings', () => {
    const ok = evaluateScannerBattle(`static int longestRun(String readings) {\n int cur = 0; int best = 0;\n for (int i = 0; i < readings.length(); i++) {\n  if (readings.substring(i, i + 1).equals("O")) { cur++; if (cur > best) best = cur; } else { cur = 0; }\n }\n return best;\n}`);
    expect(ok.passed).toBe(true);

    const missEnd = evaluateScannerBattle(`static int longestRun(String readings) {\n int cur = 0; int best = 0;\n for (int i = 0; i < readings.length(); i++) {\n  if (readings.substring(i, i + 1).equals("O")) { cur++; } else { if (cur > best) best = cur; cur = 0; }\n }\n return best;\n}`);
    expect(missEnd.passed).toBe(false);
  });

  it('Ch.07 radar sweep builds triangle without trailing newline', () => {
    const ok = evaluateRadarBattle(`static String sweep(int rows) {\n String out = "";\n for (int r = 1; r <= rows; r++) {\n  for (int c = 1; c <= r; c++) out += "#";\n  if (r < rows) out += "\\n";\n }\n return out;\n}`);
    expect(ok.passed).toBe(true);

    const trailingNewline = evaluateRadarBattle(`static String sweep(int rows) {\n String out = "";\n for (int r = 1; r <= rows; r++) {\n  for (int c = 1; c <= r; c++) out += "#";\n  out += "\\n";\n }\n return out;\n}`);
    expect(trailingNewline.passed).toBe(false);
  });

  it('Ch.08 VaultUnit enforces private fields, constructor clamping, and drain bounds', () => {
    const valid = `class VaultUnit {\n private String id;\n private int energy;\n VaultUnit(String id, int startEnergy) {\n  this.id = id;\n  if (startEnergy < 0) this.energy = 0;\n  else this.energy = startEnergy;\n }\n int getEnergy() { return energy; }\n boolean drain(int amount) {\n  if (amount < 0 || amount > energy) return false;\n  energy -= amount;\n  return true;\n }\n}`;
    const ok = evaluateVaultBattle(valid);
    expect(ok.passed).toBe(true);
    expect(ok.wavesCleared).toBe(3);

    const missingPrivate = valid.replace('private int energy;', 'public int energy;');
    expect(evaluateVaultBattle(missingPrivate).passed).toBe(false);

    const missingNegativeGuard = valid.replace('amount < 0 || amount > energy', 'amount > energy');
    expect(evaluateVaultBattle(missingNegativeGuard).passed).toBe(false);

    expect(runSpotlightDraft(8, 'vault', valid).passed).toBe(true);
  });

  it('Ch.09 Squadron stronger compares power cleanly with ties and no mutation', () => {
    const valid = `static String stronger(Squad a, Squad b) {\n if (a.getPower() > b.getPower()) return a.getName();\n if (b.getPower() > a.getPower()) return b.getName();\n return "TIE";\n}`;
    const ok = evaluateSquadronBattle(valid);
    expect(ok.passed).toBe(true);
    expect(ok.wavesCleared).toBe(3);

    const missingTie = `static String stronger(Squad a, Squad b) {\n if (a.getPower() > b.getPower()) return a.getName();\n return b.getName();\n}`;
    expect(evaluateSquadronBattle(missingTie).passed).toBe(false);

    const mutating = `static String stronger(Squad a, Squad b) {\n a.boost(1);\n if (a.getPower() > b.getPower()) return a.getName();\n if (b.getPower() > a.getPower()) return b.getName();\n return "TIE";\n}`;
    expect(evaluateSquadronBattle(mutating).passed).toBe(false);

    expect(runSpotlightDraft(9, 'squadron', valid).passed).toBe(true);
  });
});
