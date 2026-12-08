import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Globe, Lock, LogOut, Radio } from 'lucide-react';
import { sound } from './engine/audio/synth';
import { StudentRoomClient, TeacherRoomHost } from './engine/classroom/roomSync';
import {
  ChaosPayload,
  generateRoomCode,
  normalizeRoomCode,
  StudentSnapshot,
  TransportStatus,
} from './engine/classroom/types';
import { t } from './engine/i18n/text';
import { CAMPAIGN_CHAPTERS } from './game/campaignData';
import { ReactorWaveSpec } from './game/chapters/ch01Reactor';
import { MarketChaosWave } from './game/chapters/ch02Market';
import {
  CapstoneProject,
  decodeShowcasePayload,
  loadCapstoneProject,
  saveCapstoneProject,
} from './game/capstone/capstoneEngine';
import {
  CampaignState,
  ChapterProgress,
  createInitialState,
  getChapterProgress,
  loadCampaignState,
  saveCampaignState,
} from './game/store';
import { DroneSpec, PhaseId } from './game/types';
import { ChipBayModal } from './ui/ChipBayModal';
import { CutInBanner, CutInData } from './ui/CutInBanner';
import { GmConsole } from './ui/GmConsole';
import { JoinClassModal } from './ui/JoinClassModal';
import { TopBar } from './ui/TopBar';
import { WorldMap } from './ui/WorldMap';

const Ch01Mission = lazy(() => import('./ui/missions/Ch01Mission').then((m) => ({ default: m.Ch01Mission })));
const Ch02Mission = lazy(() => import('./ui/missions/Ch02Mission').then((m) => ({ default: m.Ch02Mission })));
const Ch03Mission = lazy(() => import('./ui/missions/Ch03Mission').then((m) => ({ default: m.Ch03Mission })));
const Ch04Mission = lazy(() => import('./ui/missions/Ch04Mission').then((m) => ({ default: m.Ch04Mission })));
const Ch05Mission = lazy(() => import('./ui/missions/Ch05Mission').then((m) => ({ default: m.Ch05Mission })));
const Ch06Mission = lazy(() => import('./ui/missions/Ch06Mission').then((m) => ({ default: m.Ch06Mission })));
const Ch07Mission = lazy(() => import('./ui/missions/Ch07Mission').then((m) => ({ default: m.Ch07Mission })));
const Ch08Mission = lazy(() => import('./ui/missions/Ch08Mission').then((m) => ({ default: m.Ch08Mission })));
const Ch09Mission = lazy(() => import('./ui/missions/Ch09Mission').then((m) => ({ default: m.Ch09Mission })));
const TeacherStudio = lazy(() => import('./ui/teacher/TeacherStudio').then((m) => ({ default: m.TeacherStudio })));
const CapstoneStudio = lazy(() => import('./ui/capstone/CapstoneStudio').then((m) => ({ default: m.CapstoneStudio })));
const CapstoneShowcase = lazy(() => import('./ui/capstone/CapstoneShowcase').then((m) => ({ default: m.CapstoneShowcase })));
const ShowcaseGallery = lazy(() => import('./ui/teacher/ShowcaseGallery').then((m) => ({ default: m.ShowcaseGallery })));

const STUDENT_PROFILE_KEY = 'neo-grid-student-profile';
const TEACHER_ROOM_KEY = 'neo-grid-teacher-room';

interface SavedStudentProfile {
  studentId: string;
  name: string;
  roomCode?: string;
}

