import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  GitFork,
  Globe,
  Pause,
  Play,
  Swords,
  Trophy,
} from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { Lang, t } from '../../engine/i18n/text';
import {
  buildShowcaseUrl,
  CapstoneProject,
  classifyMechaStyle,
  evaluateCapstoneAllBosses,
} from '../../game/capstone/capstoneEngine';
import { CodeTerminal } from '../CodeTerminal';
import { BattleLogPanel, BossStrategyCard } from './BattleInspector';
import { CapstoneArenaCanvas } from './CapstoneArenaCanvas';
import { FlowchartCanvas } from './FlowchartCanvas';

export interface CapstoneShowcaseProps {
  project: CapstoneProject;
  onForkToStudio: (project: CapstoneProject) => void;
  onChallengeInPvp?: (project: CapstoneProject) => void;
  onGoToMap: () => void;
  lang: Lang;
  onToggleLang: () => void;
}

export const CapstoneShowcase: React.FC<CapstoneShowcaseProps> = ({
  project,
  onForkToStudio,
  onChallengeInPvp,
  onGoToMap,
  lang,
  onToggleLang,
}) => {
  const report = useMemo(
    () => evaluateCapstoneAllBosses(project.code, project.nodes),
    [project.code, project.nodes],
  );
  const styleTag = useMemo(
    () => classifyMechaStyle(project, report),
    [project, report],
  );
  const [tierIdx, setTierIdx] = useState(() => (report.results[2]?.won ? 2 : 1));
  const [turnIdx, setTurnIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [pulseKey, setPulseKey] = useState(0);
  const [copied, setCopied] = useState(false);

  const turnDurationMs = speed === 0.5 ? 2100 : speed === 2 ? 680 : 1250;

  const activeRes = report.results[tierIdx] ?? report.results[0];
  const currentLog = activeRes.logs[turnIdx] ?? activeRes.logs[activeRes.logs.length - 1] ?? null;

  useEffect(() => {
    setTurnIdx(0);
    setPlaying(true);
  }, [tierIdx]);

  useEffect(() => {
    if (!playing) return;
    if (turnIdx >= activeRes.logs.length - 1) {
      setPlaying(false);
      return;
    }
    const tid = window.setTimeout(() => {
      setTurnIdx((i) => Math.min(activeRes.logs.length - 1, i + 1));
      setPulseKey((k) => k + 1);
    }, turnDurationMs);
    return () => window.clearTimeout(tid);
  }, [playing, turnIdx, activeRes.logs.length, turnDurationMs]);

  const showcaseUrl = useMemo(() => buildShowcaseUrl(project), [project]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(showcaseUrl);
      sound.click();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="showcase-shell">
      <header className="topbar capstone-topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="brand-btn"
            onClick={() => {
              sound.click();
              onGoToMap();
            }}
          >
            <svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path d="M4 16L10 6H22L28 16L22 26H10L4 16Z" stroke="#00F0FF" strokeWidth="2.2" />
              <path d="M11 11H20L14 17H21L13 23" stroke="#B8FF3C" strokeWidth="2.4" />
            </svg>
            <span className="brand-title">NEO-GRID SHOWCASE</span>
          </button>
        </div>

        <div className="topbar-right">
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
            className="hud-btn quiet-util"
            onClick={handleCopy}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? (lang === 'zh-Hant' ? '已複製連結' : 'Copied') : lang === 'zh-Hant' ? '複製展示網址' : 'Copy Link'}</span>
          </button>
          <button
            type="button"
            className="hud-btn hud-capstone-share"
            onClick={() => {
              sound.click();
              onForkToStudio(project);
            }}
          >
            <GitFork size={14} />
            <span>{lang === 'zh-Hant' ? '以此為範本改寫' : 'Fork & Edit'}</span>
          </button>
          {onChallengeInPvp && (
            <button
              type="button"
              className="hud-btn hud-capstone-share"
              onClick={() => {
                sound.click();
                onChallengeInPvp(project);
              }}
            >
              <Swords size={14} />
              <span>{lang === 'zh-Hant' ? '向他挑戰 1v1' : 'Challenge 1v1'}</span>
            </button>
          )}
        </div>
      </header>

      <main className="showcase-main">
        {/* Hero Project Banner */}
        <section className="showcase-hero">
          <div className="showcase-hero-meta">
            <span className="join-eyebrow">AP CSA // CH.01–07 MECHA TACTICS SHOWCASE</span>
            <h1>{project.mechName}</h1>
            <p className="showcase-author">
              {lang === 'zh-Hant' ? '創作者：' : 'Designer: '}
              <strong>{project.author}</strong>
              {project.pitch ? ` — ${project.pitch}` : ''}
            </p>
            <div className="capstone-scout-badges" style={{ marginTop: 6 }}>
              <span className="sg-style-badge mono">{t(styleTag.badge, lang)}</span>
              {project.medals && project.medals.length > 0 && (
                <span className="capstone-hint-tag mono">
                  <Trophy size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                  {project.medals.length}/8 {lang === 'zh-Hant' ? '特戰勳章' : 'Medals'}
                </span>
              )}
            </div>
          </div>

          <div className="showcase-score-cards">
            <div className="showcase-rank-card mono">
              <span>RANK</span>
              <strong>{report.rank}</strong>
            </div>
            <div className="showcase-pts-card">
              <span className="mono">{report.totalScore} / 1000 PTS</span>
              <div className="showcase-boss-chips">
                {report.results.map((r) => (
                  <span key={r.boss.id} className={`mono ${r.won ? 'won' : 'lost'}`}>
                    {r.boss.codeName} {r.won ? '✓' : '✕'}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Playable Boss Demo */}
        <section className="capstone-card">
          <div className="capstone-tier-tabs" role="tablist">
            {report.results.map((res, idx) => (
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
                <strong className="mono">{res.won ? `✓ ${res.turnsUsed}T` : `✕ ${res.score}`}</strong>
              </button>
            ))}
          </div>

          <CapstoneArenaCanvas
            mechName={project.mechName}
            accent={project.accent}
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
              <span>{playing ? (lang === 'zh-Hant' ? '暫停展示' : 'Pause') : lang === 'zh-Hant' ? '播放實戰演示' : 'Play Demo'}</span>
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
              aria-label="Showcase playback turn"
            />
            <span className="mono capstone-turn-readout">
              T{currentLog?.turn ?? 0}/{activeRes.logs.length}
            </span>
          </div>
        </section>

        <section className="showcase-detail-grid">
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
        </section>

        {/* Side-by-Side Flowchart + Java Code */}
        <section className="showcase-detail-grid">
          <div className="capstone-card">
            <div className="capstone-card-head">
              <span className="mono">{lang === 'zh-Hant' ? '設計流程圖（即時追蹤命中分支）' : 'STRATEGY FLOWCHART'}</span>
            </div>
            <FlowchartCanvas
              nodes={project.nodes}
              defaultAction={project.defaultAction}
              lang={lang}
              activeNodeId={currentLog && currentLog.move !== 'FAULT' ? currentLog.matchedNodeId : null}
            />
          </div>

          <div className="capstone-card">
            <div className="capstone-card-head">
              <span className="mono">{lang === 'zh-Hant' ? 'Java 實作程式碼（Ch.01–07）' : 'JAVA IMPLEMENTATION'}</span>
            </div>
            <CodeTerminal
              value={project.code}
              readOnly
              lang={lang}
              onChange={() => {}}
            />
            <div className="showcase-footer-actions">
              {onChallengeInPvp && (
                <button
                  type="button"
                  className="tac-btn lime"
                  onClick={() => {
                    sound.click();
                    onChallengeInPvp(project);
                  }}
                >
                  <Swords size={14} />
                  <span>{lang === 'zh-Hant' ? '⚔️ 跟這台機甲 1v1 單挑' : '⚔️ Challenge in 1v1'}</span>
                </button>
              )}
              <button
                type="button"
                className="tac-btn primary"
                onClick={() => {
                  sound.click();
                  onForkToStudio(project);
                }}
              >
                <GitFork size={14} />
                <span>{lang === 'zh-Hant' ? '用這份策略開新機甲' : 'Fork into Studio'}</span>
              </button>
              <button
                type="button"
                className="tac-btn ghost"
                onClick={() => {
                  sound.click();
                  onGoToMap();
                }}
              >
                <span>{lang === 'zh-Hant' ? '前往 NEO-GRID 主地圖' : 'Go to Main Map'}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
