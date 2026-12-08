import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  FileUp,
  Globe,
  Link2,
  MessageSquareText,
  Pause,
  Play,
  Plus,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { Lang, t } from '../../engine/i18n/text';
import {
  CapstoneEvalReport,
  CapstoneProject,
  createSampleGalleryProjects,
  evaluateCapstoneAllBosses,
  exportGalleryCsv,
  fetchPublishedClassGallery,
  formatRuleExpression,
  loadTeacherGallery,
  parseClassGalleryJson,
  parseShowcaseBatchInput,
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
  const [stageMode, setStageMode] = useState<'solo' | 'pvp'>('solo');
  const [leftPvpId, setLeftPvpId] = useState<string | null>(null);
  const [rightPvpId, setRightPvpId] = useState<string | null>(null);
  const [pvpTurnIdx, setPvpTurnIdx] = useState(0);
  const [pvpPlaying, setPvpPlaying] = useState(false);
  const [pvpPulseKey, setPvpPulseKey] = useState(0);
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
    return simulateCapstonePvp(leftPvpItem.project, rightPvpItem.project);
  }, [leftPvpItem, rightPvpItem]);

  const currentPvpLog = pvpResult
    ? pvpResult.logs[pvpTurnIdx] ?? pvpResult.logs[pvpResult.logs.length - 1] ?? null
    : null;

  useEffect(() => {
    setPvpTurnIdx(0);
    setPvpPlaying(false);
  }, [leftPvpItem?.entry.id, rightPvpItem?.entry.id, stageMode]);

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
  }, [activeItem?.entry.id]);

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
              <span>{t({ en: 'Class 1v1 Tournament', zh: '⚔️ 全班 1v1 擂台賽' }, lang)}</span>
            </button>
          </div>

          {stageMode === 'pvp' && leftPvpItem && rightPvpItem && pvpResult ? (
            <section className="capstone-card sg-pvp-stage" aria-label="Classroom 1v1 Tournament">
              <div className="capstone-card-head">
                <span className="mono">
                  {t(
                    {
                      en: 'DEMO DAY TOURNAMENT // LIVE 1V1 SHOWDOWN',
                      zh: '班級錦標賽投影 // 任選兩位學生機甲進行 1v1 即時單挑',
                    },
                    lang,
                  )}
                </span>
              </div>

              <div className="sg-pvp-pickers">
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
