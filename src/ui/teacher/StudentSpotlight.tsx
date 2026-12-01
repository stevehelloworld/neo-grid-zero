import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Check, Eye, EyeOff, Play, RefreshCw, Sparkles, UserCheck } from 'lucide-react';
import { sound } from '../../engine/audio/synth';
import { StudentSnapshot } from '../../engine/classroom/types';
import { Lang, t } from '../../engine/i18n/text';
import { CAMPAIGN_CHAPTERS } from '../../game/campaignData';
import { getChapterEncounters, runSpotlightDraft, SpotlightRunOutput } from '../../game/evaluateDraft';
import { CodeTerminal } from '../CodeTerminal';
import { TraceInspector } from '../TraceInspector';

export interface StudentSpotlightProps {
  students: StudentSnapshot[];
  selectedStudentId: string | null;
  onSelectStudent: (id: string) => void;
  lang: Lang;
}

export const StudentSpotlight: React.FC<StudentSpotlightProps> = ({
  students,
  selectedStudentId,
  onSelectStudent,
  lang,
}) => {
  const [revealNames, setRevealNames] = useState(false);
  const selectedIndex = Math.max(
    0,
    students.findIndex((s) => s.studentId === selectedStudentId),
  );
  const student = students[selectedIndex] ?? null;

  const [chapterId, setChapterId] = useState<number>(() => student?.activeChapterId ?? 1);
  const encounters = useMemo(() => getChapterEncounters(chapterId), [chapterId]);
  const [encounterKey, setEncounterKey] = useState<string>(() => encounters[0].key);

  const [followLive, setFollowLive] = useState(true);
  const [localCode, setLocalCode] = useState<string>('');
  const [runOutput, setRunOutput] = useState<SpotlightRunOutput | null>(null);
  const [traceStep, setTraceStep] = useState(0);
  const [autoPlaySeq, setAutoPlaySeq] = useState(0);
  const [copied, setCopied] = useState(false);

  // Sync selected chapter when switching students
  useEffect(() => {
    if (student?.activeChapterId && student.activeChapterId >= 1 && student.activeChapterId <= 7) {
      setChapterId(student.activeChapterId);
    }
    setFollowLive(true);
    setRunOutput(null);
  }, [student?.studentId]);

  // Keep valid encounter key when chapter changes
  useEffect(() => {
    if (!encounters.some((e) => e.key === encounterKey)) {
      setEncounterKey(encounters[0].key);
    }
    setRunOutput(null);
  }, [chapterId, encounters, encounterKey]);

  const liveStudentCode = useMemo(() => {
    const meta = encounters.find((e) => e.key === encounterKey) ?? encounters[0];
    if (!student) return meta.starterCode;
    const chProgress = student.campaignState.chapters[chapterId];
    const draft = chProgress?.codeDrafts?.[meta.key];
    return typeof draft === 'string' && draft.length > 0 ? draft : meta.starterCode;
  }, [student, chapterId, encounterKey, encounters]);

  useEffect(() => {
    if (followLive) {
      setLocalCode(liveStudentCode);
    }
  }, [followLive, liveStudentCode]);

  const handleRunAndTrace = () => {
    sound.deploy();
    const out = runSpotlightDraft(chapterId, encounterKey, localCode);
    setRunOutput(out);
    setTraceStep(0);
    setAutoPlaySeq((s) => s + 1);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(localCode);
      sound.click();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  if (students.length === 0) {
    return (
      <section className="spotlight-empty" aria-label="Spotlight empty state">
        <Sparkles size={26} />
        <h3>
          {t(
            {
              en: 'No students connected yet',
              zh: '尚無學生連線進教室',
            },
            lang,
          )}
        </h3>
        <p>
          {t(
            {
              en: 'Share your Room Code or QR link from Dashboard. Once students join, click Spotlight on any pilot to project and trace their Java code live.',
              zh: '請先從總覽頁分享房間代碼或 QR 連結。學生加入後，即可在這裡投影並逐步追蹤任一位學生的 Java 程式碼。',
            },
            lang,
          )}
        </p>
      </section>
    );
  }

  const displayAlias = (st: StudentSnapshot, idx: number) =>
    revealNames ? st.name : `Pilot #${idx + 1}`;

  const currentFrames = runOutput?.primaryRun.frames ?? [];
  const activeTraceLine = currentFrames[traceStep]?.line ?? null;
  const currentEncounterMeta = encounters.find((e) => e.key === encounterKey) ?? encounters[0];

  return (
    <section className="spotlight-shell" aria-label="Student Code Spotlight">
      <div className="spotlight-toolbar">
        <div className="spotlight-pickers">
          <label className="spotlight-field">
            <span>{t({ en: 'Student', zh: '投影學生' }, lang)}</span>
            <select
              value={student?.studentId ?? ''}
              onChange={(e) => {
                sound.click();
                onSelectStudent(e.target.value);
              }}
              aria-label="Select student for spotlight"
            >
              {students.map((st, idx) => (
                <option key={st.studentId} value={st.studentId}>
                  {st.online ? '● ' : '○ '}
                  {displayAlias(st, idx)}
                  {st.activeChapterId ? ` (Ch.0${st.activeChapterId} · ${st.activePhase})` : ' (Hub)'}
                </option>
              ))}
            </select>
          </label>

          <label className="spotlight-field">
            <span>{t({ en: 'Chapter', zh: '章節草稿' }, lang)}</span>
            <select
              value={chapterId}
              onChange={(e) => {
                sound.click();
                setChapterId(Number(e.target.value));
              }}
              aria-label="Select chapter draft"
            >
              {CAMPAIGN_CHAPTERS.filter((c) => c.playable).map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.code} · {t(ch.title, lang)}
                </option>
              ))}
            </select>
          </label>

          {encounters.length > 1 && (
            <div className="spotlight-encounter-pills" role="tablist">
              {encounters.map((enc) => (
                <button
                  key={enc.key}
                  type="button"
                  role="tab"
                  aria-selected={encounterKey === enc.key}
                  className={`spotlight-pill ${encounterKey === enc.key ? 'active' : ''}`}
                  onClick={() => {
                    sound.click();
                    setEncounterKey(enc.key);
                  }}
                >
                  {t(enc.label, lang)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="spotlight-actions">
          <button
            type="button"
            className={`spotlight-btn ${revealNames ? 'warn' : ''}`}
            onClick={() => {
              sound.click();
              setRevealNames((v) => !v);
            }}
            aria-pressed={revealNames}
          >
            {revealNames ? <Eye size={14} /> : <EyeOff size={14} />}
            <span>
              {revealNames
                ? t({ en: 'Hide Name (Anon)', zh: '隱藏姓名（匿名）' }, lang)
                : t({ en: 'Show Name', zh: '顯示實名' }, lang)}
            </span>
          </button>

          <button
            type="button"
            className={`spotlight-btn ${followLive ? 'active' : ''}`}
            onClick={() => {
              sound.click();
              if (!followLive) {
                setLocalCode(liveStudentCode);
              }
              setFollowLive((v) => !v);
            }}
            title={t(
              {
                en: 'Live Sync mirrors the student editor. Uncheck to edit locally without overwriting.',
                zh: '即時同步會跟隨學生輸入；切換為本地試改不會影響學生原始作答。',
              },
              lang,
            )}
          >
            <UserCheck size={14} />
            <span>
              {followLive
                ? t({ en: 'Live Mirror ON', zh: '即時鏡像中' }, lang)
                : t({ en: 'Local Edit Mode', zh: '講師試改中' }, lang)}
            </span>
          </button>

          {!followLive && (
            <button
              type="button"
              className="spotlight-btn"
              onClick={() => {
                sound.click();
                setLocalCode(liveStudentCode);
                setFollowLive(true);
              }}
            >
              <RefreshCw size={14} />
              <span>{t({ en: 'Reset to Student', zh: '還原學生草稿' }, lang)}</span>
            </button>
          )}

          <button type="button" className="spotlight-btn" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? t({ en: 'Copied', zh: '已複製' }, lang) : t({ en: 'Copy', zh: '複製' }, lang)}</span>
          </button>

          <button
            type="button"
            className="spotlight-btn primary"
            onClick={handleRunAndTrace}
          >
            <Play size={14} />
            <span>{t({ en: 'Run & Trace', zh: '執行並追蹤' }, lang)}</span>
          </button>
        </div>
      </div>

      <div className="spotlight-grid">
        <div className="spotlight-editor-pane">
          <div className="spotlight-pane-head">
            <span className="spotlight-pilot-badge">
              {student ? displayAlias(student, selectedIndex) : 'Pilot'}
              {' · '}
              {followLive
                ? t({ en: 'Syncing live (editing switches to local sandbox)', zh: '即時鏡像（手動編輯會自動轉為本地沙盒）' }, lang)
                : t({ en: 'Local sandbox (student draft untouched)', zh: '本地沙盒模式（不覆寫學生程式）' }, lang)}
            </span>
          </div>
          <div className="spotlight-cm-wrap">
            <CodeTerminal
              value={localCode}
              onChange={(next) => {
                if (followLive && next !== liveStudentCode) {
                  setFollowLive(false);
                }
                setLocalCode(next);
              }}
              activeLine={activeTraceLine}
              starterCode={currentEncounterMeta.starterCode}
              lang={lang}
            />
          </div>
        </div>

        <div className="spotlight-trace-pane">
          {!runOutput ? (
            <div className="spotlight-trace-placeholder">
              <h4>{t({ en: 'Live Trace & Diagnostics Ready', zh: '即時追蹤與診斷待命中' }, lang)}</h4>
              <p>
                {t(
                  {
                    en: 'Click Run & Trace above to execute this student code against all sector test waves and step through variable values live on the projector.',
                    zh: '點擊上方 Run & Trace 按鈕，立即用關卡全部測試波次驗證這份程式，並在投影畫面上逐步演示變數變化。',
                  },
                  lang,
                )}
              </p>
            </div>
          ) : (
            <div className="spotlight-diagnostics">
              <div className={`spotlight-verdict ${runOutput.passed ? 'pass' : 'fail'}`}>
                <strong>
                  {runOutput.passed
                    ? t({ en: 'ALL WAVES PASSED', zh: '全部波次通過' }, lang)
                    : t({ en: 'NEEDS DEBUG', zh: '尚有錯誤需除錯' }, lang)}
                </strong>
                <span>{t(runOutput.summary, lang)}</span>
              </div>

              {runOutput.primaryRun.error && (
                <div className="spotlight-vm-error">
                  L{runOutput.primaryRun.error.line}: {runOutput.primaryRun.error.message}
                </div>
              )}

              <ul className="spotlight-trials">
                {runOutput.trials.map((tr, i) => (
                  <li key={`${tr.label}-${i}`} className={tr.passed ? 'ok' : 'bad'}>
                    <span className="trial-mark">{tr.passed ? '✓' : '✗'}</span>
                    <span className="trial-label">{tr.label}</span>
                    <span className="trial-detail">{tr.detail}</span>
                  </li>
                ))}
              </ul>

              <TraceInspector
                frames={currentFrames}
                stepIndex={traceStep}
                onStepChange={setTraceStep}
                stdout={runOutput.primaryRun.stdout}
                lang={lang}
                autoPlayTrigger={autoPlaySeq}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
