import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  LayoutDashboard,
  Lock,
  MonitorPlay,
  QrCode,
  Radio,
  Send,
  Sparkles,
  Trophy,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { buildJoinUrl, ChaosPayload, StudentSnapshot, TransportStatus } from '../../engine/classroom/types';
import { Lang, t } from '../../engine/i18n/text';
import { PhaseId } from '../../game/types';
import { ShowcaseGallery } from './ShowcaseGallery';
import { StudentSpotlight } from './StudentSpotlight';
import { TeacherDashboard } from './TeacherDashboard';

export type TeacherTab = 'dashboard' | 'projector' | 'spotlight' | 'gallery';

export interface TeacherStudioProps {
  roomCode: string;
  transportStatus: TransportStatus;
  students: StudentSnapshot[];
  selectedStudentId: string | null;
  onSelectStudent: (id: string) => void;
  locked: boolean;
  onToggleLock: (nextLocked: boolean) => void;
  onSendJump: (chapterId: number | null, phase?: PhaseId) => void;
  onSendChaos: (payload: ChaosPayload) => void;
  onClearOffline: () => void;
  onNewRoom: () => void;
  onExitTeacherMode: () => void;
  lang: Lang;
  onToggleLang: () => void;
  muted: boolean;
  onToggleMute: () => void;
  activeChapterId: number | null;
  activePhase: PhaseId;
  onProjectorNavigate: (chapterId: number | null, phase?: PhaseId) => void;
  projectorContent: React.ReactNode;
}

