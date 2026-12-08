import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Lock,
  MonitorPlay,
  QrCode,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  Zap,
} from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import {
  buildJoinUrl,
  ChaosPayload,
  exportRosterCsv,
  StudentSnapshot,
  summarizeStudentChapter,
  TransportStatus,
} from '../../engine/classroom/types';
import { Lang, t } from '../../engine/i18n/text';
import { CAMPAIGN_CHAPTERS } from '../../game/campaignData';
import { PhaseId } from '../../game/types';

export interface TeacherDashboardProps {
  roomCode: string;
  transportStatus: TransportStatus;
  students: StudentSnapshot[];
  selectedStudentId: string | null;
  onSelectStudent: (id: string) => void;
  onOpenSpotlight: (id: string) => void;
  onProjectStudentChapter: (chapterId: number | null, phase?: PhaseId) => void;
  locked: boolean;
  onToggleLock: (nextLocked: boolean) => void;
  onSendJump: (chapterId: number | null, phase?: PhaseId) => void;
  onSendChaos: (payload: ChaosPayload) => void;
  onClearOffline: () => void;
  onNewRoom: () => void;
  lang: Lang;
}

const CHAOS_PRESETS: Array<{ label: { en: string; zh: string }; chapterId: number; payload: ChaosPayload }> = [
  {
    chapterId: 1,
    label: { en: 'Ch.01 Reactor (180/75 → 220/95)', zh: 'Ch.01 反應爐干擾 (180/75 → 220/95)' },
    payload: {
      kind: 'reactor',
      wave: {
        initEnergy: 180,
        initUsed: 75,
        updEnergy: 220,
        updUsed: 95,
        label: { en: 'Class Chaos (180/75 → 220/95)', zh: '全班干擾波 (180/75 → 220/95)' },
      },
    },
  },
  {
    chapterId: 2,
    label: { en: 'Ch.02 Titan Ledger (8400¢ / 5 crew)', zh: 'Ch.02 泰坦帳務干擾 (8400 分 / 5 人)' },
    payload: {
      kind: 'market',
      wave: {
        subtotalCents: 8400,
        crewSize: 5,
        taxRate: 0.08,
        discountRate: 0.05,
        label: { en: 'Class Chaos (8400¢ / 5 crew)', zh: '全班干擾波 (8400 分 / 5 人)' },
      },
    },
  },
  {
    chapterId: 3,
    label: { en: 'Ch.03 Route Suffix ("core-99")', zh: 'Ch.03 航道字串 ("core-99")' },
    payload: { kind: 'route', route: 'core-99' },
  },
  {
    chapterId: 4,
    label: { en: 'Ch.04 Sky-Gate Drone (15, trained, mentor)', zh: 'Ch.04 無人機 (age 15, trained, mentor)' },
    payload: {
      kind: 'drone',
      drone: {
        id: 'class-gm',
        callsign: 'GM-CADET',
        age: 15,
        trained: true,
        mentor: true,
        expected: 'PRACTICE',
      },
    },
  },
  {
    chapterId: 5,
    label: { en: 'Ch.05 Surge Tower (5, +4, target 20)', zh: 'Ch.05 電力電塔 (5, +4, 目標 20)' },
    payload: { kind: 'surge', spec: { start: 5, gain: 4, target: 20 } },
  },
  {
    chapterId: 6,
    label: { en: 'Ch.06 Scanner ("XOOOOXOO")', zh: 'Ch.06 連續掃描 ("XOOOOXOO")' },
    payload: { kind: 'scanner', stream: 'XOOOOXOO' },
  },
  {
    chapterId: 7,
    label: { en: 'Ch.07 Radar Grid (6 rows)', zh: 'Ch.07 雷達陣列 (6 列)' },
    payload: { kind: 'radar', rows: 6 },
  },
  {
    chapterId: 8,
    label: { en: 'Ch.08 VaultUnit (80, drain 35)', zh: 'Ch.08 金庫機甲 (80, 扣 35)' },
    payload: { kind: 'vault', spec: { id: 'V9', startEnergy: 80, drainAmount: 35 } },
  },
  {
    chapterId: 9,
    label: { en: 'Ch.09 Squadron Tie (110 vs 110)', zh: 'Ch.09 雙機平手測資 (110 vs 110)' },
    payload: { kind: 'squadron', pair: { aName: 'Titan', aPower: 110, bName: 'Nova', bPower: 110 } },
  },
];

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  roomCode,
  transportStatus,
  students,
  selectedStudentId,
  onSelectStudent,
  onOpenSpotlight,
  onProjectStudentChapter,
  locked,
  onToggleLock,
  onSendJump,
  onSendChaos,
  onClearOffline,
  onNewRoom,
  lang,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'online' | 'stuck'>('all');
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [jumpChapterId, setJumpChapterId] = useState<number>(1);
  const [jumpPhase, setJumpPhase] = useState<PhaseId>('recon');
  const [chaosIdx, setChaosIdx] = useState<number>(3);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const joinUrl = useMemo(() => buildJoinUrl(roomCode), [roomCode]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#08101c', light: '#f4f8ff' },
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
  }, [joinUrl]);

  useEffect(() => {
    if (!qrOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQrOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [qrOpen]);

  const playableChapters = useMemo(
    () => CAMPAIGN_CHAPTERS.filter((c) => c.playable),
    [],
  );

  const stats = useMemo(() => {
    const online = students.filter((s) => s.online).length;
    let stuck = 0;
    let clearedSum = 0;
    for (const st of students) {
      let hasStuck = false;
      for (const ch of playableChapters) {
        const sum = summarizeStudentChapter(st, ch.id);
        if (sum.cleared) clearedSum++;
        if (sum.state === 'stuck') hasStuck = true;
      }
      if (hasStuck) stuck++;
    }
    return {
      online,
      total: students.length,
      stuck,
      avgCleared: students.length > 0 ? (clearedSum / students.length).toFixed(1) : '0.0',
    };
  }, [students, playableChapters]);

  const filteredStudents = useMemo(() => {
    return students.filter((st) => {
      if (filterMode === 'online') return st.online;
      if (filterMode === 'stuck') {
        return playableChapters.some((ch) => summarizeStudentChapter(st, ch.id).state === 'stuck');
      }
      return true;
    });
  }, [students, filterMode, playableChapters]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.studentId === selectedStudentId) ?? filteredStudents[0] ?? null,
    [students, selectedStudentId, filteredStudents],
  );

  const flashNotice = (msg: string) => {
    setActionNotice(msg);
    window.setTimeout(() => {
      setActionNotice((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      sound.click();
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      flashNotice(joinUrl);
    }
  };

  const handleExportCsv = () => {
    sound.click();
    const csv = exportRosterCsv(students);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `neo-grid-room-${roomCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getFirstSnippetPreview = (st: StudentSnapshot): { chapterId: number; code: string } | null => {
    if (st.activeChapterId) {
      const drafts = st.campaignState.chapters[st.activeChapterId]?.codeDrafts ?? {};
      const first = Object.values(drafts).find((v) => v.trim().length > 0);
      if (first) return { chapterId: st.activeChapterId, code: first };
    }
    for (const ch of playableChapters) {
      const drafts = st.campaignState.chapters[ch.id]?.codeDrafts ?? {};
      const first = Object.values(drafts).find((v) => v.trim().length > 0);
      if (first) return { chapterId: ch.id, code: first };
    }
    return null;
  };

  const selectedPreview = selectedStudent ? getFirstSnippetPreview(selectedStudent) : null;

  return (
    <div className="td-shell">
      {/* Room Banner + QR + Stats */}
      <section className="td-banner">
        <div className="td-room-card">
          <div className="td-room-code-wrap">
            <span className="td-room-eyebrow">
              {t({ en: 'CLASSROOM FREQUENCY', zh: '課堂連線代碼' }, lang)}
            </span>
            <div className="td-room-code-row">
              <strong className="td-room-code" data-testid="teacher-room-code">{roomCode}</strong>
              <span className={`td-transport-pill ${transportStatus}`}>
                <Radio size={12} />
                {transportStatus === 'ready'
                  ? t({ en: 'P2P + Tab Live', zh: '跨裝置 P2P 已就緒' }, lang)
                  : transportStatus === 'reconnecting'
                    ? t({ en: 'Reconnecting…', zh: '雲端連線恢復中…' }, lang)
                    : transportStatus === 'local-only'
                      ? t({ en: 'Local Tab Sync', zh: '本機多分頁同步' }, lang)
                      : t({ en: 'Connecting…', zh: '連線建立中…' }, lang)}
              </span>
            </div>
          </div>

          <div className="td-room-actions">
            <button
              type="button"
              className="td-btn"
              onClick={() => {
                sound.click();
                setQrOpen((v) => !v);
              }}
            >
              <QrCode size={14} />
              <span>{t({ en: 'Show QR', zh: '顯示 QR Code' }, lang)}</span>
            </button>

            <button type="button" className="td-btn" onClick={handleCopyLink}>
              {copiedLink ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedLink ? t({ en: 'Copied Link', zh: '已複製連結' }, lang) : t({ en: 'Copy Student Link', zh: '複製學生連結' }, lang)}</span>
            </button>

            <a
              className="td-btn"
              href={joinUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => sound.click()}
            >
              <ExternalLink size={14} />
              <span>{t({ en: 'Open Student Tab', zh: '開啟學生測試分頁' }, lang)}</span>
            </a>

            <button
              type="button"
              className="td-btn subtle"
              onClick={() => {
                sound.click();
                onNewRoom();
              }}
              title={t({ en: 'Generate new Room Code', zh: '產生新的教室代碼' }, lang)}
            >
              <RefreshCw size={14} />
              <span>{t({ en: 'New Code', zh: '重設代碼' }, lang)}</span>
            </button>
          </div>
        </div>

        <div className="td-stats-grid">
          <button
            type="button"
            className={`td-stat-card ${filterMode === 'online' ? 'active' : ''}`}
            onClick={() => {
              sound.click();
              setFilterMode((m) => (m === 'online' ? 'all' : 'online'));
            }}
          >
            <span className="td-stat-label">
              <Users size={13} />
              {t({ en: 'Online Pilots', zh: '在線學生' }, lang)}
            </span>
            <strong className="td-stat-value">
              {stats.online} / {stats.total}
            </strong>
          </button>

          <button
            type="button"
            className={`td-stat-card alert ${filterMode === 'stuck' ? 'active' : ''}`}
            onClick={() => {
              sound.click();
              setFilterMode((m) => (m === 'stuck' ? 'all' : 'stuck'));
            }}
          >
            <span className="td-stat-label">
              <AlertTriangle size={13} />
              {t({ en: 'Stuck Alerts', zh: '卡關警報' }, lang)}
            </span>
            <strong className="td-stat-value">{stats.stuck}</strong>
          </button>

          <div className="td-stat-card">
            <span className="td-stat-label">
              {t({ en: 'Avg Sectors Cleared', zh: '平均通關章節' }, lang)}
            </span>
            <strong className="td-stat-value">{stats.avgCleared} / {playableChapters.length}</strong>
          </div>
        </div>
      </section>

      {qrOpen && (
        <div className="modal-backdrop" onClick={() => setQrOpen(false)}>
          <div className="td-qr-modal" onClick={(e) => e.stopPropagation()}>
            <h3>{t({ en: 'Scan to Join Classroom', zh: '掃描或輸入代碼加入課堂' }, lang)}</h3>
            <div className="td-qr-code-tag">{roomCode}</div>
            {qrDataUrl && <img src={qrDataUrl} alt={`QR code for room ${roomCode}`} className="td-qr-img" />}
            <p className="td-qr-url">{joinUrl}</p>
            <div className="td-qr-actions">
              <button type="button" className="td-btn primary" onClick={handleCopyLink}>
                {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedLink ? t({ en: 'Copied', zh: '已複製' }, lang) : t({ en: 'Copy URL', zh: '複製網址' }, lang)}</span>
              </button>
              <button type="button" className="td-btn" onClick={() => setQrOpen(false)}>
                {t({ en: 'Close', zh: '關閉' }, lang)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remote Class Controls */}
      <section className="td-controls-panel" aria-label="Remote Classroom Controls">
        <div className="td-control-group">
          <span className="td-control-label">{t({ en: 'Remote Sync Jump', zh: '統一切換全班關卡' }, lang)}</span>
          <div className="td-control-row">
            <select
              value={jumpChapterId}
              onChange={(e) => setJumpChapterId(Number(e.target.value))}
              aria-label="Target chapter for class jump"
            >
              {playableChapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.code} · {t(ch.title, lang)}
                </option>
              ))}
            </select>
            <select
              value={jumpPhase}
              onChange={(e) => setJumpPhase(e.target.value as PhaseId)}
              aria-label="Target phase for class jump"
            >
              <option value="recon">1 · {t({ en: 'Recon', zh: '偵察' }, lang)}</option>
              <option value="breach">2 · {t({ en: 'Breach', zh: '破解' }, lang)}</option>
              <option value="battle">3 · {t({ en: 'Battle', zh: '實戰' }, lang)}</option>
              <option value="debrief">4 · {t({ en: 'Debrief', zh: '複盤' }, lang)}</option>
            </select>
            <button
              type="button"
              className="td-btn primary"
              onClick={() => {
                sound.click();
                onSendJump(jumpChapterId, jumpPhase);
                flashNotice(
                  t(
                    {
                      en: `Synced class to Ch.0${jumpChapterId} (${jumpPhase})`,
                      zh: `已推送全班切換至 Ch.0${jumpChapterId} (${jumpPhase})`,
                    },
                    lang,
                  ),
                );
              }}
            >
              <Send size={13} />
              <span>{t({ en: 'Jump All Students', zh: '推送給全班' }, lang)}</span>
            </button>
          </div>
        </div>

        <div className="td-control-group">
          <span className="td-control-label">{t({ en: 'Broadcast Chaos Test', zh: '派發干擾測資' }, lang)}</span>
          <div className="td-control-row">
            <select
              value={chaosIdx}
              onChange={(e) => setChaosIdx(Number(e.target.value))}
              aria-label="Select chaos test preset"
            >
              {CHAOS_PRESETS.map((preset, i) => (
                <option key={preset.chapterId} value={i}>
                  {t(preset.label, lang)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="td-btn warn"
              onClick={() => {
                sound.hitError();
                const chosen = CHAOS_PRESETS[chaosIdx] ?? CHAOS_PRESETS[0];
                const chosenText = t(chosen.label, lang);
                onSendChaos(chosen.payload);
                flashNotice(
                  t(
                    {
                      en: `Broadcasted ${chosenText} to class`,
                      zh: `已派發 ${chosenText} 給全班`,
                    },
                    lang,
                  ),
                );
              }}
            >
              <Zap size={13} />
              <span>{t({ en: 'Send Chaos', zh: '派發測資' }, lang)}</span>
            </button>
          </div>
        </div>

        <div className="td-control-group">
          <span className="td-control-label">{t({ en: 'Attention Lock', zh: '螢幕鎖定控制' }, lang)}</span>
          <button
            type="button"
            className={`td-btn ${locked ? 'danger active' : ''}`}
            onClick={() => {
              sound.click();
              onToggleLock(!locked);
            }}
            aria-pressed={locked}
          >
            {locked ? <Unlock size={14} /> : <Lock size={14} />}
            <span>
              {locked
                ? t({ en: 'Unlock Student Screens', zh: '解除全班鎖定' }, lang)
                : t({ en: 'Freeze: Eyes on Projector', zh: '暫停學生操作（看投影）' }, lang)}
            </span>
          </button>
        </div>
      </section>

      {actionNotice && (
        <div className="td-toast" role="status">
          {actionNotice}
        </div>
      )}

      {/* Main Matrix + Detail Split */}
      <div className={`td-workspace ${selectedStudent ? '' : 'single-col'}`}>
        <section className="td-matrix-card" aria-label="Student Progress Matrix">
          <div className="td-matrix-head">
            <div className="td-filter-tabs" role="tablist">
              {(['all', 'online', 'stuck'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={filterMode === mode}
                  className={`td-filter-pill ${filterMode === mode ? 'active' : ''}`}
                  onClick={() => {
                    sound.click();
                    setFilterMode(mode);
                  }}
                >
                  {mode === 'all'
                    ? `${t({ en: 'All', zh: '全部' }, lang)} (${students.length})`
                    : mode === 'online'
                      ? `${t({ en: 'Online', zh: '在線' }, lang)} (${stats.online})`
                      : `${t({ en: 'Needs Help !', zh: '卡關求助 !' }, lang)} (${stats.stuck})`}
                </button>
              ))}
            </div>

            <div className="td-matrix-tools">
              <button
                type="button"
                className="td-btn subtle"
                disabled={students.length === 0}
                onClick={handleExportCsv}
              >
                <Download size={13} />
                <span>CSV</span>
              </button>
              <button
                type="button"
                className="td-btn subtle"
                disabled={students.every((s) => s.online)}
                onClick={() => {
                  sound.click();
                  onClearOffline();
                }}
              >
                <Trash2 size={13} />
                <span>{t({ en: 'Clear Offline', zh: '清除離線' }, lang)}</span>
              </button>
            </div>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="td-empty-matrix">
              <Users size={24} />
              <h4>
                {students.length === 0
                  ? t({ en: 'Waiting for pilots to join Room ', zh: '等待學生輸入代碼加入房間 ' }, lang) + roomCode
                  : t({ en: 'No students match this filter', zh: '目前篩選條件下沒有學生' }, lang)}
              </h4>
              <p>
                {t(
                  {
                    en: 'Ask students to open the Join modal and enter the Room Code, or click Open Student Tab above to test live dual-tab sync immediately.',
                    zh: '請學生點擊右上角「加入課堂」輸入房間代碼，或直接點上方開啟學生測試分頁按鈕立即雙開實測！',
                  },
                  lang,
                )}
              </p>
            </div>
          ) : (
            <div className="td-table-scroll">
              <table className="td-matrix-table">
                <thead>
                  <tr>
                    <th>{t({ en: 'Pilot', zh: '學生' }, lang)}</th>
                    <th>{t({ en: 'Active', zh: '目前位置' }, lang)}</th>
                    {playableChapters.map((ch) => (
                      <th key={ch.id} title={t(ch.title, lang)}>
                        0{ch.id}
                      </th>
                    ))}
                    <th>{t({ en: 'Err', zh: '誤' }, lang)}</th>
                    <th>{t({ en: 'Chips', zh: '晶片' }, lang)}</th>
                    <th>{t({ en: 'Action', zh: '操作' }, lang)}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((st) => {
                    const isSelected = selectedStudent?.studentId === st.studentId;
                    const totalErrors = playableChapters.reduce(
                      (acc, ch) => {
                        const c = st.campaignState.chapters[ch.id];
                        return acc + (c?.breachMistakes ?? 0) + (c?.battleMistakes ?? 0);
                      },
                      0,
                    );
                    return (
                      <tr
                        key={st.studentId}
                        className={`${isSelected ? 'selected' : ''} ${st.online ? '' : 'offline'}`}
                        onClick={() => {
                          sound.click();
                          onSelectStudent(st.studentId);
                        }}
                      >
                        <td className="td-name-cell">
                          <span className={`td-dot ${st.online ? 'on' : 'off'}`} />
                          <strong>{st.name}</strong>
                        </td>
                        <td className="td-active-cell">
                          {st.activeChapterId ? `0${st.activeChapterId}·${st.activePhase[0].toUpperCase()}` : 'Hub'}
                        </td>
                        {playableChapters.map((ch) => {
                          const sum = summarizeStudentChapter(st, ch.id);
                          const label =
                            sum.state === 'cleared'
                              ? sum.rank ?? '✓'
                              : sum.state === 'stuck'
                                ? '!'
                                : sum.state === 'battle'
                                  ? '⚔'
                                  : sum.state === 'breach'
                                    ? 'B'
                                    : sum.state === 'recon'
                                      ? 'R'
                                      : '—';
                          return (
                            <td key={ch.id}>
                              <span
                                className={`td-cell-badge ${sum.state}`}
                                title={`${ch.code}: ${sum.state}${sum.mistakes > 0 ? ` (${sum.mistakes} errors)` : ''}`}
                              >
                                {label}
                              </span>
                            </td>
                          );
                        })}
                        <td className="td-num-cell">{totalErrors}</td>
                        <td className="td-num-cell">{st.campaignState.unlockedChips.length}/{playableChapters.length}</td>
                        <td>
                          <button
                            type="button"
                            className="td-mini-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              sound.click();
                              onOpenSpotlight(st.studentId);
                            }}
                          >
                            <Sparkles size={12} />
                            <span>{t({ en: 'Spotlight', zh: '投影' }, lang)}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Selected Student Detail Card */}
        {selectedStudent && (
          <aside className="td-detail-card" aria-label="Selected Student Details">
            <div className="td-detail-head">
              <div>
                <span className="td-detail-eyebrow">
                  {selectedStudent.online
                    ? t({ en: 'ONLINE PILOT', zh: '在線學生' }, lang)
                    : t({ en: 'OFFLINE SNAPSHOT', zh: '離線紀錄' }, lang)}
                </span>
                <h3>{selectedStudent.name}</h3>
              </div>
              <span className="td-detail-location">
                {selectedStudent.activeChapterId
                  ? `Ch.0${selectedStudent.activeChapterId} · ${selectedStudent.activePhase}`
                  : t({ en: 'Command Map', zh: '指揮地圖' }, lang)}
              </span>
            </div>

            <div className="td-detail-actions">
              <button
                type="button"
                className="td-btn primary"
                onClick={() => {
                  sound.click();
                  onOpenSpotlight(selectedStudent.studentId);
                }}
              >
                <Sparkles size={14} />
                <span>{t({ en: 'Inspect & Trace Code', zh: '投影並測試程式碼' }, lang)}</span>
              </button>

              {selectedStudent.activeChapterId && (
                <button
                  type="button"
                  className="td-btn"
                  onClick={() => {
                    sound.click();
                    onProjectStudentChapter(selectedStudent.activeChapterId, selectedStudent.activePhase);
                  }}
                >
                  <MonitorPlay size={14} />
                  <span>{t({ en: 'Open Sector on Projector', zh: '用投影幕開啟同關卡' }, lang)}</span>
                </button>
              )}
            </div>

            <div className="td-detail-preview">
              <div className="td-preview-head">
                <span>
                  {selectedPreview
                    ? `${t({ en: 'Latest Draft', zh: '最新草稿' }, lang)} · Ch.0${selectedPreview.chapterId}`
                    : t({ en: 'No code edits yet', zh: '尚未編輯程式碼' }, lang)}
                </span>
              </div>
              <pre className="td-preview-code">
                {selectedPreview
                  ? selectedPreview.code
                  : t(
                      {
                        en: '// Waiting for student to write Java code in Battle phase…',
                        zh: '// 等待學生進入實戰階段撰寫 Java 程式碼…',
                      },
                      lang,
                    )}
              </pre>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
