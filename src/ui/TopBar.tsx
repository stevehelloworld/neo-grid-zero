import React from 'react';
import {
  ArrowLeft,
  Check,
  Cpu,
  Globe,
  HelpCircle,
  MonitorPlay,
  Radio,
  Sliders,
  Swords,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { sound } from '../engine/audio/synth';
import { TransportStatus } from '../engine/classroom/types';
import { Lang, t, UI_COPY } from '../engine/i18n/text';
import { CAMPAIGN_CHAPTERS } from '../game/campaignData';
import { ChapterProgress } from '../game/store';
import { PhaseId } from '../game/types';

export interface TopBarProps {
  activeChapterId: number | null;
  activePhase: PhaseId;
  activeProgress: ChapterProgress | null;
  battleComplete: boolean;
  onPhaseChange: (phase: PhaseId) => void;
  lang: Lang;
  onToggleLang: () => void;
  muted: boolean;
  onToggleMute: () => void;
  unlockedChipsCount: number;
  onBackToMap: () => void;
  onOpenChips: () => void;
  onOpenGuide: () => void;
  onToggleGm: () => void;
  joinedRoom?: {
    roomCode: string;
    studentName: string;
    transportStatus: TransportStatus;
  } | null;
  projectorMode?: boolean;
  onOpenJoin?: () => void;
  onEnterTeacherMode?: () => void;
  onOpenCapstone?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeChapterId,
  activePhase,
  activeProgress,
  battleComplete,
  onPhaseChange,
  lang,
  onToggleLang,
  muted,
  onToggleMute,
  unlockedChipsCount,
  onBackToMap,
  onOpenChips,
  onOpenGuide,
  onToggleGm,
  joinedRoom = null,
  projectorMode = false,
  onOpenJoin,
  onEnterTeacherMode,
  onOpenCapstone,
}) => {
  const activeChapter = activeChapterId
    ? CAMPAIGN_CHAPTERS.find((c) => c.id === activeChapterId)
    : null;

  const phases: Array<[PhaseId, { en: string; zh: string }, boolean]> = activeProgress
    ? [
        ['recon', UI_COPY.phaseRecon, true],
        ['breach', UI_COPY.phaseBreach, activeProgress.reconDone],
        ['battle', UI_COPY.phaseBattle, activeProgress.breachCleared],
        ['debrief', UI_COPY.phaseDebrief, battleComplete],
      ]
    : [];

  return (
    <header className={`topbar ${projectorMode ? 'topbar-projector-sub' : ''}`}>
      <div className="topbar-left">
        {activeChapter ? (
          <>
            <button
              type="button"
              className="hud-btn hud-back-btn"
              onClick={() => {
                sound.click();
                onBackToMap();
              }}
              aria-label={t(UI_COPY.backToMap, lang)}
            >
              <ArrowLeft size={14} />
              <span className="hud-label-desktop">{t(UI_COPY.backToMap, lang)}</span>
            </button>
            <div className="topbar-mission-title">
              <span className="topbar-ch-num mono">
                {String(activeChapter.id).padStart(2, '0')}
              </span>
              <span className="topbar-ch-name">{t(activeChapter.title, lang)}</span>
            </div>
          </>
        ) : (
          <button
            type="button"
            className="brand-btn"
            onClick={() => {
              sound.click();
              onBackToMap();
            }}
          >
            <svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path
                d="M4 16L10 6H22L28 16L22 26H10L4 16Z"
                stroke="#00F0FF"
                strokeWidth="2.2"
              />
              <path d="M11 11H20L14 17H21L13 23" stroke="#B8FF3C" strokeWidth="2.4" />
            </svg>
            <span className="brand-title">{t(UI_COPY.brandTitle, lang)}</span>
          </button>
        )}
      </div>

      {activeChapter && (
        <nav className="topbar-steps" aria-label="Mission phases">
          {phases.map(([id, label, unlocked]) => {
            const done = Boolean(activeProgress?.completedPhases.includes(id));
            const current = activePhase === id;
            return (
              <button
                key={id}
                type="button"
                className={`hud-step ${current ? 'current' : ''} ${done ? 'done' : ''}`}
                disabled={!unlocked}
                onClick={() => {
                  sound.click();
                  onPhaseChange(id);
                }}
              >
                {done && <Check size={12} strokeWidth={2.5} />}
                <span>{t(label, lang)}</span>
              </button>
            );
          })}
        </nav>
      )}

      {!projectorMode && (
        <div className="topbar-right">
        <button
          type="button"
          className="hud-btn hud-guide-btn"
          onClick={() => {
            sound.click();
            onOpenGuide();
          }}
          aria-label={lang === 'zh-Hant' ? '任務操作指南' : 'How to play'}
          title={lang === 'zh-Hant' ? '現在該做什麼？' : 'How to play / Current goal'}
        >
          <HelpCircle size={15} />
          <span className="hud-label-desktop">{lang === 'zh-Hant' ? '指南' : 'Guide'}</span>
        </button>

        <button
          type="button"
          className="hud-btn quiet-util"
          onClick={() => {
            sound.click();
            onOpenChips();
          }}
          aria-label="BYTE Chip Bay"
          title="BYTE Chip Bay"
        >
          <Cpu size={14} />
          <span className="mono">{unlockedChipsCount}/15</span>
        </button>

        <button
          type="button"
          className="hud-btn quiet-util"
          onClick={() => {
            sound.click();
            onToggleLang();
          }}
          aria-label="Toggle language"
          title={lang === 'en' ? '切換繁體中文' : 'Switch to English'}
        >
          <Globe size={14} />
          <span>{lang === 'en' ? 'EN / 繁' : '繁 / EN'}</span>
        </button>

        <button
          type="button"
          className="hud-btn hud-icon-only quiet-util"
          onClick={onToggleMute}
          aria-label="Toggle sound effects"
          title={muted ? t(UI_COPY.sfxOff, lang) : t(UI_COPY.sfxOn, lang)}
        >
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </button>

        {!activeChapter && onOpenCapstone && (
          <button
            type="button"
            className="hud-btn hud-capstone-btn"
            onClick={() => {
              sound.click();
              onOpenCapstone();
            }}
            title={t({ en: 'Open Ch.01–07 Flowchart & Mecha Capstone Studio', zh: '開啟期末流程圖與機甲戰術工坊' }, lang)}
          >
            <Swords size={13} />
            <span>{t({ en: 'Capstone', zh: '期末工坊' }, lang)}</span>
          </button>
        )}

        {onOpenJoin && (
          <button
            type="button"
            className={`hud-btn ${
              joinedRoom
                ? `hud-room-pill ${joinedRoom.transportStatus !== 'ready' ? 'sync-warn' : ''}`
                : ''
            }`}
            onClick={() => {
              sound.click();
              onOpenJoin();
            }}
            title={
              joinedRoom
                ? `${joinedRoom.roomCode} · ${joinedRoom.studentName} (${joinedRoom.transportStatus})`
                : t({ en: 'Join Teacher Classroom', zh: '輸入代碼加入老師課堂' }, lang)
            }
          >
            {joinedRoom ? <Radio size={13} /> : <Users size={13} />}
            <span>
              {joinedRoom
                ? `${joinedRoom.roomCode} · ${joinedRoom.studentName}${
                    joinedRoom.transportStatus === 'ready'
                      ? ''
                      : joinedRoom.transportStatus === 'connecting'
                        ? lang === 'zh-Hant' ? ' · 連線中' : ' · Syncing'
                        : lang === 'zh-Hant' ? ' · 重連中' : ' · Retrying'
                  }`
                : t({ en: 'Join Class', zh: '加入課堂' }, lang)}
            </span>
          </button>
        )}

        {!joinedRoom && onEnterTeacherMode && (
          <button
            type="button"
            className="hud-btn hud-teacher-btn"
            onClick={() => {
              sound.click();
              onEnterTeacherMode();
            }}
            title={t({ en: 'Open Teacher Studio & Projector', zh: '開啟老師控制台與投影模式' }, lang)}
          >
            <MonitorPlay size={13} />
            <span>{t({ en: 'Teacher', zh: '老師模式' }, lang)}</span>
          </button>
        )}

        {!joinedRoom && (
          <button
            type="button"
            className="hud-btn hud-gm-btn quiet-util"
            onClick={() => {
              sound.click();
              onToggleGm();
            }}
            title="Teacher GM Console (Shift+G)"
            aria-label="Teacher GM Console"
          >
            <Sliders size={13} />
            <span>{t(UI_COPY.gmConsole, lang)}</span>
          </button>
        )}
        </div>
      )}
    </header>
  );
};
