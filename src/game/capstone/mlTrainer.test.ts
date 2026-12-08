import { describe, expect, it } from 'vitest';
import {
  createDefaultCapstoneProject,
  createSampleGalleryProjects,
  evaluateCapstoneAllBosses,
  simulateCapstonePvp,
} from './capstoneEngine';
import {
  compileGenomeToJava,
  compileLinearPolicyToJava,
  computeDecisionBoundary,
  createDefaultLinearWeights,
  createInitialPopulation,
  createSeededRng,
  evaluateOverfittingReport,
  genomeToFlowNodes,
  scoreLinearActions,
  stepEvolutionGeneration,
  stepLinearHillClimb,
} from './mlTrainer';

describe('Capstone ML Lab (Evolutionary, Linear Perceptron, Boundaries & Overfitting)', () => {
  it('runs 20 evolutionary generations monotonically with valid VM-verified Java output', () => {
    const rng = createSeededRng(42);
    let pop = createInitialPopulation(16, rng);
    const t0 = performance.now();

    let firstBest = -1;
    let prevBest = -1;
    let lastSnap = stepEvolutionGeneration(pop, 'generalize', 0.3, 1, rng).snapshot;
    firstBest = lastSnap.bestFitness;
    prevBest = firstBest;

    for (let gen = 2; gen <= 20; gen++) {
      const step = stepEvolutionGeneration(pop, 'generalize', 0.3, gen, rng);
      pop = step.nextPopulation;
      lastSnap = step.snapshot;
      expect(lastSnap.bestFitness).toBeGreaterThanOrEqual(prevBest);
      prevBest = lastSnap.bestFitness;
    }

    const elapsedMs = performance.now() - t0;
    expect(elapsedMs).toBeLessThan(800);
    expect(lastSnap.bestFitness).toBeGreaterThanOrEqual(firstBest);

    const vmEval = evaluateCapstoneAllBosses(lastSnap.bestCode, []);
    expect(vmEval.ok).toBe(true);
    expect(vmEval.syntaxError).toBeUndefined();
    expect(lastSnap.bossCleared).toBeGreaterThanOrEqual(2);

    const flowNodes = genomeToFlowNodes(lastSnap.bestGenome, 'zh-Hant');
    expect(flowNodes.length).toBeGreaterThanOrEqual(3);
    expect(compileGenomeToJava(lastSnap.bestGenome)).toContain('static String decideMove');
  });

  it('trains linear perceptron weights via hill climbing with exact JS/Java VM parity', () => {
    const rng = createSeededRng(777);
    let weights = createDefaultLinearWeights();

    // Check parity between scoreLinearActions and Java VM compilation across probe states
    const javaCode = compileLinearPolicyToJava(weights);
    expect(evaluateCapstoneAllBosses(javaCode, []).ok).toBe(true);

    const probeGrid = [
      { hp: 90, bossHp: 120, energy: 30, turn: 1 },
      { hp: 60, bossHp: 90, energy: 50, turn: 3 },
      { hp: 20, bossHp: 100, energy: 10, turn: 2 },
      { hp: 80, bossHp: 30, energy: 40, turn: 4 },
    ];
    for (const st of probeGrid) {
      const jsBest = scoreLinearActions(weights, st.hp, st.bossHp, st.energy, st.turn).best;
      const boundary = computeDecisionBoundary(javaCode, st.bossHp, st.turn);
      const cell = boundary.grid
        .flat()
        .find((c) => c.hp === st.hp && c.energy === st.energy);
      expect(cell?.move).toBe(jsBest);
    }

    // Hill climb improves/preserves fitness monotonically
    let bestFit = -1;
    for (let i = 0; i < 15; i++) {
      const res = stepLinearHillClimb(weights, 'boss', rng);
      expect(res.fitness).toBeGreaterThanOrEqual(bestFit);
      bestFit = res.fitness;
      weights = res.weights;
    }

    const trainedJava = compileLinearPolicyToJava(weights);
    const vmRes = evaluateCapstoneAllBosses(trainedJava, []);
    expect(vmRes.ok).toBe(true);
    expect(vmRes.totalScore).toBeGreaterThanOrEqual(700);
    // Also verify PvP simulation runs cleanly with 0 runtime errors
    const pvpCheck = simulateCapstonePvp(
      { ...createDefaultCapstoneProject(), code: trainedJava },
      createSampleGalleryProjects()[1].project,
    );
    expect(pvpCheck.leftError).toBeUndefined();
  });

  it('computes 10x10 decision boundary heatmaps and detects underfit vs balanced generalization', () => {
    const [vanguardSample, aegisSample] = createSampleGalleryProjects('zh-Hant');

    // On Turn 3 (turn % 3 == 0), AEGIS-NOVA should emit SHIELD whenever energy >= 15 (except <=36 bossHp finisher)
    const boundaryT3 = computeDecisionBoundary(aegisSample.project.code, 90, 3);
    expect(boundaryT3.hasError).toBe(false);
    expect(boundaryT3.grid).toHaveLength(10);
    expect(boundaryT3.grid[0]).toHaveLength(10);
    expect(boundaryT3.counts.SHIELD).toBeGreaterThanOrEqual(50);

    const starter = createDefaultCapstoneProject('zh-Hant');
    const starterAudit = evaluateOverfittingReport(starter);
    expect(starterAudit.status).toBe('underfit');
    expect(starterAudit.mutatorDetails).toHaveLength(4);
    expect(starterAudit.pvpDetails).toHaveLength(5);

    const vanguardAudit = evaluateOverfittingReport(vanguardSample.project);
    expect(vanguardAudit.trainScore).toBe(612);
    expect(vanguardAudit.mutatorDetails).toHaveLength(4);
    expect(vanguardAudit.pvpDetails).toHaveLength(5);
  });
});
