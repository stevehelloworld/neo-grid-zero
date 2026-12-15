import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  GitBranch,
  Globe,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Share2,
  Swords,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { Lang, t } from '../../engine/i18n/text';
import {
  BossMutatorId,
  buildShowcaseUrl,
  CAPSTONE_MOVE_INFO,
  CAPSTONE_MUTATORS,
  CAPSTONE_PROGRESS_KEY,
  CapstoneAccent,
  CapstoneCombinator,
  CapstoneLoadoutSlotId,
  CapstoneLoadoutState,
  CapstoneMove,
  CapstoneOp,
  CapstoneProject,
  CapstoneVar,
  compileFlowchartToJava,
  createDefaultCapstoneProject,
  evaluateCapstoneAllBosses,
  evaluateCapstoneChallenges,
  FlowRuleNode,
  loadCapstoneLoadouts,
  saveCapstoneLoadouts,
} from '../../game/capstone/capstoneEngine';
import { CodeTerminal } from '../CodeTerminal';
import { ChallengesAndDebugView, PvpDuelView } from './ActivitiesHub';
import { BattleLogPanel, BossStrategyCard } from './BattleInspector';
import { CapstoneArenaCanvas } from './CapstoneArenaCanvas';
import { FlowchartCanvas } from './FlowchartCanvas';
import { MlLabView } from './MlLabView';

export interface CapstoneStudioProps {
  project: CapstoneProject;
  onChangeProject: (next: CapstoneProject) => void;
  onBackToMap: () => void;
  onPreviewShowcase: (project: CapstoneProject) => void;
  initialStep?: 'plan' | 'arena' | 'challenges' | 'pvp' | 'ml';
  initialRival?: CapstoneProject | null;
  onConsumeInitialNav?: () => void;
  lang: Lang;
  onToggleLang: () => void;
}

const VAR_OPTIONS: Array<{ value: CapstoneVar; label: { en: string; zh: string } }> = [
  { value: 'hp', label: { en: 'hp (Player HP)', zh: 'hp（我方血量）' } },
  { value: 'bossHp', label: { en: 'bossHp (Boss HP)', zh: 'bossHp（Boss 血量）' } },
  { value: 'energy', label: { en: 'energy (Energy)', zh: 'energy（目前能量）' } },
  { value: 'turn', label: { en: 'turn (Round #)', zh: 'turn（目前回合數）' } },
  { value: 'turnMod3', label: { en: 'turn % 3 (Heavy check)', zh: 'turn % 3（3 倍數回合檢查）' } },
];

const OP_OPTIONS: CapstoneOp[] = ['<=', '<', '==', '>=', '>'];
const MOVE_OPTIONS: CapstoneMove[] = ['OVERDRIVE', 'SHIELD', 'CHARGE', 'STRIKE'];
const ACCENT_OPTIONS: Array<{ id: CapstoneAccent; label: string; hex: string }> = [
  { id: 'cyan', label: 'CYAN', hex: '#00F0FF' },
  { id: 'lime', label: 'LIME', hex: '#B8FF3C' },
  { id: 'amber', label: 'AMBER', hex: '#FF9500' },
  { id: 'crimson', label: 'CRIMSON', hex: '#FF2A5F' },
];

interface ActivityProgressState {
  clearedMutators: BossMutatorId[];
  solvedDebugIds: string[];
  earnedMedals: string[];
  pvpRivalsBeaten: string[];
}

function loadActivityProgress(): ActivityProgressState {
  if (typeof localStorage === 'undefined') {
    return { clearedMutators: [], solvedDebugIds: [], earnedMedals: [], pvpRivalsBeaten: [] };
  }
  try {
    const raw = localStorage.getItem(CAPSTONE_PROGRESS_KEY);
    if (!raw) {
      return { clearedMutators: [], solvedDebugIds: [], earnedMedals: [], pvpRivalsBeaten: [] };
    }
    const parsed = JSON.parse(raw) as Partial<ActivityProgressState>;
    return {
      clearedMutators: Array.isArray(parsed.clearedMutators)
        ? (parsed.clearedMutators.filter((x) => typeof x === 'string') as BossMutatorId[])
        : [],
      solvedDebugIds: Array.isArray(parsed.solvedDebugIds)
        ? (parsed.solvedDebugIds.filter((x) => typeof x === 'string') as string[])
        : [],
      earnedMedals: Array.isArray(parsed.earnedMedals)
        ? (parsed.earnedMedals.filter((x) => typeof x === 'string') as string[])
        : [],
      pvpRivalsBeaten: Array.isArray(parsed.pvpRivalsBeaten)
        ? (parsed.pvpRivalsBeaten.filter((x) => typeof x === 'string') as string[])
        : [],
    };
  } catch {
    return { clearedMutators: [], solvedDebugIds: [], earnedMedals: [], pvpRivalsBeaten: [] };
  }
}

