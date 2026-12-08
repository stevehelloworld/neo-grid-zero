import React, { useEffect, useState } from 'react';
import { LogOut, Radio, RefreshCw, UserCheck, X } from 'lucide-react';
import { sound } from '../engine/audio/synth';
import { normalizeRoomCode, TransportStatus } from '../engine/classroom/types';
import { Lang, t } from '../engine/i18n/text';

export interface JoinClassModalProps {
  open: boolean;
  initialRoomCode: string;
  initialName: string;
  activeSession: {
    roomCode: string;
    name: string;
    transportStatus: TransportStatus;
  } | null;
  lang: Lang;
  onJoin: (roomCode: string, studentName: string) => void;
  onLeave: () => void;
  onReconnect?: () => void;
  onClose: () => void;
}

export const JoinClassModal: React.FC<JoinClassModalProps> = ({
  open,
  initialRoomCode,
  initialName,
  activeSession,
  lang,
  onJoin,
  onLeave,
  onReconnect,
  onClose,
}) => {
  const [roomInput, setRoomInput] = useState(() => normalizeRoomCode(initialRoomCode));
  const [nameInput, setNameInput] = useState(() => initialName);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRoomInput(normalizeRoomCode(activeSession?.roomCode || initialRoomCode));
      setNameInput(activeSession?.name || initialName);
      setError(null);
    }
  }, [open, initialRoomCode, initialName, activeSession]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeRoomCode(roomInput);
    const trimmedName = nameInput.trim();
    if (code.length < 4) {
      setError(
        t(
          {
            en: 'Please enter a valid 4-character Room Code.',
            zh: '請輸入有效的 4 碼教室代碼。',
          },
          lang,
        ),
      );
      return;
    }
    if (!trimmedName) {
      setError(
        t(
          {
            en: 'Please enter your name or callsign.',
            zh: '請輸入你的姓名或代號。',
          },
          lang,
        ),
      );
      return;
    }
    sound.click();
    onJoin(code, trimmedName);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="join-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="join-modal-head">
          <div>
            <span className="join-eyebrow">
              {t({ en: 'CLASSROOM LINK', zh: '連線加入課堂' }, lang)}
            </span>
            <h2 id="join-modal-title">
              {activeSession
                ? t({ en: 'Connected to Classroom', zh: '已連線至課堂' }, lang)
                : t({ en: 'Join Teacher Room', zh: '加入老師教室' }, lang)}
            </h2>
          </div>
          <button
            type="button"
            className="join-close-btn"
            onClick={onClose}
            aria-label={t({ en: 'Close', zh: '關閉' }, lang)}
          >
            <X size={16} />
          </button>
        </div>

        {activeSession && (
          <div className={`join-status-box ${activeSession.transportStatus === 'ready' ? 'ready' : 'warn'}`}>
            <Radio size={15} />
            <div className="join-status-copy">
              <strong>
                {activeSession.roomCode} · {activeSession.name}
              </strong>
              <span>
                {activeSession.transportStatus === 'ready'
                  ? t({ en: 'Connected to Teacher (Live Sync)', zh: '已連上老師（即時同步中）' }, lang)
                  : activeSession.transportStatus === 'connecting'
                    ? t({ en: 'Connecting to teacher room…', zh: '正在與老師教室建立連線…' }, lang)
                    : t(
                        {
                          en: 'Waiting for teacher response, auto-reconnecting…',
                          zh: '尚未收到老師回應，自動重連中（請確認房號與老師端已開啟）',
                        },
                        lang,
                      )}
              </span>
            </div>
            {activeSession.transportStatus !== 'ready' && onReconnect && (
              <button
                type="button"
                className="join-retry-btn"
                onClick={() => {
                  sound.click();
                  onReconnect();
                }}
              >
                <RefreshCw size={12} />
                <span>{t({ en: 'Retry', zh: '立即重連' }, lang)}</span>
              </button>
            )}
          </div>
        )}

        <form className="join-form" onSubmit={handleSubmit}>
          <label className="join-field">
            <span>{t({ en: 'Room Code', zh: '教室代碼' }, lang)}</span>
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(normalizeRoomCode(e.target.value))}
              placeholder="e.g. K9XP"
              maxLength={8}
              autoFocus={!roomInput}
            />
          </label>

          <label className="join-field">
            <span>{t({ en: 'Your Name / Callsign', zh: '你的名字 / 代號' }, lang)}</span>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={t({ en: 'e.g. Alex', zh: '例如：Alex 或 王小明' }, lang)}
              maxLength={24}
              autoFocus={Boolean(roomInput)}
            />
          </label>

          {error && <p className="join-error">{error}</p>}

          <div className="join-actions">
            {activeSession && (
              <button
                type="button"
                className="join-btn danger"
                onClick={() => {
                  sound.click();
                  onLeave();
                }}
              >
                <LogOut size={14} />
                <span>{t({ en: 'Leave Room', zh: '離開教室' }, lang)}</span>
              </button>
            )}

            <button type="submit" className="join-btn primary">
              <UserCheck size={14} />
              <span>
                {activeSession
                  ? t({ en: 'Update & Rejoin', zh: '更新資料並重連' }, lang)
                  : t({ en: 'Join Classroom', zh: '加入教室' }, lang)}
              </span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
