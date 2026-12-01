import React, { useEffect, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { Lang } from '../engine/i18n/text';
import { TraceFrame } from '../engine/vm';
import { TraceInspector } from './TraceInspector';

export interface CombatCue {
  seq: number;
  kind: 'hit' | 'shield' | 'overload' | 'victory';
  label: string;
}

export interface BossHudInfo {
  name: string;
  shields: number;
  broken: number;
  hp?: number;
  combo?: number;
}

export interface StepBannerInfo {
  stepTag: string;
  instruction: string;
  onOpenGuide?: () => void;
}

export interface ReactiveFeedbackInfo {
  mood: 'danger' | 'success' | 'alert';
  text: string;
}

export interface MissionStageLayoutProps {
  stage: React.ReactNode;
  bossHud?: BossHudInfo;
  combatCue?: CombatCue | null;
  feedbackBar?: ReactiveFeedbackInfo | null;
  stepBanner?: StepBannerInfo;
  traceFrames: TraceFrame[];
  stepIdx: number;
  onStepChange: (nextIndex: number) => void;
  autoPlaySeq: number;
  stdout: string;
  lang: Lang;
  defaultTraceCollapsed?: boolean;
  children: React.ReactNode;
}

export const MissionStageLayout: React.FC<MissionStageLayoutProps> = ({
  stage,
  bossHud,
  combatCue = null,
  feedbackBar = null,
  stepBanner,
  traceFrames,
  stepIdx,
  onStepChange,
  autoPlaySeq,
  stdout,
  lang,
  defaultTraceCollapsed = false,
  children,
}) => {
  const [activeCue, setActiveCue] = useState<CombatCue | null>(null);

  useEffect(() => {
    if (!combatCue) return;
    setActiveCue(combatCue);
    const tid = window.setTimeout(() => {
      setActiveCue((cur) => (cur?.seq === combatCue.seq ? null : cur));
    }, 850);
    return () => window.clearTimeout(tid);
  }, [combatCue]);

  const cueFrameClass = activeCue ? `arena-cue-${activeCue.kind}` : '';
  const bossHp = bossHud?.hp;
  const combo = bossHud?.combo ?? 0;

  return (
    <main className="mission-shell">
      <div className="mission-arena-col">
        <div className={`arena-frame ${bossHud ? 'arena-has-boss' : ''} ${cueFrameClass}`}>
          <div className="arena-stage-wrap">
            {stage}
            {bossHud && (
              <div className="arena-boss-hud" aria-label="Boss shields and health">
                <span className="boss-hud-name">{bossHud.name}</span>
                {combo >= 2 && (
                  <span className="boss-combo-pill mono" aria-label={`Combo ${combo}`}>
                    ×{combo}
                  </span>
                )}
                {bossHp !== undefined && (
                  <div className="boss-hp-wrap" title={`HP ${Math.round(bossHp)}%`}>
                    <div className="boss-hp-track">
                      <div
                        className={`boss-hp-fill ${bossHp <= 0 ? 'ko' : bossHp <= 40 ? 'low' : ''}`}
                        style={{ transform: `scaleX(${Math.max(0, Math.min(100, bossHp)) / 100})` }}
                      />
                    </div>
                    <span className="boss-hp-num mono">{Math.round(Math.max(0, bossHp))}%</span>
                  </div>
                )}
                <div className="shield-pips">
                  {Array.from({ length: bossHud.shields }).map((_, i) => (
                    <div
                      key={i}
                      className={`shield-pip ${i < bossHud.broken ? 'broken' : ''}`}
                    />
                  ))}
                </div>
              </div>
            )}

            {activeCue && (
              <div
                key={activeCue.seq}
                className={`arena-float-callout mono ${activeCue.kind}`}
                aria-hidden="true"
              >
                {activeCue.label}
              </div>
            )}
          </div>
        </div>

        {feedbackBar && (
          <div className={`reactive-feedback-bar ${feedbackBar.mood}`} role="status">
            <span className="reactive-badge mono">MIRA</span>
            <span>{feedbackBar.text}</span>
          </div>
        )}

        <TraceInspector
          frames={traceFrames}
          stepIndex={stepIdx}
          onStepChange={onStepChange}
          stdout={stdout}
          lang={lang}
          autoPlayTrigger={autoPlaySeq}
          defaultCollapsed={defaultTraceCollapsed}
        />
      </div>

      <section className="mission-deck-col" aria-label="Mission controls">
        <div className="action-deck">
          {stepBanner && (
            <div className="step-beacon">
              <div className="step-beacon-main">
                <span className="step-dot" aria-hidden="true" />
                <div className="step-beacon-copy">
                  <span className="step-beacon-tag mono">{stepBanner.stepTag}</span>
                  <span className="step-beacon-text">{stepBanner.instruction}</span>
                </div>
              </div>
              {stepBanner.onOpenGuide && (
                <button
                  type="button"
                  className="step-guide-btn"
                  onClick={stepBanner.onOpenGuide}
                  aria-label={lang === 'zh-Hant' ? '查看目前步驟說明' : 'Show step guide'}
                  title={lang === 'zh-Hant' ? '查看本關說明' : 'Mission Briefing'}
                >
                  <HelpCircle size={14} />
                </button>
              )}
            </div>
          )}
          {children}
        </div>
      </section>
    </main>
  );
};