function loadStudentProfile(): SavedStudentProfile {
  try {
    const raw = localStorage.getItem(STUDENT_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedStudentProfile>;
      if (parsed.studentId && typeof parsed.studentId === 'string') {
        return {
          studentId: parsed.studentId,
          name: typeof parsed.name === 'string' ? parsed.name : '',
          roomCode: typeof parsed.roomCode === 'string' ? normalizeRoomCode(parsed.roomCode) : '',
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  const fresh: SavedStudentProfile = {
    studentId: `stu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: '',
    roomCode: '',
  };
  try {
    localStorage.setItem(STUDENT_PROFILE_KEY, JSON.stringify(fresh));
  } catch {
    // ignore
  }
  return fresh;
}

function saveStudentProfile(profile: SavedStudentProfile) {
  try {
    localStorage.setItem(STUDENT_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

function resolveTeacherRoomCode(urlRoom: string): string {
  if (urlRoom.length >= 4) return urlRoom;
  try {
    const saved = localStorage.getItem(TEACHER_ROOM_KEY) ?? sessionStorage.getItem(TEACHER_ROOM_KEY);
    if (saved && normalizeRoomCode(saved).length >= 4) {
      const normalized = normalizeRoomCode(saved);
      localStorage.setItem(TEACHER_ROOM_KEY, normalized);
      return normalized;
    }
  } catch {
    // ignore
  }
  const fresh = generateRoomCode();
  try {
    localStorage.setItem(TEACHER_ROOM_KEY, fresh);
    sessionStorage.setItem(TEACHER_ROOM_KEY, fresh);
  } catch {
    // ignore
  }
  return fresh;
}

function parseInitialParams() {
  if (typeof window === 'undefined') {
    return {
      role: 'student' as const,
      urlRoom: '',
      initialShowcase: null as CapstoneProject | null,
      viewGallery: false,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const role = params.get('role') === 'teacher' ? ('teacher' as const) : ('student' as const);
  const urlRoom = normalizeRoomCode(params.get('room') ?? '');
  const rawShowcase = params.get('showcase') ?? '';
  const initialShowcase = rawShowcase ? decodeShowcasePayload(rawShowcase) : null;
  const viewGallery = params.get('view') === 'gallery';
  return { role, urlRoom, initialShowcase, viewGallery };
}

export const App: React.FC = () => {
  const initialParams = useRef(parseInitialParams());
  const initialProfile = useRef(loadStudentProfile());

  const [role, setRole] = useState<'student' | 'teacher'>(initialParams.current.role);
  const [state, setState] = useState<CampaignState>(() => loadCampaignState());
  const [activeView, setActiveView] = useState<'campaign' | 'capstone' | 'showcase' | 'gallery'>(() =>
    initialParams.current.initialShowcase
      ? 'showcase'
      : initialParams.current.viewGallery
        ? 'gallery'
        : 'campaign',
  );
  const [capstoneProject, setCapstoneProject] = useState<CapstoneProject>(() =>
    loadCapstoneProject(loadCampaignState().lang),
  );
  const [showcaseProject, setShowcaseProject] = useState<CapstoneProject | null>(
    () => initialParams.current.initialShowcase,
  );
  const [capstoneInitialStep, setCapstoneInitialStep] = useState<
    'plan' | 'arena' | 'challenges' | 'pvp' | undefined
  >(undefined);
  const [pvpChallengeRival, setPvpChallengeRival] = useState<CapstoneProject | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<number | null>(null);
  const [activePhase, setActivePhase] = useState<PhaseId>('recon');
  const [muted, setMuted] = useState(() => sound.isMuted());
  const [chipsOpen, setChipsOpen] = useState(false);
  const [gmOpen, setGmOpen] = useState(false);
  const [cutIn, setCutIn] = useState<CutInData | null>(null);
  const [guideSeq, setGuideSeq] = useState(0);

  // Classroom Teacher state
  const [teacherRoomCode, setTeacherRoomCode] = useState<string>(() =>
    resolveTeacherRoomCode(initialParams.current.urlRoom),
  );
  const [teacherStatus, setTeacherStatus] = useState<TransportStatus>('connecting');
  const [students, setStudents] = useState<StudentSnapshot[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [classLocked, setClassLocked] = useState(false);
  const teacherHostRef = useRef<TeacherRoomHost | null>(null);

  // Classroom Student state
  const [studentProfile, setStudentProfile] = useState<SavedStudentProfile>(initialProfile.current);
  const [joinedRoom, setJoinedRoom] = useState<{ roomCode: string; name: string } | null>(() => {
    if (initialParams.current.role !== 'student') return null;
    const urlRoom = initialParams.current.urlRoom;
    if (
      urlRoom.length >= 4 &&
      initialProfile.current.name.trim() &&
      initialProfile.current.roomCode === urlRoom
    ) {
      return { roomCode: urlRoom, name: initialProfile.current.name.trim() };
    }
    return null;
  });
  const [joinModalOpen, setJoinModalOpen] = useState<boolean>(() => {
    if (initialParams.current.role !== 'student') return false;
    const urlRoom = initialParams.current.urlRoom;
    if (
      urlRoom.length >= 4 &&
      (!initialProfile.current.name.trim() || initialProfile.current.roomCode !== urlRoom)
    ) {
      return true;
    }
    return false;
  });
  const [studentTransport, setStudentTransport] = useState<TransportStatus>('connecting');
  const [remoteLocked, setRemoteLocked] = useState(false);
  const [remoteToast, setRemoteToast] = useState<string | null>(null);
  const studentClientRef = useRef<StudentRoomClient | null>(null);
  const latestTelemetryRef = useRef({ state, activeChapterId, activePhase });
  latestTelemetryRef.current = { state, activeChapterId, activePhase };

  const [chaosWaveTrigger, setChaosWaveTrigger] = useState<{ wave: ReactorWaveSpec; seq: number } | null>(null);
  const [chaosMarketTrigger, setChaosMarketTrigger] = useState<{ wave: MarketChaosWave; seq: number } | null>(null);
  const [chaosRouteTrigger, setChaosRouteTrigger] = useState<{ route: string; seq: number } | null>(null);
  const [chaosDroneTrigger, setChaosDroneTrigger] = useState<{ drone: DroneSpec; seq: number } | null>(null);
  const [chaosChargeTrigger, setChaosChargeTrigger] = useState<{ start: number; gain: number; target: number; seq: number } | null>(null);
  const [chaosSignalTrigger, setChaosSignalTrigger] = useState<{ stream: string; seq: number } | null>(null);
  const [chaosRowsTrigger, setChaosRowsTrigger] = useState<{ rows: number; seq: number } | null>(null);
  const [chaosVaultTrigger, setChaosVaultTrigger] = useState<{ id: string; startEnergy: number; drainAmount: number; seq: number } | null>(null);
  const [chaosSquadronTrigger, setChaosSquadronTrigger] = useState<{ aName: string; aPower: number; bName: string; bPower: number; seq: number } | null>(null);

  useEffect(() => {
    saveCampaignState(state);
    document.documentElement.lang = state.lang;
  }, [state]);

  useEffect(() => {
    saveCapstoneProject(capstoneProject);
  }, [capstoneProject]);

  const clearShowcaseQuery = useCallback(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.has('showcase')) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (role === 'teacher' || joinedRoom) return;
      if (e.shiftKey && (e.key === 'G' || e.key === 'g')) {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.closest('.cm-editor'))) {
          return;
        }
        e.preventDefault();
        setGmOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [role, joinedRoom]);

  const showToast = useCallback((msg: string) => {
    setRemoteToast(msg);
    window.setTimeout(() => {
      setRemoteToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const triggerCutIn = useCallback((data: Omit<CutInData, 'id'>) => {
    setCutIn({ ...data, id: Date.now() });
  }, []);

  const updateChapterProgress = useCallback(
    (chapterId: number, updater: (prev: ChapterProgress) => ChapterProgress) => {
      setState((prev) => {
        const current = getChapterProgress(prev, chapterId);
        return {
          ...prev,
          chapters: {
            ...prev.chapters,
            [chapterId]: updater(current),
          },
        };
      });
    },
    [],
  );

  const unlockChip = useCallback((chipId: string) => {
    setState((prev) => {
      if (prev.unlockedChips.includes(chipId)) return prev;
      return {
        ...prev,
        unlockedChips: [...prev.unlockedChips, chipId],
      };
    });
  }, []);

  const handlePhaseChange = useCallback((nextPhase: PhaseId) => {
    setActivePhase(nextPhase);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openChapter = useCallback(
    (chapterId: number, forcedPhase?: PhaseId, fromGm = false) => {
      const ch = CAMPAIGN_CHAPTERS.find((c) => c.id === chapterId);
      const targetPhase = forcedPhase ?? 'recon';
      setActiveChapterId(chapterId);
      setActivePhase(targetPhase);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (!fromGm) {
        triggerCutIn({
          tag: ch?.code ?? `SEC-${String(chapterId).padStart(2, '0')}`,
          title: `${(ch?.title.en ?? 'SECTOR').toUpperCase()} // ENGAGED`,
          tone: 'cyan',
        });
      }
    },
    [triggerCutIn],
  );

  const applyChaosPayload = useCallback(
    (payload: ChaosPayload, switchChapter = true) => {
      if (payload.kind === 'reactor') {
        if (switchChapter) openChapter(1, 'battle', true);
        setChaosWaveTrigger((prev) => ({ wave: payload.wave, seq: (prev?.seq ?? 0) + 1 }));
      } else if (payload.kind === 'market') {
        if (switchChapter) openChapter(2, 'battle', true);
        setChaosMarketTrigger((prev) => ({ wave: payload.wave, seq: (prev?.seq ?? 0) + 1 }));
      } else if (payload.kind === 'route') {
        if (switchChapter) openChapter(3, 'battle', true);
        setChaosRouteTrigger((prev) => ({ route: payload.route, seq: (prev?.seq ?? 0) + 1 }));
      } else if (payload.kind === 'drone') {
        if (switchChapter) openChapter(4, 'battle', true);
        setChaosDroneTrigger((prev) => ({ drone: payload.drone, seq: (prev?.seq ?? 0) + 1 }));
      } else if (payload.kind === 'surge') {
        if (switchChapter) openChapter(5, 'battle', true);
        setChaosChargeTrigger((prev) => ({ ...payload.spec, seq: (prev?.seq ?? 0) + 1 }));
      } else if (payload.kind === 'scanner') {
        if (switchChapter) openChapter(6, 'battle', true);
        setChaosSignalTrigger((prev) => ({ stream: payload.stream, seq: (prev?.seq ?? 0) + 1 }));
      } else if (payload.kind === 'radar') {
        if (switchChapter) openChapter(7, 'battle', true);
        setChaosRowsTrigger((prev) => ({ rows: payload.rows, seq: (prev?.seq ?? 0) + 1 }));
      } else if (payload.kind === 'vault') {
        if (switchChapter) openChapter(8, 'battle', true);
        setChaosVaultTrigger((prev) => ({ ...payload.spec, seq: (prev?.seq ?? 0) + 1 }));
      } else if (payload.kind === 'squadron') {
        if (switchChapter) openChapter(9, 'battle', true);
        setChaosSquadronTrigger((prev) => ({ ...payload.pair, seq: (prev?.seq ?? 0) + 1 }));
      }
    },
    [openChapter],
  );

  // Teacher Host lifecycle
  useEffect(() => {
    if (role !== 'teacher') {
      teacherHostRef.current?.destroy();
      teacherHostRef.current = null;
      return;
    }

    const host = new TeacherRoomHost(teacherRoomCode, {
      onRosterChange: (list) => {
        setStudents(list);
        setSelectedStudentId((prev) => prev ?? list[0]?.studentId ?? null);
      },
      onStatusChange: (status) => {
        setTeacherStatus(status);
      },
    });
    teacherHostRef.current = host;

    return () => {
      host.destroy();
      teacherHostRef.current = null;
    };
  }, [role, teacherRoomCode]);

  // Student Client lifecycle
  useEffect(() => {
    if (role !== 'student' || !joinedRoom) {
      studentClientRef.current?.destroy();
      studentClientRef.current = null;
      setRemoteLocked(false);
      setStudentTransport('connecting');
      return;
    }

    setStudentTransport('connecting');

    const client = new StudentRoomClient(
      {
        roomCode: joinedRoom.roomCode,
        studentId: studentProfile.studentId,
        name: joinedRoom.name,
      },
      {
        onStatusChange: (status) => setStudentTransport(status),
        onJump: (cid, ph) => {
          setActiveView('campaign');
          if (cid === null) {
            setActiveChapterId(null);
            showToast(
              t(
                { en: 'Teacher returned class to Command Map', zh: '老師已切換全班回到作戰地圖' },
                latestTelemetryRef.current.state.lang,
              ),
            );
          } else {
            openChapter(cid, ph, true);
            showToast(
              t(
                {
                  en: `Synced by Teacher → Ch.0${cid}${ph ? ` (${ph})` : ''}`,
                  zh: `老師已同步全班至 Ch.0${cid}${ph ? ` (${ph})` : ''}`,
                },
                latestTelemetryRef.current.state.lang,
              ),
            );
          }
        },
        onChaos: (payload) => {
          setActiveView('campaign');
          applyChaosPayload(payload, true);
          showToast(
            t(
              {
                en: 'Incoming Teacher Chaos Challenge!',
                zh: '收到老師派發的干擾挑戰波！',
              },
              latestTelemetryRef.current.state.lang,
            ),
          );
        },
        onLockChange: (locked) => {
          setRemoteLocked(locked);
        },
      },
    );
    studentClientRef.current = client;
    client.sendHello({
      activeChapterId: latestTelemetryRef.current.activeChapterId,
      activePhase: latestTelemetryRef.current.activePhase,
      campaignState: latestTelemetryRef.current.state,
    });

    return () => {
      client.destroy();
      studentClientRef.current = null;
    };
  }, [role, joinedRoom, studentProfile.studentId, applyChaosPayload, openChapter, showToast]);

  // Push student progress updates to teacher host live
  useEffect(() => {
    if (role === 'student' && joinedRoom && studentClientRef.current) {
      studentClientRef.current.sendState({
        activeChapterId,
        activePhase,
        campaignState: state,
      });
    }
  }, [role, joinedRoom, state, activeChapterId, activePhase]);

  const enterTeacherMode = () => {
    setJoinedRoom(null);
    setGmOpen(false);
    setRole('teacher');
    if (typeof window !== 'undefined') {
      const nextUrl = `${window.location.pathname}?role=teacher`;
      window.history.replaceState({}, '', nextUrl);
    }
  };

  const exitTeacherMode = () => {
    setClassLocked(false);
    setRole('student');
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  const handleJoinClass = (roomCode: string, name: string) => {
    const nextProfile: SavedStudentProfile = {
      studentId: studentProfile.studentId,
      name,
      roomCode,
    };
    setStudentProfile(nextProfile);
    saveStudentProfile(nextProfile);
    setJoinedRoom({ roomCode, name });
    setJoinModalOpen(false);
  };

  const handleLeaveClass = () => {
    setJoinedRoom(null);
    setRemoteLocked(false);
    setJoinModalOpen(false);
  };

  const activeChapter = CAMPAIGN_CHAPTERS.find((c) => c.id === activeChapterId);
  const activeProgress = activeChapter ? getChapterProgress(state, activeChapter.id) : null;
  const battleComplete = Boolean(
    activeProgress &&
      activeProgress.completedPhases.includes('battle') &&
      activeProgress.rank,
  );

  const sharedMissionProps = {
    lang: state.lang,
    phase: activePhase,
    onPhaseChange: handlePhaseChange,
    onUnlockChip: unlockChip,
    onBackToMap: () => setActiveChapterId(null),
    onCutIn: triggerCutIn,
    suppressAutoBriefing: true,
    guideRequestSeq: guideSeq,
    skipBriefings: true,
    onToggleSkipBriefings: (next: boolean) =>
      setState((prev) => ({ ...prev, skipBriefings: next })),
  };

  const renderMissionStage = (isProjector: boolean) => (
    <>
      <TopBar
        activeChapterId={activeChapterId}
        activePhase={activePhase}
        activeProgress={activeProgress}
        battleComplete={battleComplete}
        onPhaseChange={handlePhaseChange}
        lang={state.lang}
        onToggleLang={() =>
          setState((p) => ({ ...p, lang: p.lang === 'en' ? 'zh-Hant' : 'en' }))
        }
        muted={muted}
        onToggleMute={() => {
          const next = !muted;
          sound.setMuted(next);
          setMuted(next);
        }}
        unlockedChipsCount={state.unlockedChips.length}
        onBackToMap={() => setActiveChapterId(null)}
        onOpenChips={() => setChipsOpen(true)}
        onOpenGuide={() => setGuideSeq((s) => s + 1)}
        onToggleGm={() => setGmOpen((v) => !v)}
        projectorMode={isProjector}
        joinedRoom={
          joinedRoom
            ? {
                roomCode: joinedRoom.roomCode,
                studentName: joinedRoom.name,
                transportStatus: studentTransport,
              }
            : null
        }
        onOpenJoin={() => setJoinModalOpen(true)}
        onEnterTeacherMode={enterTeacherMode}
        onOpenCapstone={isProjector ? undefined : () => setActiveView('capstone')}
      />

      {activeChapterId === null && (
        <WorldMap
          state={state}
          guideRequestSeq={guideSeq}
          onMarkWelcomeSeen={() =>
            setState((p) => (p.seenWelcome ? p : { ...p, seenWelcome: true }))
          }
          onDeployChapter={(id) => openChapter(id)}
          onOpenCapstone={isProjector ? undefined : () => setActiveView('capstone')}
        />
      )}

      {activeChapterId !== null && (
        <Suspense fallback={<div className="loading-stage mono">LOADING SECTOR…</div>}>
          {activeChapterId === 1 && (
            <Ch01Mission
              {...sharedMissionProps}
              progress={getChapterProgress(state, 1)}
              onUpdateProgress={(up) => updateChapterProgress(1, up)}
              onOpenChapter={(id) => openChapter(id)}
              chaosWaveTrigger={chaosWaveTrigger}
            />
          )}

          {activeChapterId === 2 && (
            <Ch02Mission
              {...sharedMissionProps}
              progress={getChapterProgress(state, 2)}
              onUpdateProgress={(up) => updateChapterProgress(2, up)}
              onOpenChapter={(id) => openChapter(id)}
              chaosWaveTrigger={chaosMarketTrigger}
            />
          )}

          {activeChapterId === 3 && (
            <Ch03Mission
              {...sharedMissionProps}
              progress={getChapterProgress(state, 3)}
              onUpdateProgress={(up) => updateChapterProgress(3, up)}
              onOpenChapter={(id) => openChapter(id)}
              chaosRouteTrigger={chaosRouteTrigger}
            />
          )}

          {activeChapterId === 4 && (
            <Ch04Mission
              {...sharedMissionProps}
              progress={getChapterProgress(state, 4)}
              onUpdateProgress={(up) => updateChapterProgress(4, up)}
              onOpenChapter={(id) => openChapter(id)}
              chaosDroneTrigger={chaosDroneTrigger}
            />
          )}

          {activeChapterId === 5 && (
            <Ch05Mission
              {...sharedMissionProps}
              progress={getChapterProgress(state, 5)}
              onUpdateProgress={(up) => updateChapterProgress(5, up)}
              onOpenChapter={(id) => openChapter(id)}
              chaosChargeTrigger={chaosChargeTrigger}
            />
          )}

          {activeChapterId === 6 && (
            <Ch06Mission
              {...sharedMissionProps}
              progress={getChapterProgress(state, 6)}
              onUpdateProgress={(up) => updateChapterProgress(6, up)}
              onOpenChapter={(id) => openChapter(id)}
              chaosSignalTrigger={chaosSignalTrigger}
            />
          )}

          {activeChapterId === 7 && (
            <Ch07Mission
              {...sharedMissionProps}
              progress={getChapterProgress(state, 7)}
              onUpdateProgress={(up) => updateChapterProgress(7, up)}
              onOpenChapter={(id) => openChapter(id)}
              chaosRowsTrigger={chaosRowsTrigger}
            />
          )}

          {activeChapterId === 8 && (
            <Ch08Mission
              {...sharedMissionProps}
              progress={getChapterProgress(state, 8)}
              onUpdateProgress={(up) => updateChapterProgress(8, up)}
              onOpenChapter={(id) => openChapter(id)}
              chaosVaultTrigger={chaosVaultTrigger}
            />
          )}

          {activeChapterId === 9 && (
            <Ch09Mission
              {...sharedMissionProps}
              progress={getChapterProgress(state, 9)}
              onUpdateProgress={(up) => updateChapterProgress(9, up)}
              chaosSquadronTrigger={chaosSquadronTrigger}
            />
          )}
        </Suspense>
      )}
    </>
  );

  return (
    <div className="app-shell">
      {role === 'teacher' ? (
        <Suspense fallback={<div className="loading-stage mono">LOADING TEACHER STUDIO…</div>}>
          <TeacherStudio
          roomCode={teacherRoomCode}
          transportStatus={teacherStatus}
          students={students}
          selectedStudentId={selectedStudentId}
          onSelectStudent={setSelectedStudentId}
          locked={classLocked}
          onToggleLock={(next) => {
            setClassLocked(next);
            teacherHostRef.current?.sendLock(next);
          }}
          onSendJump={(cid, ph) => {
            teacherHostRef.current?.sendJump(cid, ph);
          }}
          onSendChaos={(payload) => {
            teacherHostRef.current?.sendChaos(payload);
          }}
          onClearOffline={() => {
            teacherHostRef.current?.clearOfflineStudents();
          }}
          onNewRoom={() => {
            const nextCode = generateRoomCode();
            try {
              localStorage.setItem(TEACHER_ROOM_KEY, nextCode);
              sessionStorage.setItem(TEACHER_ROOM_KEY, nextCode);
            } catch {
              // ignore
            }
            setClassLocked(false);
            setStudents([]);
            setSelectedStudentId(null);
            setTeacherRoomCode(nextCode);
          }}
          onExitTeacherMode={exitTeacherMode}
          lang={state.lang}
          onToggleLang={() =>
            setState((p) => ({ ...p, lang: p.lang === 'en' ? 'zh-Hant' : 'en' }))
          }
          muted={muted}
          onToggleMute={() => {
            const next = !muted;
            sound.setMuted(next);
            setMuted(next);
          }}
          activeChapterId={activeChapterId}
          activePhase={activePhase}
          onProjectorNavigate={(cid, ph) => {
            if (cid === null) {
              setActiveChapterId(null);
            } else {
              openChapter(cid, ph, true);
            }
          }}
          projectorContent={renderMissionStage(true)}
        />
        </Suspense>
      ) : activeView === 'gallery' ? (
        <Suspense fallback={<div className="loading-stage mono">LOADING CLASS GALLERY…</div>}>
          <div className="sg-public-shell">
            <header className="topbar capstone-topbar">
              <div className="topbar-left">
                <button
                  type="button"
                  className="hud-btn hud-back-btn"
                  onClick={() => {
                    sound.click();
                    if (typeof window !== 'undefined') {
                      window.history.replaceState({}, '', window.location.pathname);
                    }
                    setActiveView('campaign');
                    setActiveChapterId(null);
                  }}
                >
                  <ArrowLeft size={14} />
                  <span>{state.lang === 'zh-Hant' ? '返回地圖' : 'Back to Map'}</span>
                </button>
                <div className="topbar-mission-title">
                  <span className="topbar-ch-num mono">SHOWCASE</span>
                  <span className="topbar-ch-name">
                    {state.lang === 'zh-Hant' ? '全班期末機甲展示牆' : 'NEO-GRID CLASS GALLERY'}
                  </span>
                </div>
              </div>
              <div className="topbar-right">
                <button
                  type="button"
                  className="hud-btn quiet-util"
                  onClick={() => {
                    sound.click();
                    setState((p) => ({ ...p, lang: p.lang === 'en' ? 'zh-Hant' : 'en' }));
                  }}
                >
                  <Globe size={14} />
                  <span>{state.lang === 'en' ? 'EN / 繁' : '繁 / EN'}</span>
                </button>
              </div>
            </header>
            <main className="sg-public-main">
              <ShowcaseGallery lang={state.lang} readOnly />
            </main>
          </div>
        </Suspense>
      ) : activeView === 'showcase' && showcaseProject ? (
        <Suspense fallback={<div className="loading-stage mono">LOADING SHOWCASE…</div>}>
          <CapstoneShowcase
            project={showcaseProject}
            lang={state.lang}
            onToggleLang={() =>
              setState((p) => ({ ...p, lang: p.lang === 'en' ? 'zh-Hant' : 'en' }))
            }
            onForkToStudio={(src) => {
              const forked: CapstoneProject = {
                ...src,
                mechName: `${src.mechName}-FORK`.slice(0, 24),
                updatedAt: Date.now(),
              };
              setCapstoneProject(forked);
              clearShowcaseQuery();
              setShowcaseProject(null);
              setCapstoneInitialStep('plan');
              setActiveView('capstone');
            }}
            onChallengeInPvp={(rival) => {
              clearShowcaseQuery();
              setShowcaseProject(null);
              setPvpChallengeRival(rival);
              setCapstoneInitialStep('pvp');
              setActiveView('capstone');
            }}
            onGoToMap={() => {
              clearShowcaseQuery();
              setShowcaseProject(null);
              setActiveView('campaign');
              setActiveChapterId(null);
            }}
          />
        </Suspense>
      ) : activeView === 'capstone' ? (
        <Suspense fallback={<div className="loading-stage mono">LOADING CAPSTONE STUDIO…</div>}>
          <CapstoneStudio
            project={capstoneProject}
            onChangeProject={setCapstoneProject}
            onBackToMap={() => setActiveView('campaign')}
            onPreviewShowcase={(proj) => {
              setShowcaseProject(proj);
              setActiveView('showcase');
            }}
            initialStep={capstoneInitialStep}
            initialRival={pvpChallengeRival}
            onConsumeInitialNav={() => {
              setCapstoneInitialStep(undefined);
              setPvpChallengeRival(null);
            }}
            lang={state.lang}
            onToggleLang={() =>
              setState((p) => ({ ...p, lang: p.lang === 'en' ? 'zh-Hant' : 'en' }))
            }
          />
        </Suspense>
      ) : (
        renderMissionStage(false)
      )}

      <ChipBayModal
        open={chipsOpen}
        onClose={() => setChipsOpen(false)}
        unlockedChips={state.unlockedChips}
        lang={state.lang}
      />

      {role === 'student' && !joinedRoom && (
        <GmConsole
          open={gmOpen}
          onClose={() => setGmOpen(false)}
          lang={state.lang}
          activeChapterId={activeChapterId}
          activePhase={activePhase}
          state={state}
          onJump={(cid, ph) => {
            openChapter(cid, ph, true);
            setGmOpen(false);
          }}
          onInjectReactorWave={(wave) => {
            setChaosWaveTrigger((prev) => ({ wave, seq: (prev?.seq ?? 0) + 1 }));
          }}
          onInjectMarketWave={(wave) => {
            setChaosMarketTrigger((prev) => ({ wave, seq: (prev?.seq ?? 0) + 1 }));
          }}
          onInjectRouteString={(route) => {
            setChaosRouteTrigger((prev) => ({ route, seq: (prev?.seq ?? 0) + 1 }));
          }}
          onInjectSentinelDrone={(drone) => {
            setChaosDroneTrigger((prev) => ({ drone, seq: (prev?.seq ?? 0) + 1 }));
          }}
          onInjectSurgeCharge={(spec) => {
            setChaosChargeTrigger((prev) => ({ ...spec, seq: (prev?.seq ?? 0) + 1 }));
          }}
          onInjectScannerStream={(stream) => {
            setChaosSignalTrigger((prev) => ({ stream, seq: (prev?.seq ?? 0) + 1 }));
          }}
          onInjectRadarRows={(rows) => {
            setChaosRowsTrigger((prev) => ({ rows, seq: (prev?.seq ?? 0) + 1 }));
          }}
          onInjectVaultCase={(spec) => {
            setChaosVaultTrigger((prev) => ({ ...spec, seq: (prev?.seq ?? 0) + 1 }));
          }}
          onInjectSquadronPair={(pair) => {
            setChaosSquadronTrigger((prev) => ({ ...pair, seq: (prev?.seq ?? 0) + 1 }));
          }}
          onImportState={(next) => {
            setState(next);
            setGmOpen(false);
          }}
          onResetAll={() => {
            setState(createInitialState());
            setActiveChapterId(null);
            setGmOpen(false);
          }}
        />
      )}

      <JoinClassModal
        open={joinModalOpen}
        initialRoomCode={initialParams.current.urlRoom || studentProfile.roomCode || ''}
        initialName={studentProfile.name}
        activeSession={
          joinedRoom
            ? {
                roomCode: joinedRoom.roomCode,
                name: joinedRoom.name,
                transportStatus: studentTransport,
              }
            : null
        }
        lang={state.lang}
        onJoin={handleJoinClass}
        onLeave={handleLeaveClass}
        onReconnect={() => studentClientRef.current?.reconnectNow()}
        onClose={() => setJoinModalOpen(false)}
      />

      {role === 'student' && remoteToast && (
        <div className="remote-sync-toast" role="status">
          <Radio size={14} />
          <span>{remoteToast}</span>
        </div>
      )}

      {role === 'student' && joinedRoom && remoteLocked && (
        <div className="class-lock-overlay" role="dialog" aria-modal="true" aria-label="Classroom Attention Lock">
          <div className="class-lock-card">
            <div className="class-lock-icon">
              <Lock size={28} />
            </div>
            <span className="class-lock-eyebrow">
              {t({ en: 'ROOM', zh: '教室' }, state.lang)} {joinedRoom.roomCode} · {joinedRoom.name}
            </span>
            <h2>
              {t({ en: 'EYES ON PROJECTOR', zh: '請抬頭看投影幕' }, state.lang)}
            </h2>
            <p>
              {t(
                {
                  en: 'The teacher paused student terminals to walk through a concept on the main screen.',
                  zh: '老師暫停了學生端操作，請專心觀看大螢幕示範講解。',
                },
                state.lang,
              )}
            </p>
            <button
              type="button"
              className="class-lock-leave"
              onClick={() => {
                sound.click();
                handleLeaveClass();
              }}
            >
              <LogOut size={13} />
              <span>{t({ en: 'Leave Classroom', zh: '離開課堂' }, state.lang)}</span>
            </button>
          </div>
        </div>
      )}

      <CutInBanner cutIn={cutIn} onDone={() => setCutIn(null)} />
    </div>
  );
};

export default App;
