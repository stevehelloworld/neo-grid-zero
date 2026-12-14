import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Crown,
  Dices,
  Download,
  FileDown,
  FileUp,
  Globe,
  Link2,
  MessageSquareText,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Swords,
  Timer,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { Lang, t } from '../../engine/i18n/text';
import {
  advanceKnockoutMatch,
  buildKnockoutBracket,
  CAPSTONE_PVP_RULES,
  CapstoneEvalReport,
  CapstoneProject,
  classifyMechaStyle,
  createLeagueAiGalleryEntries,
  createSampleGalleryProjects,
  evaluateCapstoneAllBosses,
  exportGalleryCsv,
  fetchPublishedClassGallery,
  formatRuleExpression,
  KnockoutBracket,
  loadTeacherGallery,
  parseClassGalleryJson,
  parseShowcaseBatchInput,
  PvpRuleId,
  runClassRoundRobin,
  saveTeacherGallery,
  serializeClassGalleryJson,
  simulateCapstonePvp,
  TeacherGalleryEntry,
} from '../../game/capstone/capstoneEngine';
import { CodeTerminal } from '../CodeTerminal';
import { BattleLogPanel, BossStrategyCard, PvpBattleLogPanel } from '../capstone/BattleInspector';
import { CapstoneArenaCanvas } from '../capstone/CapstoneArenaCanvas';
import { CapstonePvpCanvas } from '../capstone/CapstonePvpCanvas';
import { FlowchartCanvas } from '../capstone/FlowchartCanvas';

export interface ShowcaseGalleryProps {
  lang: Lang;
  readOnly?: boolean;
}

interface RankedGalleryItem {
  entry: TeacherGalleryEntry;
  project: CapstoneProject;
  report: CapstoneEvalReport;
  rankPosition: number;
}