export const CapstoneStudio: React.FC<CapstoneStudioProps> = ({
  project,
  onChangeProject,
  onBackToMap,
  onPreviewShowcase,
  initialStep,
  initialRival,
  onConsumeInitialNav,
  lang,
  onToggleLang,
}) => {
  const [step, setStep] = useState<'plan' | 'arena' | 'challenges' | 'pvp' | 'ml'>(
    () => initialStep ?? 'plan',
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    project.nodes[0]?.id ?? null,
  );
  const [tierIdx, setTierIdx] = useState(1); // Default show Tier 2 Pulse Titan
  const [mutator, setMutator] = useState<BossMutatorId>('none');
  const [turnIdx, setTurnIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [pulseKey, setPulseKey] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [progress, setProgress] = useState<ActivityProgressState>(loadActivityProgress);
  const [loadouts, setLoadouts] = useState<CapstoneLoadoutState>(() => loadCapstoneLoadouts(project));
  const [pvpRivalArg, setPvpRivalArg] = useState<CapstoneProject | null>(initialRival ?? null);

  const turnDurationMs = speed === 0.5 ? 2100 : speed === 2 ? 680 : 1250;

  useEffect(() => {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(CAPSTONE_PROGRESS_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage errors
    }
  }, [progress]);

  useEffect(() => {
    if (!shareOpen && !briefOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShareOpen(false);
        setBriefOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shareOpen, briefOpen]);

  const deferredCode = useDeferredValue(project.code);
  // Official ranking report always evaluates standard rules (mutator = 'none')
  const report = useMemo(
    () => evaluateCapstoneAllBosses(deferredCode, project.nodes, 'none'),
    [deferredCode, project.nodes],
  );
  const activeReport = useMemo(
    () => (mutator === 'none' ? report : evaluateCapstoneAllBosses(deferredCode, project.nodes, mutator)),
    [report, deferredCode, project.nodes, mutator],
  );

  useEffect(() => {
    if (initialStep) {
      setStep(initialStep);
    }
    if (initialRival) {
      setPvpRivalArg(initialRival);
    }
    if (initialStep || initialRival) {
      onConsumeInitialNav?.();
    }
  }, [initialStep, initialRival, onConsumeInitialNav]);

  useEffect(() => {
    saveCapstoneLoadouts(loadouts);
  }, [loadouts]);

  useEffect(() => {
    if (
      mutator !== 'none' &&
      (activeReport.results[1]?.won || activeReport.results[2]?.won) &&
      !progress.clearedMutators.includes(mutator)
    ) {
      setProgress((prev) => ({
        ...prev,
        clearedMutators: [...prev.clearedMutators, mutator],
      }));
    }
  }, [mutator, activeReport, progress.clearedMutators]);

  // Persist permanently unlocked medals so switching loadout slots never loses badges
  useEffect(() => {
    const evaluated = evaluateCapstoneChallenges(
      project,
      report,
      progress.clearedMutators,
      progress.earnedMedals,
      progress.pvpRivalsBeaten.length,
    );
    const newlyEarned = evaluated
      .filter((c) => c.passed && !progress.earnedMedals.includes(c.id))
      .map((c) => c.id);
    if (newlyEarned.length > 0) {
      setProgress((prev) => ({
        ...prev,
        earnedMedals: Array.from(new Set([...prev.earnedMedals, ...newlyEarned])),
      }));
    }
  }, [project, report, progress.clearedMutators, progress.earnedMedals, progress.pvpRivalsBeaten]);

  const activeBossRes = activeReport.results[tierIdx] ?? activeReport.results[0];
  const currentLog = activeBossRes.logs[turnIdx] ?? activeBossRes.logs[activeBossRes.logs.length - 1] ?? null;

  useEffect(() => {
    setTurnIdx(0);
    setPlaying(false);
  }, [tierIdx, mutator, activeBossRes.logs.length]);

  useEffect(() => {
    if (!playing) return;
    if (turnIdx >= activeBossRes.logs.length - 1) {
      setPlaying(false);
      return;
    }
    const tid = window.setTimeout(() => {
      setTurnIdx((i) => Math.min(activeBossRes.logs.length - 1, i + 1));
      setPulseKey((k) => k + 1);
    }, turnDurationMs);
    return () => window.clearTimeout(tid);
  }, [playing, turnIdx, activeBossRes.logs.length, turnDurationMs]);

  const showcaseUrl = useMemo(
    () => buildShowcaseUrl({ ...project, medals: progress.earnedMedals }),
    [project, progress.earnedMedals],
  );

  useEffect(() => {
    if (!shareOpen) return;
    let active = true;
    QRCode.toDataURL(showcaseUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#071120', light: '#f4f8ff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [shareOpen, showcaseUrl]);

  const updateProject = (patch: Partial<CapstoneProject>) => {
    const nextProj: CapstoneProject = {
      ...project,
      ...patch,
      updatedAt: Date.now(),
    };
    onChangeProject(nextProj);
    setLoadouts((prev) => ({
      ...prev,
      slots: {
        ...prev.slots,
        [prev.activeSlot]: {
          code: nextProj.code,
          nodes: nextProj.nodes,
          defaultAction: nextProj.defaultAction,
          savedAt: nextProj.updatedAt,
        },
      },
    }));
  };

  const handleSwitchSlot = (nextSlot: CapstoneLoadoutSlotId) => {
    if (nextSlot === loadouts.activeSlot) return;
    sound.click();
    const target = loadouts.slots[nextSlot];
    setLoadouts((prev) => ({
      activeSlot: nextSlot,
      slots: {
        ...prev.slots,
        [prev.activeSlot]: {
          code: project.code,
          nodes: project.nodes,
          defaultAction: project.defaultAction,
          savedAt: Date.now(),
        },
      },
    }));
    onChangeProject({
      ...project,
      code: target.code,
      nodes: target.nodes,
      defaultAction: target.defaultAction,
      updatedAt: Date.now(),
    });
    setTurnIdx(0);
    setPulseKey((k) => k + 1);
  };

  const handleCopyMainToActiveSlot = () => {
    if (loadouts.activeSlot === 'main') return;
    sound.deploy();
    const mainSlot = loadouts.slots.main;
    setLoadouts((prev) => ({
      ...prev,
      slots: {
        ...prev.slots,
        [prev.activeSlot]: { ...mainSlot, savedAt: Date.now() },
      },
    }));
    onChangeProject({
      ...project,
      code: mainSlot.code,
      nodes: mainSlot.nodes,
      defaultAction: mainSlot.defaultAction,
      updatedAt: Date.now(),
    });
    setTurnIdx(0);
    setPulseKey((k) => k + 1);
  };

  const handleApplyMlCode = (
    slotId: CapstoneLoadoutSlotId,
    code: string,
    nodes?: FlowRuleNode[],
  ) => {
    sound.missionClear();
    const nextNodes = nodes ?? project.nodes;
    const now = Date.now();
    setLoadouts((prev) => ({
      activeSlot: slotId,
      slots: {
        ...prev.slots,
        [prev.activeSlot]: {
          code: project.code,
          nodes: project.nodes,
          defaultAction: project.defaultAction,
          savedAt: now,
        },
        [slotId]: {
          code,
          nodes: nextNodes,
          defaultAction: project.defaultAction,
          savedAt: now,
        },
      },
    }));
    onChangeProject({
      ...project,
      code,
      nodes: nextNodes,
      updatedAt: now,
    });
    setTurnIdx(0);
    setPulseKey((k) => k + 1);
  };

  const renderLoadoutBar = () => {
    const slotDefs: Array<{ id: CapstoneLoadoutSlotId; label: { en: string; zh: string } }> = [
      { id: 'main', label: { en: 'Slot A · Standard', zh: 'A 標準主力' } },
      { id: 'trial', label: { en: 'Slot B · Mutators', zh: 'B 突變特戰' } },
      { id: 'pvp', label: { en: 'Slot C · 1v1 PvP', zh: 'C 1v1 擂台' } },
    ];
    return (
      <div className="capstone-loadout-bar" role="group" aria-label="Strategy loadouts">
        <span className="capstone-loadout-label mono">
          {lang === 'zh-Hant' ? '戰術槽位' : 'LOADOUT'}
        </span>
        <div className="capstone-loadout-pills">
          {slotDefs.map((sl) => (
            <button
              key={sl.id}
              type="button"
              className={`capstone-slot-btn mono ${loadouts.activeSlot === sl.id ? 'active' : ''}`}
              onClick={() => handleSwitchSlot(sl.id)}
            >
              {t(sl.label, lang)}
            </button>
          ))}
        </div>
        {loadouts.activeSlot !== 'main' && (
          <button
            type="button"
            className="capstone-pb-btn mono"
            onClick={handleCopyMainToActiveSlot}
            title={lang === 'zh-Hant' ? '把 A 槽的主力程式複製過來改寫' : 'Copy Slot A into this slot'}
          >
            {lang === 'zh-Hant' ? '↺ 複製 A 槽為範本' : '↺ Copy Slot A'}
          </button>
        )}
      </div>
    );
  };

  const updateNode = (id: string, patch: Partial<FlowRuleNode>) => {
    const nextNodes = project.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n));
    updateProject({ nodes: nextNodes });
  };

  const handleAddNode = () => {
    if (project.nodes.length >= 6) return;
    sound.click();
    const newId = `r${Date.now().toString(36).slice(-4)}`;
    const newNode: FlowRuleNode = {
      id: newId,
      label: lang === 'zh-Hant' ? '自訂戰術判斷' : 'Custom tactical rule',
      primary: { variable: 'hp', op: '<=', value: 50 },
      combinator: 'none',
      action: 'STRIKE',
    };
    updateProject({ nodes: [...project.nodes, newNode] });
    setSelectedNodeId(newId);
  };

  const handleMoveNode = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= project.nodes.length) return;
    sound.click();
    const copy = [...project.nodes];
    const [picked] = copy.splice(idx, 1);
    copy.splice(target, 0, picked);
    updateProject({ nodes: copy });
  };

  const handleDeleteNode = (id: string) => {
    sound.click();
    const nextNodes = project.nodes.filter((n) => n.id !== id);
    updateProject({ nodes: nextNodes });
    if (selectedNodeId === id) {
      setSelectedNodeId(nextNodes[0]?.id ?? null);
    }
  };

  const handleCompileToArena = () => {
    sound.deploy();
    const generated = compileFlowchartToJava(project.nodes, project.defaultAction);
    updateProject({ code: generated });
    setStep('arena');
    setTurnIdx(0);
    setPulseKey((k) => k + 1);
    setPlaying(true);
  };

  const handleRegenerateJava = () => {
    sound.click();
    const generated = compileFlowchartToJava(project.nodes, project.defaultAction);
    updateProject({ code: generated });
    setTurnIdx(0);
    setPulseKey((k) => k + 1);
  };

  const handleCopyShowcase = async () => {
    try {
      await navigator.clipboard.writeText(showcaseUrl);
      sound.click();
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  const squadProjects = useMemo(() => {
    const defs: Array<{ slotId: CapstoneLoadoutSlotId; label: string }> = [
      { slotId: 'main', label: lang === 'zh-Hant' ? 'A 標準主力' : 'Slot A' },
      { slotId: 'trial', label: lang === 'zh-Hant' ? 'B 突變特戰' : 'Slot B' },
      { slotId: 'pvp', label: lang === 'zh-Hant' ? 'C 1v1 擂台' : 'Slot C' },
    ];
    return defs.map((d) => {
      const isLive = loadouts.activeSlot === d.slotId;
      const slot = loadouts.slots[d.slotId];
      return {
        slotId: d.slotId,
        label: d.label,
        project: {
          ...project,
          code: isLive ? project.code : slot.code,
          nodes: isLive ? project.nodes : slot.nodes,
          defaultAction: isLive ? project.defaultAction : slot.defaultAction,
        },
      };
    });
  }, [loadouts, project, lang]);

  return (
    <div className="capstone-shell">
      {/* Studio Header */}
      <header className="topbar capstone-topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="hud-btn hud-back-btn"
            onClick={() => {
              sound.click();
              onBackToMap();
            }}
          >
            <ArrowLeft size={14} />
            <span className="hud-label-desktop">{lang === 'zh-Hant' ? '地圖' : 'Map'}</span>
          </button>
          <div className="topbar-mission-title">
            <span className="topbar-ch-num mono">LAB</span>
            <span className="topbar-ch-name">
              {lang === 'zh-Hant' ? '期末流程圖與機甲戰術工坊' : 'Capstone Mecha Studio'}
            </span>
          </div>
        </div>

        <nav className="topbar-steps" aria-label="Capstone steps">
          <button
            type="button"
            className={`hud-step ${step === 'plan' ? 'current' : 'done'}`}
            onClick={() => {
              sound.click();
              setStep('plan');
            }}
          >
            <GitBranch size={13} />
            <span>{lang === 'zh-Hant' ? '1 畫流程圖' : '1 Flowchart'}</span>
          </button>
          <button
            type="button"
            className={`hud-step ${step === 'arena' ? 'current' : ''}`}
            onClick={() => {
              sound.click();
              setStep('arena');
            }}
          >
            <Swords size={13} />
            <span>{lang === 'zh-Hant' ? '2 實戰 & 突變' : '2 Arena & Mutators'}</span>
          </button>
          <button
            type="button"
            className={`hud-step ${step === 'challenges' ? 'current' : ''}`}
            onClick={() => {
              sound.click();
              setStep('challenges');
            }}
          >
            <Trophy size={13} />
            <span>{lang === 'zh-Hant' ? '3 挑戰 & 抓蟲' : '3 Trials & Debug'}</span>
          </button>
          <button
            type="button"
            className={`hud-step ${step === 'pvp' ? 'current' : ''}`}
            onClick={() => {
              sound.click();
              setStep('pvp');
            }}
          >
            <Zap size={13} />
            <span>{lang === 'zh-Hant' ? '4 1v1 擂台' : '4 1v1 PvP'}</span>
          </button>
          <button
            type="button"
            className={`hud-step ${step === 'ml' ? 'current' : ''}`}
            onClick={() => {
              sound.click();
              setStep('ml');
            }}
          >
            <Brain size={13} />
            <span>{lang === 'zh-Hant' ? '5 AI 訓練室' : '5 ML Lab'}</span>
          </button>
        </nav>

        <div className="topbar-right">
          <div className="capstone-score-pill mono" title="Total Capstone Score">
            <span>RANK {report.rank}</span>
            <strong>{report.totalScore}</strong>
            <span>({report.bossesCleared}/3)</span>
          </div>

          <button
            type="button"
            className="hud-btn hud-guide-btn"
            onClick={() => {
              sound.click();
              setBriefOpen(true);
            }}
          >
            <BookOpen size={14} />
            <span>{lang === 'zh-Hant' ? '任務單' : 'Brief'}</span>
          </button>

          <button
            type="button"
            className="hud-btn quiet-util"
            onClick={() => {
              sound.click();
              onToggleLang();
            }}
          >
            <Globe size={14} />
            <span>{lang === 'en' ? 'EN / 繁' : '繁 / EN'}</span>
          </button>

          <button
            type="button"
            className="hud-btn hud-capstone-share"
            onClick={() => {
              sound.click();
              setShareOpen(true);
            }}
          >
            <Share2 size={14} />
            <span>{lang === 'zh-Hant' ? '線上展示連結' : 'Share'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      {step === 'plan' ? (
        <main className="capstone-workspace">
          <section className="capstone-left-pane">
            <div className="capstone-card">
              <div className="capstone-card-head">
                <span className="mono">{lang === 'zh-Hant' ? '機甲展示名片' : 'MECHA IDENTITY'}</span>
                <div className="capstone-accent-row" role="radiogroup" aria-label="Accent color">
                  {ACCENT_OPTIONS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className={`capstone-swatch ${project.accent === a.id ? 'active' : ''}`}
                      style={{ backgroundColor: a.hex }}
                      aria-label={a.label}
                      onClick={() => {
                        sound.click();
                        updateProject({ accent: a.id });
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="capstone-identity-grid">
                <label className="capstone-input-group">
                  <span>{lang === 'zh-Hant' ? '機甲代號' : 'Mecha Name'}</span>
                  <input
                    type="text"
                    maxLength={24}
                    value={project.mechName}
                    onChange={(e) => updateProject({ mechName: e.target.value })}
                  />
                </label>
                <label className="capstone-input-group">
                  <span>{lang === 'zh-Hant' ? '創作者姓名 / 座號' : 'Author'}</span>
                  <input
                    type="text"
                    maxLength={20}
                    value={project.author}
                    onChange={(e) => updateProject({ author: e.target.value })}
                  />
                </label>
              </div>
              <label className="capstone-input-group" style={{ marginTop: 8 }}>
                <span>{lang === 'zh-Hant' ? '戰術設計簡介（會顯示在線上展示頁）' : 'Strategy Pitch'}</span>
                <input
                  type="text"
                  maxLength={80}
                  value={project.pitch}
                  onChange={(e) => updateProject({ pitch: e.target.value })}
                />
              </label>
            </div>

            <div className="capstone-card">
              <div className="capstone-card-head">
                <span className="mono">{lang === 'zh-Hant' ? '即時決策流程圖（由上往下依序判斷）' : 'LIVE FLOWCHART (TOP-DOWN)'}</span>
                <span className="mono capstone-hint-tag">Ch.04 · Ch.05</span>
              </div>
              <FlowchartCanvas
                nodes={project.nodes}
                defaultAction={project.defaultAction}
                lang={lang}
                selectedNodeId={selectedNodeId}
                onSelectNode={(id) => {
                  sound.click();
                  setSelectedNodeId(id);
                }}
              />
            </div>
          </section>

          <section className="capstone-right-pane">
            <div className="capstone-card">
              <div className="capstone-card-head">
                <span className="mono">
                  {lang === 'zh-Hant' ? '流程圖規則積木（最多 6 個條件）' : 'DECISION NODES (MAX 6)'}
                </span>
                <div className="capstone-mini-actions">
                  <button
                    type="button"
                    className="tac-btn ghost"
                    onClick={() => {
                      sound.click();
                      const fresh = createDefaultCapstoneProject(lang);
                      onChangeProject(fresh);
                      setSelectedNodeId(fresh.nodes[0]?.id ?? null);
                    }}
                  >
                    <RotateCcw size={13} />
                    <span>{lang === 'zh-Hant' ? '重設範例' : 'Reset'}</span>
                  </button>
                  <button
                    type="button"
                    className="tac-btn primary"
                    disabled={project.nodes.length >= 6}
                    onClick={handleAddNode}
                  >
                    <Plus size={14} />
                    <span>{lang === 'zh-Hant' ? '新增菱形節點' : 'Add Node'}</span>
                  </button>
                </div>
              </div>

              <div className="capstone-rules-list">
                {project.nodes.map((node, idx) => (
                  <div
                    key={node.id}
                    className={`capstone-rule-card ${selectedNodeId === node.id ? 'selected' : ''}`}
                    onClick={() => setSelectedNodeId(node.id)}
                  >
                    <div className="capstone-rule-head">
                      <span className="mono capstone-rule-badge">
                        {idx === 0 ? 'IF' : 'ELSE IF'} #{idx + 1}
                      </span>
                      <input
                        type="text"
                        className="capstone-rule-label"
                        placeholder={lang === 'zh-Hant' ? '這條規則的戰術意義…' : 'Rule note…'}
                        maxLength={40}
                        value={node.label}
                        onChange={(e) => updateNode(node.id, { label: e.target.value })}
                      />
                      <div className="capstone-rule-btns">
                        <button
                          type="button"
                          aria-label="Move rule up"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveNode(idx, -1);
                          }}
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Move rule down"
                          disabled={idx === project.nodes.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveNode(idx, 1);
                          }}
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete rule"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteNode(node.id);
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="capstone-cond-row">
                      <select
                        aria-label="Primary variable"
                        value={node.primary.variable}
                        onChange={(e) =>
                          updateNode(node.id, {
                            primary: { ...node.primary, variable: e.target.value as CapstoneVar },
                          })
                        }
                      >
                        {VAR_OPTIONS.map((v) => (
                          <option key={v.value} value={v.value}>
                            {t(v.label, lang)}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Primary operator"
                        value={node.primary.op}
                        onChange={(e) =>
                          updateNode(node.id, {
                            primary: { ...node.primary, op: e.target.value as CapstoneOp },
                          })
                        }
                      >
                        {OP_OPTIONS.map((op) => (
                          <option key={op} value={op}>
                            {op}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        aria-label="Primary value"
                        value={node.primary.value}
                        onChange={(e) =>
                          updateNode(node.id, {
                            primary: { ...node.primary, value: Number(e.target.value) || 0 },
                          })
                        }
                      />
                    </div>

                    <div className="capstone-cond-row">
                      <select
                        aria-label="Logical combinator"
                        value={node.combinator}
                        onChange={(e) => {
                          const nextCb = e.target.value as CapstoneCombinator;
                          updateNode(node.id, {
                            combinator: nextCb,
                            secondary:
                              nextCb !== 'none'
                                ? node.secondary ?? { variable: 'energy', op: '>=', value: 15 }
                                : undefined,
                          });
                        }}
                      >
                        <option value="none">{lang === 'zh-Hant' ? '（無第二條件）' : '(No 2nd cond)'}</option>
                        <option value="&&">{lang === 'zh-Hant' ? '且 &&（兩者皆成立）' : 'AND &&'}</option>
                        <option value="||">{lang === 'zh-Hant' ? '或 ||（任一成立）' : 'OR ||'}</option>
                      </select>

                      {node.combinator !== 'none' && node.secondary && (
                        <>
                          <select
                            aria-label="Secondary variable"
                            value={node.secondary.variable}
                            onChange={(e) =>
                              updateNode(node.id, {
                                secondary: {
                                  ...node.secondary!,
                                  variable: e.target.value as CapstoneVar,
                                },
                              })
                            }
                          >
                            {VAR_OPTIONS.map((v) => (
                              <option key={v.value} value={v.value}>
                                {t(v.label, lang)}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Secondary operator"
                            value={node.secondary.op}
                            onChange={(e) =>
                              updateNode(node.id, {
                                secondary: { ...node.secondary!, op: e.target.value as CapstoneOp },
                              })
                            }
                          >
                            {OP_OPTIONS.map((op) => (
                              <option key={op} value={op}>
                                {op}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            aria-label="Secondary value"
                            value={node.secondary.value}
                            onChange={(e) =>
                              updateNode(node.id, {
                                secondary: {
                                  ...node.secondary!,
                                  value: Number(e.target.value) || 0,
                                },
                              })
                            }
                          />
                        </>
                      )}
                    </div>

                    <div className="capstone-action-row">
                      <span className="mono">{lang === 'zh-Hant' ? '是 YES → 執行動作' : 'YES → Action'}</span>
                      <select
                        aria-label="Rule action"
                        value={node.action}
                        onChange={(e) =>
                          updateNode(node.id, { action: e.target.value as CapstoneMove })
                        }
                      >
                        {MOVE_OPTIONS.map((mv) => (
                          <option key={mv} value={mv}>
                            {t(CAPSTONE_MOVE_INFO[mv].label, lang)} ({t(CAPSTONE_MOVE_INFO[mv].desc, lang)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              <div className="capstone-else-bar">
                <span className="mono">{lang === 'zh-Hant' ? '否則 ELSE（預設動作）' : 'ELSE Default Action'}</span>
                <select
                  aria-label="Default action"
                  value={project.defaultAction}
                  onChange={(e) =>
                    updateProject({ defaultAction: e.target.value as CapstoneMove })
                  }
                >
                  {MOVE_OPTIONS.map((mv) => (
                    <option key={mv} value={mv}>
                      {t(CAPSTONE_MOVE_INFO[mv].label, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                className="tac-btn lime deck-primary-cta"
                style={{ marginTop: 12 }}
                onClick={handleCompileToArena}
              >
                <Zap size={15} />
                <span>
                  {lang === 'zh-Hant'
                    ? '依流程圖產生 Java 並前往實戰 →'
                    : 'Generate Java & Enter Arena →'}
                </span>
              </button>
            </div>
          </section>
        </main>
      ) : step === 'arena' ? (
        <main className="capstone-workspace arena">
          <section className="capstone-left-pane">
            {/* Boss Mutator Trials */}
            <div className="capstone-mutator-bar" role="radiogroup" aria-label="Boss Mutator">
              {CAPSTONE_MUTATORS.map((m) => {
                const cleared = m.id !== 'none' && progress.clearedMutators.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={mutator === m.id}
                    className={`capstone-mutator-pill ${mutator === m.id ? 'active' : ''} ${cleared ? 'cleared' : ''}`}
                    onClick={() => {
                      sound.click();
                      setMutator(m.id);
                      setTurnIdx(0);
                      setPulseKey((k) => k + 1);
                    }}
                    title={t(m.desc, lang)}
                  >
                    <span className="mono">
                      {t(m.badge, lang)}
                      {cleared ? ' ✓' : ''}
                    </span>
                  </button>
                );
              })}
              <span className="capstone-hint-tag mono">
                {progress.clearedMutators.length}/4
              </span>
            </div>

            <div className="capstone-tier-tabs" role="tablist">
              {activeReport.results.map((res, idx) => (
                <button
                  key={res.boss.id}
                  type="button"
                  role="tab"
                  aria-selected={tierIdx === idx}
                  className={`capstone-tier-btn ${tierIdx === idx ? 'active' : ''} ${res.won ? 'won' : 'lost'}`}
                  onClick={() => {
                    sound.click();
                    setTierIdx(idx);
                  }}
                >
                  <span>0{res.boss.tier} · {t(res.boss.name, lang)}</span>
                  <strong className="mono">{res.won ? `✓ ${res.score}` : `✕ ${res.score}`}</strong>
                </button>
              ))}
            </div>

            <CapstoneArenaCanvas
              mechName={project.mechName}
              accent={project.accent}
              boss={activeBossRes.boss}
              turnLog={currentLog}
              won={activeBossRes.won && turnIdx >= activeBossRes.logs.length - 1}
              pulseKey={pulseKey}
              turnDurationMs={turnDurationMs}
              playing={playing}
              mutator={mutator}
              lang={lang}
            />

            <div className="capstone-playback-bar">
              <button
                type="button"
                className="capstone-pb-btn"
                disabled={turnIdx <= 0}
                onClick={() => {
                  setPlaying(false);
                  setTurnIdx((i) => Math.max(0, i - 1));
                  setPulseKey((k) => k + 1);
                }}
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="capstone-pb-btn primary"
                onClick={() => {
                  if (playing) {
                    setPlaying(false);
                  } else {
                    if (turnIdx >= activeBossRes.logs.length - 1) setTurnIdx(0);
                    setPlaying(true);
                    setPulseKey((k) => k + 1);
                  }
                }}
              >
                {playing ? <Pause size={14} /> : <Play size={14} />}
                <span>{playing ? (lang === 'zh-Hant' ? '暫停' : 'Pause') : lang === 'zh-Hant' ? '播放回合動畫' : 'Play'}</span>
              </button>
              <button
                type="button"
                className="capstone-pb-btn"
                disabled={turnIdx >= activeBossRes.logs.length - 1}
                onClick={() => {
                  setPlaying(false);
                  setTurnIdx((i) => Math.min(activeBossRes.logs.length - 1, i + 1));
                  setPulseKey((k) => k + 1);
                }}
              >
                <ChevronRight size={15} />
              </button>
              <button
                type="button"
                className="capstone-pb-btn capstone-speed-btn mono"
                onClick={() => {
                  sound.click();
                  setSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1));
                }}
                title={lang === 'zh-Hant' ? '切換播放倍速' : 'Cycle playback speed'}
              >
                {speed}x
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0, activeBossRes.logs.length - 1)}
                value={turnIdx}
                onChange={(e) => {
                  setPlaying(false);
                  setTurnIdx(Number(e.target.value));
                  setPulseKey((k) => k + 1);
                }}
                aria-label="Combat turn scrubber"
              />
              <span className="mono capstone-turn-readout">
                T{currentLog?.turn ?? 0}/{activeBossRes.logs.length}
              </span>
            </div>

            <BattleLogPanel
              result={activeBossRes}
              nodes={project.nodes}
              turnIdx={turnIdx}
              onSelectTurn={(idx) => {
                sound.click();
                setPlaying(false);
                setTurnIdx(idx);
                setPulseKey((k) => k + 1);
              }}
              lang={lang}
            />

            <div className="capstone-card">
              <div className="capstone-card-head">
                <span className="mono">
                  {lang === 'zh-Hant' ? '決策分支即時亮燈（同步播放回合）' : 'LIVE FLOWCHART TRACE'}
                </span>
              </div>
              <FlowchartCanvas
                nodes={project.nodes}
                defaultAction={project.defaultAction}
                lang={lang}
                activeNodeId={currentLog && currentLog.move !== 'FAULT' ? currentLog.matchedNodeId : null}
                compact
              />
            </div>
          </section>

          <section className="capstone-right-pane">
            {renderLoadoutBar()}

            <BossStrategyCard
              boss={activeBossRes.boss}
              activeResult={activeBossRes}
              currentTurn={currentLog?.turn ?? 1}
              onSelectTurn={(idx) => {
                sound.click();
                setPlaying(false);
                setTurnIdx(idx);
                setPulseKey((k) => k + 1);
              }}
              mutator={mutator}
              lang={lang}
              showMoves
            />

            <CodeTerminal
              value={project.code}
              starterCode={compileFlowchartToJava(project.nodes, project.defaultAction)}
              lang={lang}
              onChange={(next) => updateProject({ code: next })}
            />

            {activeReport.syntaxError && (
              <div className="deck-feedback danger">
                <span>Line {activeReport.syntaxError.line}: {activeReport.syntaxError.message}</span>
              </div>
            )}

            <div className="capstone-arena-ctas">
              <button
                type="button"
                className="tac-btn primary deck-primary-cta"
                onClick={() => {
                  sound.deploy();
                  setTurnIdx(0);
                  setPulseKey((k) => k + 1);
                  setPlaying(true);
                }}
              >
                <Zap size={15} />
                <span>{lang === 'zh-Hant' ? '重播 3 關 BOSS 實戰動畫' : 'REPLAY BOSS SIMULATION'}</span>
              </button>
              <div className="capstone-secondary-row">
                <button type="button" className="tac-btn ghost" onClick={handleRegenerateJava}>
                  <RotateCcw size={13} />
                  <span>{lang === 'zh-Hant' ? '從流程圖重產 Java' : 'Sync from Flowchart'}</span>
                </button>
                <button
                  type="button"
                  className="tac-btn lime"
                  onClick={() => {
                    sound.click();
                    setShareOpen(true);
                  }}
                >
                  <Share2 size={13} />
                  <span>{lang === 'zh-Hant' ? '產生展示網址 + QR' : 'Share Showcase URL'}</span>
                </button>
              </div>
            </div>
          </section>
        </main>
      ) : step === 'challenges' ? (
        <ChallengesAndDebugView
          project={project}
          normalReport={report}
          clearedMutators={progress.clearedMutators}
          earnedMedalIds={progress.earnedMedals}
          pvpWinsCount={progress.pvpRivalsBeaten.length}
          solvedDebugIds={progress.solvedDebugIds}
          onSolveDebug={(id) =>
            setProgress((prev) =>
              prev.solvedDebugIds.includes(id)
                ? prev
                : { ...prev, solvedDebugIds: [...prev.solvedDebugIds, id] },
            )
          }
          onJumpToArenaTier={(targetTier, targetMutator) => {
            setTierIdx(targetTier);
            if (targetMutator) setMutator(targetMutator);
            setStep('arena');
          }}
          onJumpToPvp={() => setStep('pvp')}
          lang={lang}
        />
      ) : step === 'pvp' ? (
        <PvpDuelView
          project={project}
          onChangeCode={(next) => updateProject({ code: next })}
          starterCode={compileFlowchartToJava(project.nodes, project.defaultAction)}
          loadoutBar={renderLoadoutBar()}
          squadProjects={squadProjects}
          initialRival={pvpRivalArg}
          onBeatRivals={(names) =>
            setProgress((prev) => {
              const merged = Array.from(new Set([...prev.pvpRivalsBeaten, ...names]));
              if (merged.length === prev.pvpRivalsBeaten.length) return prev;
              return { ...prev, pvpRivalsBeaten: merged };
            })
          }
          onBackToCode={() => setStep('arena')}
          lang={lang}
        />
      ) : (
        <MlLabView
          project={project}
          loadoutBar={renderLoadoutBar()}
          slotProjects={squadProjects.map((s) => ({
            id: s.slotId,
            label: s.label,
            project: s.project,
          }))}
          onApplyToSlot={handleApplyMlCode}
          lang={lang}
        />
      )}

      {/* Share Showcase Modal */}
      {shareOpen && (
        <div className="modal-backdrop" onClick={() => setShareOpen(false)}>
          <section
            className="join-modal capstone-share-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Share Capstone Showcase"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="join-modal-head">
              <div>
                <span className="join-eyebrow">ONLINE SHOWCASE // ?showcase=</span>
                <h2>{project.mechName} · {project.author}</h2>
              </div>
              <button type="button" className="join-close-btn" onClick={() => setShareOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div className="capstone-share-summary">
              <div className="capstone-rank-box mono">
                <span>RANK</span>
                <strong>{report.rank}</strong>
              </div>
              <div>
                <div className="mono" style={{ fontSize: 14, color: '#f0f6ff', fontWeight: 700 }}>
                  {report.totalScore} / 1000 PTS · {report.bossesCleared}/3 BOSSES
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#94b3cc' }}>
                  {lang === 'zh-Hant'
                    ? '此網址已內含你的流程圖、Java 程式碼與實戰成績，免登入任何人打開都能看！'
                    : 'Your flowchart, Java code, and combat simulation are encoded in this shareable link!'}
                </p>
              </div>
            </div>

            {qrDataUrl && (
              <div className="capstone-qr-box">
                <img src={qrDataUrl} alt="Showcase QR Code" width={170} height={170} />
              </div>
            )}

            <div className="capstone-url-row">
              <input
                type="text"
                readOnly
                value={showcaseUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Shareable showcase URL"
              />
              <button type="button" className="tac-btn primary" onClick={handleCopyShowcase}>
                {copiedUrl ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedUrl ? (lang === 'zh-Hant' ? '已複製' : 'Copied') : lang === 'zh-Hant' ? '複製' : 'Copy'}</span>
              </button>
            </div>

            <div className="join-actions">
              <button
                type="button"
                className="join-btn primary"
                onClick={() => {
                  sound.click();
                  setShareOpen(false);
                  onPreviewShowcase({ ...project, medals: progress.earnedMedals });
                }}
              >
                <Eye size={14} />
                <span>{lang === 'zh-Hant' ? '立即預覽線上展示頁 →' : 'Open Showcase Page →'}</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* 1-Page Printable Mission Brief / Student Worksheet */}
      {briefOpen && (
        <div className="modal-backdrop capstone-brief-backdrop" onClick={() => setBriefOpen(false)}>
          <section
            className="join-modal capstone-brief-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Capstone Mission Brief"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="join-modal-head">
              <div>
                <span className="join-eyebrow">AP CSA CH.01–07 // 3-WEEK CAPSTONE BRIEF</span>
                <h2>
                  {lang === 'zh-Hant'
                    ? '期末機甲 AI 專題：1 頁實戰任務單'
                    : 'Mecha AI Capstone: 1-Page Mission Brief'}
                </h2>
              </div>
              <button
                type="button"
                className="join-close-btn no-print"
                onClick={() => setBriefOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="capstone-brief-grid">
              <div className="capstone-brief-box">
                <h3>{lang === 'zh-Hant' ? '一、三週任務進度表' : '1. Three-Week Milestones'}</h3>
                <ul>
                  <li>
                    <strong>{lang === 'zh-Hant' ? '第 1 週（流程圖 & Boss 試煉）' : 'Week 1 (Flowchart & Boss)'}：</strong>
                    {lang === 'zh-Hant'
                      ? '機甲命名＋畫出 4～6 個條件菱形節點，找出為何打不贏第 3 關。'
                      : 'Name your mecha, build 4–6 decision nodes, and inspect where the starter loses.'}
                  </li>
                  <li>
                    <strong>{lang === 'zh-Hant' ? '第 2 週（3 槽配裝 & 4 突變 & 8 抓蟲）' : 'Week 2 (Loadouts, 4 Mutators & 8 Debug)'}：</strong>
                    {lang === 'zh-Hant'
                      ? '用 A/B 戰術槽切換配裝，全破拿 RANK S 後挑戰高頻／汲取／反傷／再生突變、8 項永久勳章與 8 關抓蟲診所！'
                      : 'Use Slot A/B loadouts to hit RANK S, clear 4 Boss Mutators, earn 8 permanent medals, and solve 8 Debug Clinic bugs.'}
                  </li>
                  <li>
                    <strong>{lang === 'zh-Hant' ? '第 3 週（5 關道館 & AI 訓練室 & 淘汰賽）' : 'Week 3 (5-Rival Gym, ML Lab & Class Cup)'}：</strong>
                    {lang === 'zh-Hant'
                      ? '切到 C 槽在 1v1 擂台邊看對手邊寫反制，或進「5 AI 訓練室」體驗演化調參、線性權重、決策熱力圖與 Train/Test 過擬合診斷！'
                      : 'Tune Slot C in 1v1 PvP or enter 5 ML Lab to experiment with Evolutionary Search, Linear Weights, Heatmaps & Overfitting audits!'}
                  </li>
                </ul>
              </div>

              <div className="capstone-brief-box">
                <h3>{lang === 'zh-Hant' ? '二、4 招與 3 隻 BOSS 速查' : '2. Moves & Bosses Cheat-Sheet'}</h3>
                <ul>
                  <li><code>STRIKE</code>：{lang === 'zh-Hant' ? '14 傷、+15 能量' : '14 DMG, +15 EN'}</li>
                  <li><code>OVERDRIVE</code>：{lang === 'zh-Hant' ? '需 >=40 能量打 36（不足過熱僅 5 傷！）' : 'Needs >=40 EN for 36 DMG (else 5 overheat)'}</li>
                  <li><code>SHIELD</code>：{lang === 'zh-Hant' ? '需 >=15 能量減傷 75% ＋ 反彈 10' : 'Needs >=15 EN: -75% DMG + 10 counter'}</li>
                  <li><code>CHARGE</code>：{lang === 'zh-Hant' ? '回復 +26 HP 並補充 +30 能量' : 'Restores +26 HP & +30 EN'}</li>
                  <li>
                    <strong>{lang === 'zh-Hant' ? 'BOSS 弱點' : 'Boss Patterns'}：</strong>
                    {lang === 'zh-Hant'
                      ? '01 哨兵 105HP(打18/T9起暴走)；02 泰坦 135HP（每 3 回合 turn % 3 == 0 轟 50）；03 虛空主宰 162HP（每 3 回合 52、bossHp <= 65 狂暴 +6）'
                      : '01 Drone 105HP (18/T, Overclock T9+); 02 Titan 135HP (50 when turn % 3 == 0); 03 Overlord 162HP (52 heavy, +6 if bossHp <= 65)'}
                  </li>
                </ul>
              </div>

              <div className="capstone-brief-box">
                <h3>{lang === 'zh-Hant' ? '三、上台 2 分鐘口說公式' : '3. 2-Minute Demo Script'}</h3>
                <ol>
                  <li>{lang === 'zh-Hant' ? '機甲定位：我的機甲走「盾反 / 爆發 / 控能」哪種流派？' : 'Theme: What build style is your mecha?'}</li>
                  <li>{lang === 'zh-Hant' ? '最關鍵 IF：為什麼第 1 條規則要放最上面？' : 'Key IF: Why must Rule #1 execute before others?'}</li>
                  <li>{lang === 'zh-Hant' ? '除錯故事：曾在哪一回合翻車、改了什麼才過關？' : 'Debug Story: Which round broke, and how did you fix it?'}</li>
                </ol>
              </div>

              <div className="capstone-brief-box">
                <h3>{lang === 'zh-Hant' ? '四、100 分評分標準' : '4. Grading Rubric (100 pts)'}</h3>
                <ul>
                  <li><strong>25%</strong> · {lang === 'zh-Hant' ? '流程圖：4 條以上節點、順序合理且邏輯一致' : 'Flowchart: 4+ clean rules & matching order'}</li>
                  <li><strong>30%</strong> · {lang === 'zh-Hant' ? 'Java 語法：無錯誤、善用 %、&& 與能量防呆' : 'Java Logic: Syntax clean, safe % / && bounds'}</li>
                  <li><strong>25%</strong> · {lang === 'zh-Hant' ? '實戰戰績：過1關 15 / 過2關 20 / 過3關 23 / Rank S 25' : 'Arena Score: 15 (1T) / 20 (2T) / 23 (3T) / 25 (S)'}</li>
                  <li><strong>20%</strong> · {lang === 'zh-Hant' ? '線上展示：成功交出網址並清楚口頭講解' : 'Showcase: Shareable link submitted & explained'}</li>
                </ul>
              </div>
            </div>

            <div className="join-actions no-print">
              <button
                type="button"
                className="join-btn"
                onClick={() => {
                  sound.click();
                  window.print();
                }}
              >
                <Printer size={14} />
                <span>{lang === 'zh-Hant' ? '列印 / 存成 PDF 任務單' : 'Print / Save PDF'}</span>
              </button>
              <button
                type="button"
                className="join-btn primary"
                onClick={() => {
                  sound.click();
                  setBriefOpen(false);
                }}
              >
                <span>{lang === 'zh-Hant' ? '知道了，開始設計！' : 'Got It, Let’s Build!'}</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
