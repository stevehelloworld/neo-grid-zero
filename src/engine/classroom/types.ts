import type { ReactorWaveSpec } from '../../game/chapters/ch01Reactor';
import type { MarketChaosWave } from '../../game/chapters/ch02Market';
import type { CampaignState, RankGrade } from '../../game/store';
import type { DroneSpec, PhaseId } from '../../game/types';

export type ChaosPayload =
  | { kind: 'reactor'; wave: ReactorWaveSpec }
  | { kind: 'market'; wave: MarketChaosWave }
  | { kind: 'route'; route: string }
  | { kind: 'drone'; drone: DroneSpec }
  | { kind: 'surge'; spec: { start: number; gain: number; target: number } }
  | { kind: 'scanner'; stream: string }
  | { kind: 'radar'; rows: number }
  | { kind: 'vault'; spec: { id: string; startEnergy: number; drainAmount: number } }
  | { kind: 'squadron'; pair: { aName: string; aPower: number; bName: string; bPower: number } };

export interface StudentSnapshot {
  studentId: string;
  name: string;
  activeChapterId: number | null;
  activePhase: PhaseId;
  campaignState: CampaignState;
  connectedAt: number;
  lastSeenAt: number;
  online: boolean;
}

export type TransportStatus = 'connecting' | 'reconnecting' | 'ready' | 'local-only' | 'error';

export type ClassroomMessage =
  | {
      type: 'student:hello';
      msgId: string;
      sentAt: number;
      snapshot: Omit<StudentSnapshot, 'online' | 'lastSeenAt'>;
    }
  | {
      type: 'student:state';
      msgId: string;
      sentAt: number;
      snapshot: Omit<StudentSnapshot, 'online' | 'lastSeenAt'>;
    }
  | {
      type: 'student:bye';
      msgId: string;
      sentAt: number;
      studentId: string;
    }
  | {
      type: 'teacher:welcome';
      msgId: string;
      sentAt: number;
      studentId: string;
      locked: boolean;
      lockedMessage?: string;
    }
  | {
      type: 'teacher:jump';
      msgId: string;
      sentAt: number;
      chapterId: number | null;
      phase?: PhaseId;
    }
  | {
      type: 'teacher:chaos';
      msgId: string;
      sentAt: number;
      payload: ChaosPayload;
    }
  | {
      type: 'teacher:lock';
      msgId: string;
      sentAt: number;
      locked: boolean;
      message?: string;
    };

export type ChapterCellState = 'unstarted' | 'recon' | 'breach' | 'battle' | 'cleared' | 'stuck';

export interface ChapterCellSummary {
  state: ChapterCellState;
  rank: RankGrade | null;
  mistakes: number;
  cleared: boolean;
}

const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Generate a 4-character human-friendly room code (omits O/0/I/1/L). */
export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_ALPHABET[Math.floor(rng() * ROOM_ALPHABET.length)];
  }
  return code;
}

/** Normalize user-entered room codes by uppercasing and stripping non-alphanumeric chars. */
export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

/** Build a deep link that opens Student Mode straight into the specified room. */
export function buildJoinUrl(roomCode: string, origin?: string, pathname?: string): string {
  const code = normalizeRoomCode(roomCode);
  const resolvedOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://example.com');
  const resolvedPath =
    pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  return `${resolvedOrigin}${resolvedPath}?room=${encodeURIComponent(code)}`;
}

/** Derive compact progress matrix status for a single student and chapter. */
export function summarizeStudentChapter(
  snapshot: StudentSnapshot,
  chapterId: number,
): ChapterCellSummary {
  const ch = snapshot.campaignState.chapters[chapterId];
  const isActive = snapshot.activeChapterId === chapterId;
  if (!ch) {
    if (isActive) {
      return {
        state: snapshot.activePhase === 'battle' ? 'battle' : snapshot.activePhase === 'breach' ? 'breach' : 'recon',
        rank: null,
        mistakes: 0,
        cleared: false,
      };
    }
    return { state: 'unstarted', rank: null, mistakes: 0, cleared: false };
  }

  const mistakes = (ch.breachMistakes ?? 0) + (ch.battleMistakes ?? 0);
  const cleared = Boolean(ch.rank) || ch.completedPhases.includes('debrief') || ch.completedPhases.includes('battle');

  if (cleared) {
    return {
      state: 'cleared',
      rank: ch.rank ?? null,
      mistakes,
      cleared: true,
    };
  }

  if (mistakes >= 3) {
    return {
      state: 'stuck',
      rank: ch.rank ?? null,
      mistakes,
      cleared: false,
    };
  }

  const hasDrafts = Object.values(ch.codeDrafts ?? {}).some((v) => v.trim().length > 0);
  const hasEncounterClear = Object.values(ch.encounterCleared ?? {}).some(Boolean);
  if (ch.breachCleared || hasEncounterClear || (isActive && snapshot.activePhase === 'battle') || hasDrafts) {
    return { state: 'battle', rank: ch.rank ?? null, mistakes, cleared: false };
  }
  if (ch.reconDone || (isActive && snapshot.activePhase === 'breach')) {
    return { state: 'breach', rank: ch.rank ?? null, mistakes, cleared: false };
  }
  if (isActive && snapshot.activePhase === 'recon') {
    return { state: 'recon', rank: ch.rank ?? null, mistakes, cleared: false };
  }

  return { state: 'unstarted', rank: ch.rank ?? null, mistakes, cleared: false };
}

/** Format a deterministic student telemetry CSV export for teachers. */
export function exportRosterCsv(students: StudentSnapshot[]): string {
  const header = [
    'Name',
    'Online',
    'ActiveChapter',
    'ActivePhase',
    'ClearedCount',
    'ChipsCount',
    'TotalMistakes',
    'Ch01',
    'Ch02',
    'Ch03',
    'Ch04',
    'Ch05',
    'Ch06',
    'Ch07',
    'Ch08',
    'Ch09',
  ];
  const escape = (val: string | number | null) => {
    const s = val == null ? '' : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = students.map((st) => {
    const summaries = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => summarizeStudentChapter(st, id));
    const clearedCount = summaries.filter((s) => s.cleared).length;
    const totalMistakes = summaries.reduce((acc, s) => acc + s.mistakes, 0);
    const chCells = summaries.map((sum) => {
      if (sum.cleared) return sum.rank ?? 'CLR';
      return `${sum.state}${sum.mistakes > 0 ? `(${sum.mistakes})` : ''}`;
    });
    return [
      st.name,
      st.online ? 'online' : 'offline',
      st.activeChapterId ?? 'map',
      st.activeChapterId ? st.activePhase : '-',
      clearedCount,
      st.campaignState.unlockedChips.length,
      totalMistakes,
      ...chCells,
    ]
      .map(escape)
      .join(',');
  });
  return [header.join(','), ...rows].join('\n');
}