export const ShowcaseGallery: React.FC<ShowcaseGalleryProps> = ({ lang, readOnly = false }) => {
  const [entries, setEntries] = useState<TeacherGalleryEntry[]>(() => loadTeacherGallery());
  const [siteEntries, setSiteEntries] = useState<TeacherGalleryEntry[]>([]);
  const [siteClassName, setSiteClassName] = useState<string | null>(null);
  const [batchText, setBatchText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedGalleryUrl, setCopiedGalleryUrl] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [stageMode, setStageMode] = useState<'solo' | 'pvp' | 'tournament'>('solo');
  const [leftPvpId, setLeftPvpId] = useState<string | null>(null);
  const [rightPvpId, setRightPvpId] = useState<string | null>(null);
  const [pvpTurnIdx, setPvpTurnIdx] = useState(0);
  const [pvpPlaying, setPvpPlaying] = useState(false);
  const [pvpAutoPlayPending, setPvpAutoPlayPending] = useState(false);
  const [pvpPulseKey, setPvpPulseKey] = useState(0);
  const [showCodeCompare, setShowCodeCompare] = useState(false);
  const [pvpRule, setPvpRule] = useState<PvpRuleId>('standard');
  const [bo5Left, setBo5Left] = useState(0);
  const [bo5Right, setBo5Right] = useState(0);
  const [timerSec, setTimerSec] = useState(120);
  const [timerRunning, setTimerRunning] = useState(false);
  const [tourneyTab, setTourneyTab] = useState<'roundrobin' | 'knockout'>('roundrobin');
  const [bracketMaxSize, setBracketMaxSize] = useState<4 | 8 | 16>(8);
  const [bracketState, setBracketState] = useState<KnockoutBracket | null>(null);
  const [activeBracketMatchId, setActiveBracketMatchId] = useState<string | null>(null);
  const [tierIdx, setTierIdx] = useState(2); // Highlight Overlord or highest cleared tier
  const [turnIdx, setTurnIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2 | 4>(1);
  const [pulseKey, setPulseKey] = useState(0);

  const turnDurationMs = speed === 0.5 ? 2100 : speed === 2 ? 680 : speed === 4 ? 260 : 1250;

  useEffect(() => {
    if (!readOnly) {
      saveTeacherGallery(entries);
    }
  }, [entries, readOnly]);

  useEffect(() => {
    let active = true;
    fetchPublishedClassGallery().then((pub) => {
      if (!active) return;
      setSiteEntries(pub.entries);
      setSiteClassName(pub.className ?? null);
      if (readOnly) {
        setEntries(pub.entries.length > 0 ? pub.entries : loadTeacherGallery());
      } else if (pub.entries.length > 0) {
        setEntries((prev) => (prev.length === 0 ? pub.entries : prev));
      }
    });
    return () => {
      active = false;
    };
  }, [readOnly]);

  const rankedItems = useMemo<RankedGalleryItem[]>(() => {
    const evaluated = entries.map((entry) => ({
      entry,
      project: entry.project,
      report: evaluateCapstoneAllBosses(entry.project.code, entry.project.nodes),
    }));
    evaluated.sort((a, b) => {
      if (b.report.totalScore !== a.report.totalScore) {
        return b.report.totalScore - a.report.totalScore;
      }
      return b.report.bossesCleared - a.report.bossesCleared;
    });
    return evaluated.map((item, idx) => ({
      ...item,
      rankPosition: idx + 1,
    }));
  }, [entries]);

  const activeIdx = useMemo(() => {
    if (rankedItems.length === 0) return -1;
    const found = rankedItems.findIndex((it) => it.entry.id === selectedId);
    return found >= 0 ? found : 0;
  }, [rankedItems, selectedId]);

  const leftPvpItem = useMemo(() => {
    if (rankedItems.length === 0) return null;
    return rankedItems.find((it) => it.entry.id === leftPvpId) ?? rankedItems[0];
  }, [rankedItems, leftPvpId]);

  const rightPvpItem = useMemo(() => {
    if (rankedItems.length === 0) return null;
    return (
      rankedItems.find((it) => it.entry.id === rightPvpId) ??
      rankedItems[1] ??
      rankedItems[0]
    );
  }, [rankedItems, rightPvpId]);

  const pvpResult = useMemo(() => {
    if (!leftPvpItem || !rightPvpItem) return null;
    return simulateCapstonePvp(leftPvpItem.project, rightPvpItem.project, { rule: pvpRule });
  }, [leftPvpItem, rightPvpItem, pvpRule]);

  const currentPvpLog = pvpResult
    ? pvpResult.logs[pvpTurnIdx] ?? pvpResult.logs[pvpResult.logs.length - 1] ?? null
    : null;

  useEffect(() => {
    setPvpTurnIdx(0);
    setPvpPlaying(pvpAutoPlayPending);
    if (pvpAutoPlayPending) {
      setPvpAutoPlayPending(false);
    }
  }, [leftPvpItem?.entry.id, rightPvpItem?.entry.id, stageMode, pvpAutoPlayPending]);

  useEffect(() => {
    if (!timerRunning) return;
    if (timerSec <= 0) {
      setTimerRunning(false);
      return;
    }
    const tid = window.setTimeout(() => {
      setTimerSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(tid);
  }, [timerRunning, timerSec]);

  useEffect(() => {
    if (!pvpPlaying || !pvpResult) return;
    if (pvpTurnIdx >= pvpResult.logs.length - 1) {
      setPvpPlaying(false);
      return;
    }
    const tid = window.setTimeout(() => {
      setPvpTurnIdx((i) => Math.min(pvpResult.logs.length - 1, i + 1));
      setPvpPulseKey((k) => k + 1);
    }, turnDurationMs);
    return () => window.clearTimeout(tid);
  }, [pvpPlaying, pvpTurnIdx, pvpResult, turnDurationMs]);

  const activeItem = activeIdx >= 0 ? rankedItems[activeIdx] : null;
  const activeRes = activeItem
    ? activeItem.report.results[tierIdx] ?? activeItem.report.results[0]
    : null;
  const currentLog = activeRes
    ? activeRes.logs[turnIdx] ?? activeRes.logs[activeRes.logs.length - 1] ?? null
    : null;

  useEffect(() => {
    if (!activeItem) return;
    const bestTier = activeItem.report.results[2]?.won
      ? 2
      : activeItem.report.results[1]?.won
        ? 1
        : 0;
    setTierIdx(bestTier);
    setTurnIdx(0);
    setPlaying(false);
    setTimerSec(120);
    setTimerRunning(false);
  }, [activeItem?.entry.id]);

  const entryById = useMemo(
    () => new Map(rankedItems.map((it) => [it.entry.id, it])),
    [rankedItems],
  );

  const rosterSig = useMemo(
    () => `${rankedItems.map((it) => it.entry.id).join('|')}@${bracketMaxSize}`,
    [rankedItems, bracketMaxSize],
  );
  const prevRosterSigRef = useRef('');
  useEffect(() => {
    if (prevRosterSigRef.current === rosterSig && bracketState) return;
    prevRosterSigRef.current = rosterSig;
    if (rankedItems.length >= 2) {
      setBracketState(
        buildKnockoutBracket(
          rankedItems.map((it) => it.entry),
          bracketMaxSize,
        ),
      );
      setActiveBracketMatchId(null);
    } else {
      setBracketState(null);
      setActiveBracketMatchId(null);
    }
  }, [rosterSig, rankedItems, bracketMaxSize, bracketState]);

  const roundRobin = useMemo(() => {
    if (stageMode !== 'tournament' || rankedItems.length < 2) return null;
    return runClassRoundRobin(rankedItems.map((it) => it.entry), pvpRule);
  }, [stageMode, rankedItems, pvpRule]);

  const activeStyle = useMemo(
    () => (activeItem ? classifyMechaStyle(activeItem.project, activeItem.report) : null),
    [activeItem],
  );

  const formatMmSs = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const resolveMatchIds = (leftId: string, rightId: string): { winnerId: string; summary: string } => {
    const leftEntry = entryById.get(leftId);
    const rightEntry = entryById.get(rightId);
    if (!leftEntry || !rightEntry) {
      return { winnerId: leftId, summary: 'BYE' };
    }
    const sim = simulateCapstonePvp(leftEntry.project, rightEntry.project, { rule: pvpRule });
    let winnerId: string;
    if (sim.winner === 'left') winnerId = leftId;
    else if (sim.winner === 'right') winnerId = rightId;
    else if (sim.leftTotalDmg !== sim.rightTotalDmg) {
      winnerId = sim.leftTotalDmg > sim.rightTotalDmg ? leftId : rightId;
    } else {
      winnerId = leftEntry.rankPosition <= rightEntry.rankPosition ? leftId : rightId;
    }
    const winItem = entryById.get(winnerId);
    const summary = `${winItem?.project.mechName ?? ''} (${sim.turnsUsed}T)`;
    return { winnerId, summary };
  };

  const handleQuickSimMatch = (matchId: string, leftId: string, rightId: string) => {
    if (!bracketState) return;
    sound.deploy();
    const { winnerId, summary } = resolveMatchIds(leftId, rightId);
    setBracketState((prev) => (prev ? advanceKnockoutMatch(prev, matchId, winnerId, summary) : prev));
  };

  const handleSimulateFullBracket = () => {
    if (rankedItems.length < 2) return;
    sound.missionClear();
    let curr =
      bracketState ??
      buildKnockoutBracket(
        rankedItems.map((it) => it.entry),
        bracketMaxSize,
      );
    for (let r = 0; r < curr.rounds.length; r++) {
      for (let m = 0; m < curr.rounds[r].length; m++) {
        const match = curr.rounds[r][m];
        if (match.status === 'ready' && match.leftId && match.rightId) {
          const { winnerId, summary } = resolveMatchIds(match.leftId, match.rightId);
          curr = advanceKnockoutMatch(curr, match.id, winnerId, summary);
        }
      }
    }
    setBracketState(curr);
  };

  const handleResetBracket = () => {
    if (rankedItems.length < 2) return;
    sound.click();
    setBracketState(
      buildKnockoutBracket(
        rankedItems.map((it) => it.entry),
        bracketMaxSize,
      ),
    );
    setActiveBracketMatchId(null);
  };

  const handleProjectBracketMatch = (matchId: string, leftId: string, rightId: string) => {
    sound.deploy();
    setActiveBracketMatchId(matchId);
    setLeftPvpId(leftId);
    setRightPvpId(rightId);
    setPvpAutoPlayPending(true);
    setStageMode('pvp');
  };

  useEffect(() => {
    setTurnIdx(0);
    setPlaying(false);
  }, [tierIdx]);

  useEffect(() => {
    if (!playing || !activeRes) return;
    if (turnIdx >= activeRes.logs.length - 1) {
      setPlaying(false);
      return;
    }
    const tid = window.setTimeout(() => {
      setTurnIdx((i) => Math.min(activeRes.logs.length - 1, i + 1));
      setPulseKey((k) => k + 1);
    }, turnDurationMs);
    return () => window.clearTimeout(tid);
  }, [playing, turnIdx, activeRes, turnDurationMs]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  const handleBatchImport = () => {
    const parsed = parseShowcaseBatchInput(batchText);
    if (parsed.entries.length === 0) {
      sound.hitError();
      flashNotice(
        t(
          {
            en: 'No valid ?showcase= links detected. Paste links from students first.',
            zh: '找不到有效的 ?showcase= 展示連結，請先貼上學生交來的網址。',
          },
          lang,
        ),
      );
      return;
    }

    sound.breachSuccess();
    const existingPayloads = new Set(entries.map((e) => e.rawPayload));
    const added = parsed.entries.filter((e) => !existingPayloads.has(e.rawPayload));
    if (added.length > 0) {
      setEntries((prev) => [...prev, ...added]);
      setSelectedId(added[0].id);
    } else {
      setSelectedId(parsed.entries[0].id);
    }
    setBatchText('');
    flashNotice(
      t(
        {
          en: `Imported ${added.length} new showcase(s)${parsed.invalidCount > 0 ? ` (${parsed.invalidCount} skipped)` : ''}.`,
          zh: `已匯入 ${added.length} 件新作品${parsed.invalidCount > 0 ? `（略過 ${parsed.invalidCount} 筆無效文字）` : ''}。`,
        },
        lang,
      ),
    );
  };

  const handleLoadSamples = () => {
    sound.click();
    const samples = createSampleGalleryProjects(lang);
    const existingPayloads = new Set(entries.map((e) => e.rawPayload));
    const toAdd = samples.filter((s) => !existingPayloads.has(s.rawPayload));
    if (toAdd.length > 0) {
      setEntries((prev) => [...prev, ...toAdd]);
      setSelectedId(toAdd[toAdd.length - 1].id);
    }
    flashNotice(
      t(
        {
          en: 'Loaded 2 comparison projects (Starter RANK A vs Champion RANK S).',
          zh: '已載入 2 組示範對比作品（示範 3 規則 RANK A vs 冠軍 4 規則 RANK S）。',
        },
        lang,
      ),
    );
  };

  const handleLoadAiLeague = () => {
    sound.breachSuccess();
    const league = createLeagueAiGalleryEntries(lang);
    const existingPayloads = new Set(entries.map((e) => e.rawPayload));
    const toAdd = league.filter((s) => !existingPayloads.has(s.rawPayload));
    if (toAdd.length > 0) {
      setEntries((prev) => [...prev, ...toAdd]);
      setSelectedId(toAdd[0].id);
    }
    flashNotice(
      t(
        {
          en: `Added ${toAdd.length} AI Gym League teams for instant 8-bot tournaments!`,
          zh: `已加入 ${toAdd.length} 隻 AI 道館聯賽隊伍！搭配師生兩人直接湊滿 8 強冠軍盃！`,
        },
        lang,
      ),
    );
  };

  const handleCycleRandomRule = () => {
    sound.click();
    const others = CAPSTONE_PVP_RULES.filter((r) => r.id !== pvpRule);
    const pick = others[Math.floor(Math.random() * others.length)] ?? CAPSTONE_PVP_RULES[0];
    setPvpRule(pick.id);
    setPvpTurnIdx(0);
    setPvpAutoPlayPending(true);
  };

  const handleExportCsv = () => {
    if (rankedItems.length === 0) return;
    sound.click();
    const csv = exportGalleryCsv(
      rankedItems.map((it) => ({ project: it.project, report: it.report })),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'neo-grid-demoday-scores.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    if (rankedItems.length === 0) return;
    sound.click();
    const jsonText = serializeClassGalleryJson(
      rankedItems.map((it) => it.entry),
      siteClassName ?? 'AP CSA Capstone Showcase',
    );
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'class-gallery.json';
    a.click();
    URL.revokeObjectURL(url);
    flashNotice(
      t(
        {
          en: 'Downloaded class-gallery.json! Save to backup or commit into public/class-gallery.json to publish on the site.',
          zh: '已下載 class-gallery.json！可做跨電腦備份，或放進專案 public/class-gallery.json 永遠存在網站上。',
        },
        lang,
      ),
    );
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseClassGalleryJson(text);
      if (parsed.entries.length === 0) {
        sound.hitError();
        flashNotice(
          t(
            {
              en: 'No valid showcase entries found inside that file.',
              zh: '檔案內找不到有效的學生機甲作品，請確認是否為 class-gallery.json。',
            },
            lang,
          ),
        );
        return;
      }
      sound.breachSuccess();
      const existingPayloads = new Set(entries.map((it) => it.rawPayload));
      const added = parsed.entries.filter((it) => !existingPayloads.has(it.rawPayload));
      if (added.length > 0) {
        setEntries((prev) => [...prev, ...added]);
        setSelectedId(added[0].id);
      } else {
        setSelectedId(parsed.entries[0].id);
      }
      flashNotice(
        t(
          {
            en: `Loaded ${added.length} new entry(s) from ${file.name}.`,
            zh: `已從 ${file.name} 匯入 ${added.length} 件新作品（原有作品皆保留）。`,
          },
          lang,
        ),
      );
    } catch {
      sound.hitError();
    }
  };

  const handleLoadSiteEntries = () => {
    if (siteEntries.length === 0) return;
    sound.breachSuccess();
    const existingPayloads = new Set(entries.map((e) => e.rawPayload));
    const added = siteEntries.filter((e) => !existingPayloads.has(e.rawPayload));
    if (added.length > 0) {
      setEntries((prev) => [...prev, ...added]);
      setSelectedId(added[0].id);
    } else {
      setSelectedId(siteEntries[0].id);
    }
    flashNotice(
      t(
        {
          en: `Synced ${added.length} published entry(s) from website.`,
          zh: `已從網站內建展示牆同步 ${added.length} 件作品。`,
        },
        lang,
      ),
    );
  };

  const handleCopyPublicGalleryUrl = async () => {
    if (typeof window === 'undefined') return;
    const publicUrl = `${window.location.origin}${window.location.pathname}?view=gallery`;
    try {
      await navigator.clipboard.writeText(publicUrl);
      sound.click();
      setCopiedGalleryUrl(true);
      window.setTimeout(() => setCopiedGalleryUrl(false), 2000);
      flashNotice(
        t(
          {
            en: 'Copied public class gallery URL (?view=gallery)!',
            zh: '已複製公開展示牆網址（?view=gallery）！',
          },
          lang,
        ),
      );
    } catch {
      // ignore clipboard errors
    }
  };

  const handleStep = (delta: -1 | 1) => {
    if (rankedItems.length === 0) return;
    sound.click();
    const nextIdx = (activeIdx + delta + rankedItems.length) % rankedItems.length;
    setSelectedId(rankedItems[nextIdx].entry.id);
  };

  const oralPrompts = useMemo(() => {
    if (!activeItem) return [];
    const firstRule = activeItem.project.nodes[0];
    const firstExpr = firstRule ? formatRuleExpression(firstRule) : 'ELSE';
    return [
      {
        en: `Why did you put "${firstExpr}" as Rule #1 ahead of all others?`,
        zh: `請同學說明：為什麼把「${firstExpr}」放在 IF #1 最優先判斷？如果往後移會發生什麼事？`,
      },
      {
        en: activeItem.report.bossesCleared === 3
          ? 'Which turn or energy boundary gave you the biggest trouble before beating Overlord?'
          : 'Look at the turning-point round where you lost: which threshold or action would you tune next?',
        zh: activeItem.report.bossesCleared === 3
          ? '這套能全破虛空主宰的策略，過程中遇過最難調的一個數值或 Bug 是什麼？'
          : '從目前沒破關的那一關看，是第幾回合被重砲打穿或能量不夠？下一版會怎麼改？',
      },
    ];
  }, [activeItem]);

  return (
    <div className="sg-shell">
      {readOnly ? (
        <section className="capstone-card sg-public-banner" aria-label="Public Class Gallery Header">
          <div className="capstone-card-head">
            <span className="mono">
              <Globe size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />
              {siteClassName
                ? `${siteClassName} // `
                : ''}
              {t({ en: 'CLASS CAPSTONE SHOWCASE', zh: 'AP CSA 全班期末機甲展示牆' }, lang)}
            </span>
            <span className="capstone-hint-tag mono">
              {rankedItems.length} {t({ en: 'projects', zh: '件作品' }, lang)}
            </span>
          </div>
          <p className="sg-import-help" style={{ margin: 0 }}>
            {t(
              {
                en: 'Inspect any student mecha’s flowchart, Java code, Boss battles, or launch a 1v1 tournament match below.',
                zh: '點擊排行榜任一位同學機甲，即可查看流程圖、Java 程式碼與實戰紀錄，也能切換上方「全班 1v1 擂台賽」雙人對決！',
              },
              lang,
            )}
          </p>
        </section>
      ) : (
        /* Batch Import Panel */
        <section className="capstone-card sg-import-card" aria-label="Import Student Showcase Links">
          <div className="capstone-card-head">
            <span className="mono">
              {t({ en: 'DEMO DAY // BATCH IMPORT SHOWCASE LINKS', zh: '期末展示牆 // 整批匯入學生展示網址' }, lang)}
            </span>
            <span className="capstone-hint-tag mono">
              {rankedItems.length} {t({ en: 'projects', zh: '件作品' }, lang)}
            </span>
          </div>

          <p className="sg-import-help">
            {t(
              {
                en: 'Paste all student ?showcase=... URLs gathered from Google Form / Classroom (one per line) to build a live class leaderboard and presentation stage.',
                zh: '把學生在表單或 Classroom 貼上的 ?showcase=... 展示網址整欄複製貼到下方（一行一個），系統會自動計算 3 關總分、排出排行榜並依序上台投影展示！',
              },
              lang,
            )}
          </p>

          <textarea
            className="sg-textarea mono"
            rows={3}
            value={batchText}
            onChange={(e) => setBatchText(e.target.value)}
            placeholder={t(
              {
                en: 'Paste student showcase URLs here (one per line)…',
                zh: '將學生交來的 https://stevehelloworld.github.io/neo-grid-zero/?showcase=... 網址整批貼在這裡…',
              },
              lang,
            )}
          />

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json,text/plain"
            style={{ display: 'none' }}
            onChange={handleImportJsonFile}
          />

          <div className="sg-toolbar">
            <button type="button" className="tac-btn primary" onClick={handleBatchImport}>
              <Plus size={14} />
              <span>{t({ en: 'Import Links', zh: '批次匯入作品' }, lang)}</span>
            </button>
            <button type="button" className="tac-btn lime" onClick={handleLoadSamples}>
              <Sparkles size={14} />
              <span>{t({ en: 'Load 2 Demo Entries', zh: '載入 2 組示範對比' }, lang)}</span>
            </button>
            <button type="button" className="tac-btn ghost" onClick={handleLoadAiLeague}>
              <Bot size={14} />
              <span>{t({ en: '+5 AI League Teams', zh: '🤖 載入 5 隻 AI 聯賽隊' }, lang)}</span>
            </button>
            {siteEntries.length > 0 && (
              <button type="button" className="tac-btn ghost" onClick={handleLoadSiteEntries}>
                <Globe size={14} />
                <span>
                  {t(
                    {
                      en: `Sync Site Roster (${siteEntries.length})`,
                      zh: `載入網站內建名單 (${siteEntries.length})`,
                    },
                    lang,
                  )}
                </span>
              </button>
            )}
            <button
              type="button"
              className="tac-btn ghost"
              disabled={rankedItems.length === 0}
              onClick={handleExportJson}
            >
              <FileDown size={14} />
              <span>{t({ en: 'Export Class (.json)', zh: '匯出班級檔 (.json)' }, lang)}</span>
            </button>
            <button
              type="button"
              className="tac-btn ghost"
              onClick={() => fileInputRef.current?.click()}
            >
              <FileUp size={14} />
              <span>{t({ en: 'Import Class (.json)', zh: '匯入班級檔 (.json)' }, lang)}</span>
            </button>
            <button
              type="button"
              className="tac-btn ghost"
              onClick={handleCopyPublicGalleryUrl}
            >
              {copiedGalleryUrl ? <Check size={14} /> : <Link2 size={14} />}
              <span>
                {copiedGalleryUrl
                  ? t({ en: 'Copied Link', zh: '已複製公開連結' }, lang)
                  : t({ en: 'Public Gallery URL', zh: '複製公開展示牆網址' }, lang)}
              </span>
            </button>
            <button
              type="button"
              className="tac-btn ghost"
              disabled={rankedItems.length === 0}
              onClick={handleExportCsv}
            >
              <Download size={14} />
              <span>{t({ en: 'Export CSV', zh: '匯出成績 CSV' }, lang)}</span>
            </button>
            <button
              type="button"
              className="tac-btn ghost"
              disabled={entries.length === 0}
              onClick={() => {
                sound.click();
                setEntries([]);
                setSelectedId(null);
              }}
            >
              <Trash2 size={14} />
              <span>{t({ en: 'Clear All', zh: '清空名單' }, lang)}</span>
            </button>
          </div>

          <p className="sg-site-hint">
            {t(
              {
                en: 'Tip: Download class-gallery.json to move across computers anytime, or place it at public/class-gallery.json in the repo so ?view=gallery serves the whole class permanently.',
                zh: '💾 永久存到網站技巧：按「匯出班級檔 (.json)」備份帶走；若想永遠存在網站上讓學生打開 ?view=gallery 就能看，只要把下載的 class-gallery.json 放進專案 public/class-gallery.json 重新部署即可！',
              },
              lang,
            )}
          </p>

          {notice && (
            <div className="td-toast" role="status">
              {notice}
            </div>
          )}
        </section>
      )}

      {/* Main Split: Leaderboard + Stage */}
      {rankedItems.length === 0 ? (
        <section className="capstone-card sg-empty">
          <Trophy size={28} color="#B8FF3C" />
          <h3>{t({ en: 'Demo Day Stage Ready', zh: '期末發表舞台已就緒' }, lang)}</h3>
          <p>
            {t(
              {
                en: 'Paste student showcase URLs above, or click "Load 2 Demo Entries" to preview how RANK A and RANK S projects compare live.',
                zh: '先在上方貼上學生網址，或按「載入 2 組示範對比」，就能立即體驗全班排行榜與輪流上台投影！',
              },
              lang,
            )}
          </p>
        </section>
      ) : (
        <>
          <div className="sg-mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={stageMode === 'solo'}
              className={`capstone-act-tab ${stageMode === 'solo' ? 'active' : ''}`}
              onClick={() => {
                sound.click();
                setStageMode('solo');
              }}
            >
              <Trophy size={14} />
              <span>{t({ en: 'Solo Boss Presentation', zh: '🏆 個人戰報發表' }, lang)}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={stageMode === 'pvp'}
              className={`capstone-act-tab ${stageMode === 'pvp' ? 'active' : ''}`}
              onClick={() => {
                sound.click();
                setStageMode('pvp');
              }}
            >
              <Swords size={14} />
              <span>{t({ en: '1v1 Battle Projector', zh: '⚔️ 1v1 單挑投影' }, lang)}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={stageMode === 'tournament'}
              className={`capstone-act-tab ${stageMode === 'tournament' ? 'active' : ''}`}
              onClick={() => {
                sound.click();
                setStageMode('tournament');
              }}
            >
              <Crown size={14} />
              <span>{t({ en: 'Class Round-Robin & Cup', zh: '👑 全班循環賽 & 淘汰盃' }, lang)}</span>
            </button>
          </div>

          {stageMode === 'pvp' && leftPvpItem && rightPvpItem && pvpResult ? (
            <section className="capstone-card sg-pvp-stage" aria-label="Classroom 1v1 Tournament">
              {activeBracketMatchId && bracketState && (
                <div className="sg-bracket-live-banner">
                  <span className="mono">
                    🏆{' '}
                    {t(
                      {
                        en: `Knockout Match: ${leftPvpItem.project.mechName} vs ${rightPvpItem.project.mechName}`,
                        zh: `淘汰賽投影中：${leftPvpItem.project.mechName} VS ${rightPvpItem.project.mechName}`,
                      },
                      lang,
                    )}
                  </span>
                  <div className="sg-bracket-banner-btns">
                    {pvpResult.winner === 'left' || pvpResult.winner === 'right' ? (
                      <button
                        type="button"
                        className="tac-btn lime"
                        onClick={() => {
                          const winItem =
                            pvpResult.winner === 'left' ? leftPvpItem : rightPvpItem;
                          sound.missionClear();
                          setBracketState((prev) =>
                            prev
                              ? advanceKnockoutMatch(
                                  prev,
                                  activeBracketMatchId,
                                  winItem.entry.id,
                                  `${winItem.project.mechName} (${pvpResult.turnsUsed}T)`,
                                )
                              : prev,
                          );
                          setActiveBracketMatchId(null);
                          setStageMode('tournament');
                          setTourneyTab('knockout');
                        }}
                      >
                        <Check size={14} />
                        <span>
                          {lang === 'zh-Hant'
                            ? `宣告 ${pvpResult.winner === 'left' ? leftPvpItem.project.mechName : rightPvpItem.project.mechName} 晉級並返回賽程表`
                            : `Advance ${pvpResult.winner === 'left' ? leftPvpItem.project.mechName : rightPvpItem.project.mechName} to Bracket`}
                        </span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="tac-btn lime"
                          onClick={() => {
                            sound.missionClear();
                            setBracketState((prev) =>
                              prev
                                ? advanceKnockoutMatch(
                                    prev,
                                    activeBracketMatchId,
                                    leftPvpItem.entry.id,
                                    `${leftPvpItem.project.mechName} (Adv)`,
                                  )
                                : prev,
                            );
                            setActiveBracketMatchId(null);
                            setStageMode('tournament');
                            setTourneyTab('knockout');
                          }}
                        >
                          <span>
                            {lang === 'zh-Hant'
                              ? `宣告藍方 ${leftPvpItem.project.mechName} 晉級`
                              : `Advance ${leftPvpItem.project.mechName}`}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="tac-btn lime"
                          onClick={() => {
                            sound.missionClear();
                            setBracketState((prev) =>
                              prev
                                ? advanceKnockoutMatch(
                                    prev,
                                    activeBracketMatchId,
                                    rightPvpItem.entry.id,
                                    `${rightPvpItem.project.mechName} (Adv)`,
                                  )
                                : prev,
                            );
                            setActiveBracketMatchId(null);
                            setStageMode('tournament');
                            setTourneyTab('knockout');
                          }}
                        >
                          <span>
                            {lang === 'zh-Hant'
                              ? `宣告紅方 ${rightPvpItem.project.mechName} 晉級`
                              : `Advance ${rightPvpItem.project.mechName}`}
                          </span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="tac-btn ghost"
                      onClick={() => {
                        sound.click();
                        setActiveBracketMatchId(null);
                        setStageMode('tournament');
                        setTourneyTab('knockout');
                      }}
                    >
                      <span>{lang === 'zh-Hant' ? '← 返回賽程表' : '← Back to Bracket'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="capstone-card-head">
                <span className="mono">
                  {t(
                    {
                      en: 'DEMO DAY TOURNAMENT // LIVE 1V1 SHOWDOWN',
                      zh: '班級／師生 1v1 單挑投影 // 支援變則賽制與 Bo5 計分板',
                    },
                    lang,
                  )}
                </span>
                <div className="sg-bo5-bar mono" aria-label="Bo5 Series Scoreboard">
                  <span className="sg-bo5-title">BO5</span>
                  <strong className={bo5Left >= 3 ? 'sg-bo5-win' : ''}>
                    {lang === 'zh-Hant' ? '藍' : 'B'} {bo5Left}
                  </strong>
                  <span>:</span>
                  <strong className={bo5Right >= 3 ? 'sg-bo5-win' : ''}>
                    {bo5Right} {lang === 'zh-Hant' ? '紅' : 'R'}
                  </strong>
                  {(bo5Left >= 3 || bo5Right >= 3) && (
                    <span className="capstone-hint-tag">
                      👑 {bo5Left >= 3 ? leftPvpItem.project.mechName : rightPvpItem.project.mechName}
                    </span>
                  )}
                  <button
                    type="button"
                    className="capstone-pb-btn primary"
                    disabled={pvpResult.winner === 'draw'}
                    onClick={() => {
                      sound.missionClear();
                      if (pvpResult.winner === 'left') setBo5Left((n) => n + 1);
                      else if (pvpResult.winner === 'right') setBo5Right((n) => n + 1);
                    }}
                  >
                    {lang === 'zh-Hant' ? '+ 記下本局勝分' : '+ Record Point'}
                  </button>
                  <button
                    type="button"
                    className="capstone-pb-btn"
                    onClick={handleCycleRandomRule}
                    title={lang === 'zh-Hant' ? '抽下一個變則開打下一局' : 'Roll next rule'}
                  >
                    <Dices size={12} />
                    <span>{lang === 'zh-Hant' ? '換規則下一局' : 'Next Rule'}</span>
                  </button>
                  <button
                    type="button"
                    className="capstone-pb-btn"
                    onClick={() => {
                      sound.click();
                      setBo5Left(0);
                      setBo5Right(0);
                    }}
                    title={lang === 'zh-Hant' ? '重設 Bo5 比數' : 'Reset Bo5'}
                  >
                    ↺
                  </button>
                </div>
              </div>

              <div className="capstone-rule-bar" role="radiogroup" aria-label="Teacher PvP rules">
                <span className="capstone-sublabel mono">
                  {lang === 'zh-Hant' ? '對戰賽制：' : 'RULE:'}
                </span>
                {CAPSTONE_PVP_RULES.map((ruleSpec) => (
                  <button
                    key={ruleSpec.id}
                    type="button"
                    role="radio"
                    aria-checked={pvpRule === ruleSpec.id}
                    className={`capstone-mutator-pill ${pvpRule === ruleSpec.id ? 'active' : ''}`}
                    onClick={() => {
                      sound.click();
                      setPvpRule(ruleSpec.id);
                      setPvpTurnIdx(0);
                    }}
                    title={t(ruleSpec.desc, lang)}
                  >
                    <span className="mono">{t(ruleSpec.badge, lang)}</span>
                  </button>
                ))}
              </div>

              <div className="sg-pvp-pickers-row">
                <label className="capstone-input-group">
                  <span>{t({ en: 'Blue Corner (Left)', zh: '藍方選手（左側）' }, lang)}</span>
                  <select
                    value={leftPvpItem.entry.id}
                    onChange={(e) => {
                      sound.click();
                      setLeftPvpId(e.target.value);
                    }}
                  >
                    {rankedItems.map((it) => (
                      <option key={it.entry.id} value={it.entry.id}>
                        #{it.rankPosition} {it.project.mechName} ({it.project.author})
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  className="capstone-pb-btn sg-swap-btn"
                  onClick={() => {
                    sound.click();
                    const curL = leftPvpItem.entry.id;
                    const curR = rightPvpItem.entry.id;
                    setLeftPvpId(curR);
                    setRightPvpId(curL);
                  }}
                  title={lang === 'zh-Hant' ? '交換藍紅雙方位置' : 'Swap Blue & Red sides'}
                >
                  <ArrowLeftRight size={14} />
                  <span>{lang === 'zh-Hant' ? '交換紅藍方' : 'Swap'}</span>
                </button>

                <label className="capstone-input-group">
                  <span>{t({ en: 'Red Corner (Right)', zh: '紅方選手（右側）' }, lang)}</span>
                  <select
                    value={rightPvpItem.entry.id}
                    onChange={(e) => {
                      sound.click();
                      setRightPvpId(e.target.value);
                    }}
                  >
                    {rankedItems.map((it) => (
                      <option key={it.entry.id} value={it.entry.id}>
                        #{it.rankPosition} {it.project.mechName} ({it.project.author})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <CapstonePvpCanvas
                left={leftPvpItem.project}
                right={rightPvpItem.project}
                turnLog={currentPvpLog}
                winner={pvpResult.winner}
                isFinalTurn={pvpTurnIdx >= pvpResult.logs.length - 1}
                pulseKey={pvpPulseKey}
                turnDurationMs={turnDurationMs}
                playing={pvpPlaying}
                rule={pvpRule}
                lang={lang}
              />

              <div className="capstone-playback-bar">
                <button
                  type="button"
                  className="capstone-pb-btn"
                  disabled={pvpTurnIdx <= 0}
                  onClick={() => {
                    setPvpPlaying(false);
                    setPvpTurnIdx((i) => Math.max(0, i - 1));
                    setPvpPulseKey((k) => k + 1);
                  }}
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  className="capstone-pb-btn primary"
                  onClick={() => {
                    if (pvpPlaying) setPvpPlaying(false);
                    else {
                      if (pvpTurnIdx >= pvpResult.logs.length - 1) setPvpTurnIdx(0);
                      setPvpPlaying(true);
                      setPvpPulseKey((k) => k + 1);
                    }
                  }}
                >
                  {pvpPlaying ? <Pause size={14} /> : <Play size={14} />}
                  <span>
                    {pvpPlaying
                      ? t({ en: 'Pause', zh: '暫停' }, lang)
                      : t({ en: 'Play 1v1 Match', zh: '開打全班 1v1 對決' }, lang)}
                  </span>
                </button>
                <button
                  type="button"
                  className="capstone-pb-btn"
                  disabled={pvpTurnIdx >= pvpResult.logs.length - 1}
                  onClick={() => {
                    setPvpPlaying(false);
                    setPvpTurnIdx((i) => Math.min(pvpResult.logs.length - 1, i + 1));
                    setPvpPulseKey((k) => k + 1);
                  }}
                >
                  <ChevronRight size={15} />
                </button>
                <button
                  type="button"
                  className="capstone-pb-btn capstone-speed-btn mono"
                  onClick={() => {
                    sound.click();
                    setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : s === 4 ? 0.5 : 1));
                  }}
                >
                  {speed}x
                </button>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, pvpResult.logs.length - 1)}
                  value={pvpTurnIdx}
                  onChange={(e) => {
                    setPvpPlaying(false);
                    setPvpTurnIdx(Number(e.target.value));
                    setPvpPulseKey((k) => k + 1);
                  }}
                  aria-label="Teacher PvP turn scrubber"
                />
                <span className="mono capstone-turn-readout">
                  T{currentPvpLog?.turn ?? 0}/{pvpResult.logs.length}
                </span>
              </div>

              <PvpBattleLogPanel
                result={pvpResult}
                turnIdx={pvpTurnIdx}
                onSelectTurn={(idx) => {
                  sound.click();
                  setPvpPlaying(false);
                  setPvpTurnIdx(idx);
                  setPvpPulseKey((k) => k + 1);
                }}
                lang={lang}
              />

              <div className="sg-compare-bar">
                <button
                  type="button"
                  className="tac-btn ghost"
                  onClick={() => {
                    sound.click();
                    setShowCodeCompare((v) => !v);
                  }}
                >
                  <Code2 size={14} />
                  <span>
                    {showCodeCompare
                      ? lang === 'zh-Hant'
                        ? '收合雙方程式碼對照'
                        : 'Hide Side-by-Side Java'
                      : lang === 'zh-Hant'
                        ? '</> 並排對照雙方程式碼'
                        : '</> Compare Both Bots’ Java'}
                  </span>
                </button>
              </div>

              {showCodeCompare && (
                <div className="sg-code-compare">
                  <div className="capstone-card">
                    <div className="capstone-card-head">
                      <span className="mono" style={{ color: '#00F0FF' }}>
                        BLUE // {leftPvpItem.project.mechName} ({leftPvpItem.project.author})
                      </span>
                    </div>
                    <CodeTerminal
                      value={leftPvpItem.project.code}
                      readOnly
                      lang={lang}
                      onChange={() => {}}
                    />
                  </div>
                  <div className="capstone-card">
                    <div className="capstone-card-head">
                      <span className="mono" style={{ color: '#fb7185' }}>
                        RED // {rightPvpItem.project.mechName} ({rightPvpItem.project.author})
                      </span>
                    </div>
                    <CodeTerminal
                      value={rightPvpItem.project.code}
                      readOnly
                      lang={lang}
                      onChange={() => {}}
                    />
                  </div>
                </div>
              )}
            </section>
          ) : stageMode === 'tournament' ? (
            <section className="capstone-card sg-tourney-shell" aria-label="Class Tournament">
              {rankedItems.length < 2 ? (
                <div className="sg-empty">
                  <Crown size={28} color="#B8FF3C" />
                  <h3>{t({ en: 'Need At Least 2 Mechas', zh: '至少需要 2 位學生機甲才能開賽' }, lang)}</h3>
                  <p>
                    {t(
                      {
                        en: 'Import showcase URLs or click "Load 2 Demo Entries" above first.',
                        zh: '請先匯入學生網址或點上方「載入 2 組示範對比」。',
                      },
                      lang,
                    )}
                  </p>
                </div>
              ) : (
                <>
                  <div className="sg-tourney-head">
                    <div className="capstone-activities-tabs" role="tablist">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={tourneyTab === 'roundrobin'}
                        className={`capstone-act-tab ${tourneyTab === 'roundrobin' ? 'active' : ''}`}
                        onClick={() => {
                          sound.click();
                          setTourneyTab('roundrobin');
                        }}
                      >
                        <BarChart3 size={14} />
                        <span>{t({ en: 'Round-Robin Standings & Matrix', zh: '📊 全班循環賽積分榜' }, lang)}</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={tourneyTab === 'knockout'}
                        className={`capstone-act-tab ${tourneyTab === 'knockout' ? 'active' : ''}`}
                        onClick={() => {
                          sound.click();
                          setTourneyTab('knockout');
                        }}
                      >
                        <Crown size={14} />
                        <span>{t({ en: 'Knockout Champion Cup', zh: '🏆 單淘汰冠軍盃賽程' }, lang)}</span>
                      </button>
                    </div>

                    {tourneyTab === 'knockout' && (
                      <div className="sg-bracket-controls">
                        {rankedItems.length >= 5 && (
                          <div className="sg-size-pills">
                            {([4, 8, 16] as const).map((sz) => (
                              <button
                                key={sz}
                                type="button"
                                className={`capstone-pb-btn mono ${bracketMaxSize === sz ? 'primary' : ''}`}
                                onClick={() => {
                                  sound.click();
                                  setBracketMaxSize(sz);
                                }}
                              >
                                {sz}{lang === 'zh-Hant' ? '強' : 'P'}
                              </button>
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          className="tac-btn lime"
                          onClick={handleSimulateFullBracket}
                        >
                          <Zap size={13} />
                          <span>{t({ en: 'Auto-Sim Full Cup', zh: '⚡ 一鍵模擬全部賽程' }, lang)}</span>
                        </button>
                        <button
                          type="button"
                          className="tac-btn ghost"
                          onClick={handleResetBracket}
                        >
                          <RotateCcw size={13} />
                          <span>{t({ en: 'Reset Cup', zh: '↺ 重置賽程' }, lang)}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="capstone-rule-bar" role="radiogroup" aria-label="Tournament PvP rules">
                    <span className="capstone-sublabel mono">
                      {lang === 'zh-Hant' ? '聯賽賽制：' : 'TOURNEY RULE:'}
                    </span>
                    {CAPSTONE_PVP_RULES.map((ruleSpec) => (
                      <button
                        key={ruleSpec.id}
                        type="button"
                        role="radio"
                        aria-checked={pvpRule === ruleSpec.id}
                        className={`capstone-mutator-pill ${pvpRule === ruleSpec.id ? 'active' : ''}`}
                        onClick={() => {
                          sound.click();
                          setPvpRule(ruleSpec.id);
                          setBracketState(
                            buildKnockoutBracket(
                              rankedItems.map((it) => it.entry),
                              bracketMaxSize,
                            ),
                          );
                        }}
                        title={t(ruleSpec.desc, lang)}
                      >
                        <span className="mono">{t(ruleSpec.badge, lang)}</span>
                      </button>
                    ))}
                  </div>

                  {tourneyTab === 'roundrobin' && roundRobin ? (
                    <div className="sg-rr-wrap">
                      <div className="sg-rr-table-scroll">
                        <table className="sg-rr-table">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>{lang === 'zh-Hant' ? '機甲 / 作者' : 'Mecha / Pilot'}</th>
                              <th>{lang === 'zh-Hant' ? '勝-平-負' : 'W-D-L'}</th>
                              <th>{lang === 'zh-Hant' ? '積分' : 'PTS'}</th>
                              <th>{lang === 'zh-Hant' ? '勝率' : 'Win%'}</th>
                              <th>{lang === 'zh-Hant' ? '平均回合' : 'Avg T'}</th>
                              <th>{lang === 'zh-Hant' ? '累積輸出' : 'Total DMG'}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {roundRobin.standings.map((st, idx) => {
                              const winRate =
                                st.matches > 0 ? Math.round((st.wins / st.matches) * 100) : 0;
                              return (
                                <tr key={st.entryId}>
                                  <td className="mono">#{idx + 1}</td>
                                  <td>
                                    <strong>{st.mechName}</strong>{' '}
                                    <span className="sg-rr-author">{st.author}</span>
                                  </td>
                                  <td className="mono">
                                    {st.wins}-{st.draws}-{st.losses}
                                  </td>
                                  <td className="mono sg-rr-pts">{st.points}</td>
                                  <td className="mono">{winRate}%</td>
                                  <td className="mono">{st.avgTurns}T</td>
                                  <td className="mono">{st.totalDmg}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div className="sg-card-subhead mono">
                        {lang === 'zh-Hant'
                          ? '⚔️ 雙人交手矩陣（點擊任一對戰格直接開播 1v1 投影！）'
                          : '⚔️ HEAD-TO-HEAD MATRIX (CLICK ANY CELL TO PROJECT 1V1 DUEL!)'}
                      </div>

                      <div className="sg-h2h-wrap">
                        <table className="sg-h2h-table mono">
                          <thead>
                            <tr>
                              <th />
                              {roundRobin.standings.slice(0, 16).map((col) => (
                                <th key={col.entryId} title={col.mechName}>
                                  {col.mechName.slice(0, 8)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {roundRobin.standings.slice(0, 16).map((row) => (
                              <tr key={row.entryId}>
                                <th title={row.mechName}>{row.mechName.slice(0, 10)}</th>
                                {roundRobin.standings.slice(0, 16).map((col) => {
                                  if (row.entryId === col.entryId) {
                                    return (
                                      <td key={col.entryId} className="sg-h2h-self">
                                        —
                                      </td>
                                    );
                                  }
                                  const cell = roundRobin.cells[`${row.entryId}__${col.entryId}`];
                                  if (!cell) {
                                    return <td key={col.entryId}>—</td>;
                                  }
                                  const cls =
                                    cell.outcome === 'left'
                                      ? 'win'
                                      : cell.outcome === 'right'
                                        ? 'loss'
                                        : 'draw';
                                  const tag =
                                    cell.outcome === 'left'
                                      ? 'W'
                                      : cell.outcome === 'right'
                                        ? 'L'
                                        : 'D';
                                  return (
                                    <td key={col.entryId}>
                                      <button
                                        type="button"
                                        className={`sg-h2h-cell ${cls}`}
                                        onClick={() => {
                                          sound.deploy();
                                          setActiveBracketMatchId(null);
                                          setLeftPvpId(row.entryId);
                                          setRightPvpId(col.entryId);
                                          setPvpAutoPlayPending(true);
                                          setStageMode('pvp');
                                        }}
                                        title={`${row.mechName} vs ${col.mechName} (${cell.turnsUsed}T)`}
                                      >
                                        {tag} {cell.turnsUsed}T
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : bracketState ? (
                    <div className="sg-bracket-scroll">
                      <div className="sg-bracket-grid">
                        {bracketState.rounds.map((round, rIdx) => {
                          const totalR = bracketState.rounds.length;
                          const roundLabel =
                            rIdx === totalR - 1
                              ? lang === 'zh-Hant'
                                ? '總決賽 FINALS'
                                : 'FINALS'
                              : rIdx === totalR - 2
                                ? lang === 'zh-Hant'
                                  ? '準決賽 SEMIS'
                                  : 'SEMIFINALS'
                                : lang === 'zh-Hant'
                                  ? `第 ${rIdx + 1} 輪 R${rIdx + 1}`
                                  : `ROUND ${rIdx + 1}`;
                          return (
                            <div key={rIdx} className="sg-bracket-round">
                              <div className="sg-bracket-rhead mono">{roundLabel}</div>
                              <div className="sg-bracket-matches">
                                {round.map((match) => {
                                  const leftItem = match.leftId ? entryById.get(match.leftId) : null;
                                  const rightItem = match.rightId ? entryById.get(match.rightId) : null;
                                  return (
                                    <div key={match.id} className={`sg-bracket-match ${match.status}`}>
                                      <div
                                        className={`sg-bm-slot ${match.winnerId && match.winnerId === match.leftId ? 'winner' : ''}`}
                                      >
                                        <span className="mono">
                                          {leftItem
                                            ? `#${leftItem.rankPosition} ${leftItem.project.mechName}`
                                            : match.summary === 'BYE'
                                              ? '— BYE —'
                                              : lang === 'zh-Hant'
                                                ? '待定'
                                                : 'TBD'}
                                        </span>
                                      </div>
                                      <div
                                        className={`sg-bm-slot ${match.winnerId && match.winnerId === match.rightId ? 'winner' : ''}`}
                                      >
                                        <span className="mono">
                                          {rightItem
                                            ? `#${rightItem.rankPosition} ${rightItem.project.mechName}`
                                            : match.summary === 'BYE'
                                              ? '— BYE —'
                                              : lang === 'zh-Hant'
                                                ? '待定'
                                                : 'TBD'}
                                        </span>
                                      </div>

                                      {match.status === 'ready' && match.leftId && match.rightId && (
                                        <div className="sg-bm-actions">
                                          <button
                                            type="button"
                                            className="capstone-pb-btn primary"
                                            onClick={() =>
                                              handleProjectBracketMatch(
                                                match.id,
                                                match.leftId!,
                                                match.rightId!,
                                              )
                                            }
                                          >
                                            <Play size={12} />
                                            <span>{lang === 'zh-Hant' ? '上台投影開打' : 'Project'}</span>
                                          </button>
                                          <button
                                            type="button"
                                            className="capstone-pb-btn"
                                            onClick={() =>
                                              handleQuickSimMatch(
                                                match.id,
                                                match.leftId!,
                                                match.rightId!,
                                              )
                                            }
                                          >
                                            <Zap size={12} />
                                            <span>{lang === 'zh-Hant' ? '快算' : 'Sim'}</span>
                                          </button>
                                        </div>
                                      )}

                                      {match.status === 'done' && match.summary && (
                                        <div className="sg-bm-done mono">{match.summary}</div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}

                        {/* Champion Pedestal */}
                        <div className="sg-bracket-round sg-champion-col">
                          <div className="sg-bracket-rhead mono">
                            👑 {lang === 'zh-Hant' ? '全班總冠軍' : 'CHAMPION'}
                          </div>
                          {(() => {
                            const champ = bracketState.championId
                              ? entryById.get(bracketState.championId)
                              : null;
                            return (
                              <div className={`sg-champion-card ${champ ? 'crowned' : ''}`}>
                                <Crown size={28} color={champ ? '#B8FF3C' : '#64748b'} />
                                {champ ? (
                                  <>
                                    <strong className="mono">{champ.project.mechName}</strong>
                                    <span>{champ.project.author}</span>
                                    <span className="capstone-hint-tag mono">
                                      BOSS {champ.report.rank} · {champ.report.totalScore} PTS
                                    </span>
                                  </>
                                ) : (
                                  <span className="mono">
                                    {lang === 'zh-Hant' ? '尚未產生總冠軍' : 'Awaiting Champion'}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </section>
          ) : (
        <div className="sg-workspace">
          {/* Left: Ranked Leaderboard */}
          <aside className="capstone-card sg-board" aria-label="Class Leaderboard">
            <div className="capstone-card-head">
              <span className="mono">{t({ en: 'CLASS LEADERBOARD', zh: '全班機甲排行榜' }, lang)}</span>
              <div className="sg-nav-pair">
                <button type="button" className="capstone-pb-btn" onClick={() => handleStep(-1)} aria-label="Previous presenter">
                  <ChevronLeft size={14} />
                  <span>{t({ en: 'Prev', zh: '上一位' }, lang)}</span>
                </button>
                <span className="mono sg-nav-count">{activeIdx + 1}/{rankedItems.length}</span>
                <button type="button" className="capstone-pb-btn primary" onClick={() => handleStep(1)} aria-label="Next presenter">
                  <span>{t({ en: 'Next', zh: '下一位' }, lang)}</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            <div className="sg-list">
              {rankedItems.map((item) => {
                const isSel = activeItem?.entry.id === item.entry.id;
                return (
                  <div
                    key={item.entry.id}
                    className={`sg-row ${isSel ? 'selected' : ''}`}
                    onClick={() => {
                      sound.click();
                      setSelectedId(item.entry.id);
                    }}
                  >
                    <div className="sg-row-rank mono">#{item.rankPosition}</div>
                    <div className="sg-row-main">
                      <div className="sg-row-title">
                        <strong>{item.project.mechName}</strong>
                        <span className={`sg-grade mono g-${item.report.rank}`}>{item.report.rank}</span>
                      </div>
                      <div className="sg-row-sub">
                        <span>{item.project.author}</span>
                        <span className="mono">{item.report.totalScore} pts</span>
                      </div>
                      <div className="sg-row-bosses mono">
                        {item.report.results.map((r) => (
                          <span key={r.boss.id} className={r.won ? 'won' : 'lost'}>
                            B{r.boss.tier}{r.won ? '✓' : '✕'}
                          </span>
                        ))}
                      </div>
                    </div>
                    {!readOnly && (
                      <button
                        type="button"
                        className="sg-del-btn"
                        aria-label={`Remove ${item.project.mechName}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          sound.click();
                          setEntries((prev) => prev.filter((x) => x.id !== item.entry.id));
                        }}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Right: Active Presenter Stage */}
          {activeItem && activeRes && (
            <section className="sg-stage-col" aria-label="Active Demo Day Stage">
              <div className="showcase-hero">
                <div className="showcase-hero-meta">
                  <span className="join-eyebrow">
                    DEMO #{activeItem.rankPosition} // {activeItem.project.author}
                  </span>
                  <h2>{activeItem.project.mechName}</h2>
                  {activeItem.project.pitch && (
                    <p className="showcase-author">{activeItem.project.pitch}</p>
                  )}
                  <div className="capstone-scout-badges" style={{ marginTop: 6 }}>
                    {activeStyle && (
                      <span className="sg-style-badge mono">{t(activeStyle.badge, lang)}</span>
                    )}
                    {activeItem.project.medals && activeItem.project.medals.length > 0 && (
                      <span className="capstone-hint-tag mono">
                        🏅 {activeItem.project.medals.length}/8
                      </span>
                    )}
                    {!readOnly && (
                      <div
                        className={`sg-timer-pill mono ${
                          timerSec === 0 ? 'done' : timerSec <= 30 ? 'warn' : ''
                        }`}
                      >
                        <Timer size={12} />
                        <strong>{formatMmSs(timerSec)}</strong>
                        <button
                          type="button"
                          onClick={() => {
                            sound.click();
                            setTimerRunning((r) => !r);
                          }}
                        >
                          {timerRunning ? (lang === 'zh-Hant' ? '暫停' : 'Pause') : lang === 'zh-Hant' ? '計時' : 'Start'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sound.click();
                            setTimerRunning(false);
                            setTimerSec(120);
                          }}
                          title={lang === 'zh-Hant' ? '重設 2 分鐘' : 'Reset 02:00'}
                        >
                          ↺
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <div className="showcase-score-cards">
                  <div className="showcase-rank-card mono">
                    <span>RANK</span>
                    <strong>{activeItem.report.rank}</strong>
                  </div>
                  <div className="showcase-pts-card">
                    <span className="mono">{activeItem.report.totalScore} / 1000 PTS</span>
                    <div className="showcase-boss-chips">
                      {activeItem.report.results.map((r) => (
                        <span key={r.boss.id} className={`mono ${r.won ? 'won' : 'lost'}`}>
                          {r.boss.codeName} {r.won ? '✓' : '✕'}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="capstone-card">
                <div className="capstone-tier-tabs" role="tablist">
                  {activeItem.report.results.map((res, idx) => (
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
                  mechName={activeItem.project.mechName}
                  accent={activeItem.project.accent}
                  boss={activeRes.boss}
                  turnLog={currentLog}
                  won={activeRes.won && turnIdx >= activeRes.logs.length - 1}
                  pulseKey={pulseKey}
                  turnDurationMs={turnDurationMs}
                  playing={playing}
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
                        if (turnIdx >= activeRes.logs.length - 1) setTurnIdx(0);
                        setPlaying(true);
                        setPulseKey((k) => k + 1);
                      }
                    }}
                  >
                    {playing ? <Pause size={14} /> : <Play size={14} />}
                    <span>{playing ? t({ en: 'Pause', zh: '暫停' }, lang) : t({ en: 'Play Demo', zh: '播放對戰演示' }, lang)}</span>
                  </button>
                  <button
                    type="button"
                    className="capstone-pb-btn"
                    disabled={turnIdx >= activeRes.logs.length - 1}
                    onClick={() => {
                      setPlaying(false);
                      setTurnIdx((i) => Math.min(activeRes.logs.length - 1, i + 1));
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
                    max={Math.max(0, activeRes.logs.length - 1)}
                    value={turnIdx}
                    onChange={(e) => {
                      setPlaying(false);
                      setTurnIdx(Number(e.target.value));
                      setPulseKey((k) => k + 1);
                    }}
                    aria-label="Gallery playback turn"
                  />
                  <span className="mono capstone-turn-readout">
                    T{currentLog?.turn ?? 0}/{activeRes.logs.length}
                  </span>
                </div>
              </div>

              <div className="showcase-detail-grid">
                <BossStrategyCard
                  boss={activeRes.boss}
                  activeResult={activeRes}
                  currentTurn={currentLog?.turn ?? 1}
                  onSelectTurn={(idx) => {
                    sound.click();
                    setPlaying(false);
                    setTurnIdx(idx);
                    setPulseKey((k) => k + 1);
                  }}
                  lang={lang}
                  compact
                />
                <BattleLogPanel
                  result={activeRes}
                  nodes={activeItem.project.nodes}
                  turnIdx={turnIdx}
                  onSelectTurn={(idx) => {
                    sound.click();
                    setPlaying(false);
                    setTurnIdx(idx);
                    setPulseKey((k) => k + 1);
                  }}
                  lang={lang}
                />
              </div>

              {!readOnly && (
                <div className="capstone-card sg-qa-card">
                  <div className="capstone-card-head">
                    <span className="mono">
                      <MessageSquareText size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                      {t({ en: 'TEACHER 1-MIN ORAL PROMPTS', zh: '老師上台口試提問小抄' }, lang)}
                    </span>
                  </div>
                  <ul className="sg-qa-list">
                    {oralPrompts.map((q, idx) => (
                      <li key={idx}>{t(q, lang)}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="showcase-detail-grid">
                <div className="capstone-card">
                  <div className="capstone-card-head">
                    <span className="mono">{t({ en: 'FLOWCHART TRACE', zh: '設計流程圖' }, lang)}</span>
                  </div>
                  <FlowchartCanvas
                    nodes={activeItem.project.nodes}
                    defaultAction={activeItem.project.defaultAction}
                    lang={lang}
                    activeNodeId={currentLog && currentLog.move !== 'FAULT' ? currentLog.matchedNodeId : null}
                    compact
                  />
                </div>
                <div className="capstone-card">
                  <div className="capstone-card-head">
                    <span className="mono">{t({ en: 'JAVA IMPLEMENTATION', zh: 'Java 實作程式碼' }, lang)}</span>
                  </div>
                  <CodeTerminal
                    value={activeItem.project.code}
                    readOnly
                    lang={lang}
                    onChange={() => {}}
                  />
                </div>
              </div>
            </section>
          )}
        </div>
          )}
        </>
      )}
    </div>
  );
};