export const TeacherStudio: React.FC<TeacherStudioProps> = ({
  roomCode,
  transportStatus,
  students,
  selectedStudentId,
  onSelectStudent,
  locked,
  onToggleLock,
  onSendJump,
  onSendChaos,
  onClearOffline,
  onNewRoom,
  onExitTeacherMode,
  lang,
  onToggleLang,
  muted,
  onToggleMute,
  activeChapterId,
  activePhase,
  onProjectorNavigate,
  projectorContent,
}) => {
  const [tab, setTab] = useState<TeacherTab>('dashboard');
  const [hideAnswers, setHideAnswers] = useState(false);
  const [dockQrOpen, setDockQrOpen] = useState(false);
  const [dockQrUrl, setDockQrUrl] = useState('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(buildJoinUrl(roomCode), {
      width: 200,
      margin: 2,
      color: { dark: '#08101c', light: '#f4f8ff' },
    })
      .then((url) => {
        if (active) setDockQrUrl(url);
      })
      .catch(() => {
        if (active) setDockQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [roomCode]);

  const onlineCount = students.filter((s) => s.online).length;

  return (
    <div className={`teacher-studio-shell ${tab === 'projector' ? 'projector-mode' : ''}`}>
      <header className="teacher-topbar">
        <div className="teacher-topbar-left">
          <button
            type="button"
            className="hud-btn quiet-util"
            onClick={() => {
              sound.click();
              onExitTeacherMode();
            }}
            title={t({ en: 'Switch back to Student Practice Mode', zh: '切回學生練習介面' }, lang)}
          >
            <ArrowLeft size={14} />
            <span>{t({ en: 'Student View', zh: '學生介面' }, lang)}</span>
          </button>

          <div className="teacher-brand">
            <span className="teacher-badge">TEACHER STUDIO</span>
            <span className="teacher-room-chip">
              <Radio size={12} />
              {roomCode} · {onlineCount}/{students.length}
            </span>
          </div>
        </div>

        <nav className="teacher-tabs" aria-label="Teacher Studio Views">
          <button
            type="button"
            className={`teacher-tab ${tab === 'dashboard' ? 'active' : ''}`}
            onClick={() => {
              sound.click();
              setTab('dashboard');
            }}
          >
            <LayoutDashboard size={14} />
            <span>{t({ en: 'Dashboard', zh: '課堂總覽' }, lang)}</span>
          </button>

          <button
            type="button"
            className={`teacher-tab ${tab === 'projector' ? 'active' : ''}`}
            onClick={() => {
              sound.click();
              setTab('projector');
            }}
          >
            <MonitorPlay size={14} />
            <span>{t({ en: 'Projector', zh: '投影教學' }, lang)}</span>
          </button>

          <button
            type="button"
            className={`teacher-tab ${tab === 'spotlight' ? 'active' : ''}`}
            onClick={() => {
              sound.click();
              setTab('spotlight');
            }}
          >
            <Sparkles size={14} />
            <span>{t({ en: 'Spotlight', zh: '學生投影' }, lang)}</span>
          </button>

          <button
            type="button"
            className={`teacher-tab ${tab === 'gallery' ? 'active' : ''}`}
            onClick={() => {
              sound.click();
              setTab('gallery');
            }}
          >
            <Trophy size={14} />
            <span>{t({ en: 'Demo Day', zh: '期末展示牆' }, lang)}</span>
          </button>
        </nav>

        <div className="teacher-topbar-right">
          {tab === 'projector' && (
            <button
              type="button"
              className={`hud-btn ${hideAnswers ? 'active' : ''}`}
              onClick={() => {
                sound.click();
                setHideAnswers((v) => !v);
              }}
              aria-pressed={hideAnswers}
            >
              {hideAnswers ? <EyeOff size={13} /> : <Eye size={13} />}
              <span>{t({ en: hideAnswers ? 'Hints Blurred' : 'Blur Hints', zh: hideAnswers ? '已遮蔽提示' : '遮蔽解答提示' }, lang)}</span>
            </button>
          )}

          <button
            type="button"
            className="hud-btn hud-lang-btn"
            onClick={() => {
              sound.click();
              onToggleLang();
            }}
          >
            <span>{lang === 'en' ? 'EN / 繁中' : '繁中 / EN'}</span>
          </button>

          <button
            type="button"
            className="hud-btn hud-mute-btn"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
        </div>
      </header>

      <main className="teacher-main">
        {tab === 'dashboard' && (
          <TeacherDashboard
            roomCode={roomCode}
            transportStatus={transportStatus}
            students={students}
            selectedStudentId={selectedStudentId}
            onSelectStudent={onSelectStudent}
            onOpenSpotlight={(id) => {
              onSelectStudent(id);
              setTab('spotlight');
            }}
            onProjectStudentChapter={(chId, ph) => {
              onProjectorNavigate(chId, ph);
              setTab('projector');
            }}
            locked={locked}
            onToggleLock={onToggleLock}
            onSendJump={onSendJump}
            onSendChaos={onSendChaos}
            onClearOffline={onClearOffline}
            onNewRoom={onNewRoom}
            lang={lang}
          />
        )}

        {tab === 'spotlight' && (
          <StudentSpotlight
            students={students}
            selectedStudentId={selectedStudentId}
            onSelectStudent={onSelectStudent}
            lang={lang}
          />
        )}

        {tab === 'gallery' && <ShowcaseGallery lang={lang} />}

        {tab === 'projector' && (
          <div className={`projector-stage-wrap ${hideAnswers ? 'projector-hide-answers' : ''}`}>
            {projectorContent}

            <div className="projector-dock" role="toolbar" aria-label="Projector quick controls">
              <button
                type="button"
                className="dock-btn"
                onClick={() => {
                  sound.click();
                  setDockQrOpen((v) => !v);
                }}
              >
                <QrCode size={14} />
                <span>{roomCode}</span>
              </button>

              {activeChapterId !== null && (
                <button
                  type="button"
                  className="dock-btn"
                  onClick={() => {
                    sound.click();
                    onProjectorNavigate(null);
                  }}
                >
                  <span>{t({ en: 'Hub Map', zh: '回地圖' }, lang)}</span>
                </button>
              )}

              <button
                type="button"
                className="dock-btn primary"
                onClick={() => {
                  sound.click();
                  onSendJump(activeChapterId, activePhase);
                }}
                title={t({ en: 'Sync all connected students to this exact screen', zh: '推送全班同步切換到此畫面' }, lang)}
              >
                <Send size={14} />
                <span>{t({ en: 'Sync Class Here', zh: '同步全班到此頁' }, lang)}</span>
              </button>

              <button
                type="button"
                className={`dock-btn ${locked ? 'danger' : ''}`}
                onClick={() => {
                  sound.click();
                  onToggleLock(!locked);
                }}
              >
                {locked ? <Unlock size={14} /> : <Lock size={14} />}
                <span>{locked ? t({ en: 'Resume', zh: '解鎖' }, lang) : t({ en: 'Pause Class', zh: '暫停學生' }, lang)}</span>
              </button>

              <button
                type="button"
                className="dock-btn"
                onClick={() => {
                  sound.click();
                  setTab('spotlight');
                }}
              >
                <Sparkles size={14} />
                <span>{t({ en: 'Spotlight', zh: '看學生' }, lang)}</span>
              </button>

              <button
                type="button"
                className="dock-btn"
                onClick={() => {
                  sound.click();
                  setTab('dashboard');
                }}
              >
                <LayoutDashboard size={14} />
                <span>{t({ en: 'Exit Projector', zh: '退出投影' }, lang)}</span>
              </button>
            </div>

            {dockQrOpen && (
              <div className="projector-qr-popover">
                <div className="td-qr-code-tag">{roomCode}</div>
                {dockQrUrl && <img src={dockQrUrl} alt={`Room ${roomCode} QR`} className="td-qr-img small" />}
                <p className="td-qr-url">{buildJoinUrl(roomCode)}</p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
