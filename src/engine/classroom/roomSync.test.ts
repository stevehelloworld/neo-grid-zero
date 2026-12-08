import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../../game/store';
import { runSpotlightDraft } from '../../game/evaluateDraft';
import { StudentRoomClient, TeacherRoomHost } from './roomSync';
import {
  buildJoinUrl,
  exportRosterCsv,
  generateRoomCode,
  normalizeRoomCode,
  StudentSnapshot,
  summarizeStudentChapter,
} from './types';

class MockBroadcastChannel {
  static channels = new Map<string, Set<MockBroadcastChannel>>();
  name: string;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  closed = false;

  constructor(name: string) {
    this.name = name;
    const set = MockBroadcastChannel.channels.get(name) ?? new Set();
    set.add(this);
    MockBroadcastChannel.channels.set(name, set);
  }

  postMessage(data: unknown) {
    if (this.closed) return;
    const peers = MockBroadcastChannel.channels.get(this.name);
    if (!peers) return;
    for (const peer of peers) {
      if (peer !== this && !peer.closed && peer.onmessage) {
        peer.onmessage({ data } as MessageEvent);
      }
    }
  }

  close() {
    this.closed = true;
    MockBroadcastChannel.channels.get(this.name)?.delete(this);
  }
}

describe('classroom types & BroadcastChannel sync', () => {
  const origBC = globalThis.BroadcastChannel;

  afterEach(() => {
    MockBroadcastChannel.channels.clear();
    globalThis.BroadcastChannel = origBC;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('generates and normalizes unambiguous 4-char room codes and join URLs', () => {
    const code = generateRoomCode(() => 0.12);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
    expect(normalizeRoomCode(' k9-xp! ')).toBe('K9XP');
    expect(buildJoinUrl('k9xp', 'https://stevehelloworld.github.io', '/neo-grid-zero/')).toBe(
      'https://stevehelloworld.github.io/neo-grid-zero/?room=K9XP',
    );
  });

  it('summarizes student chapter status including stuck alerts and CSV export', () => {
    const state = createInitialState();
    state.chapters[4] = {
      completedPhases: ['recon', 'breach'],
      reconDone: true,
      breachCleared: true,
      breachMistakes: 1,
      battleMistakes: 3,
      codeDrafts: { sentinel: 'static String access() { return "WAIT"; }' },
      encounterCleared: {},
    };
    state.chapters[1] = {
      completedPhases: ['recon', 'breach', 'battle', 'debrief'],
      reconDone: true,
      breachCleared: true,
      rank: 'S',
      breachMistakes: 0,
      battleMistakes: 0,
      codeDrafts: {},
      encounterCleared: { swap: true, reactor: true },
    };

    const snap: StudentSnapshot = {
      studentId: 's1',
      name: 'Alex',
      activeChapterId: 4,
      activePhase: 'battle',
      campaignState: state,
      connectedAt: 1000,
      lastSeenAt: 2000,
      online: true,
    };

    expect(summarizeStudentChapter(snap, 1).state).toBe('cleared');
    expect(summarizeStudentChapter(snap, 1).rank).toBe('S');
    expect(summarizeStudentChapter(snap, 4).state).toBe('stuck');
    expect(summarizeStudentChapter(snap, 7).state).toBe('unstarted');

    const csv = exportRosterCsv([snap]);
    expect(csv).toContain('Alex,online,4,battle,1');
    expect(csv).toContain(',S,');
  });

  it('syncs join, state push, jump, chaos, and lock between TeacherRoomHost and StudentRoomClient', () => {
    globalThis.BroadcastChannel = MockBroadcastChannel as unknown as typeof BroadcastChannel;

    let latestRoster: StudentSnapshot[] = [];
    const onJump = vi.fn();
    const onChaos = vi.fn();
    const onLockChange = vi.fn();

    const teacher = new TeacherRoomHost('AB7K', {
      onRosterChange: (list) => {
        latestRoster = list;
      },
    });
    const student = new StudentRoomClient(
      { roomCode: 'AB7K', studentId: 'stu-1', name: 'Mina' },
      { onJump, onChaos, onLockChange },
    );

    const state = createInitialState();
    student.sendHello({ activeChapterId: 1, activePhase: 'recon', campaignState: state });

    expect(latestRoster).toHaveLength(1);
    expect(latestRoster[0].name).toBe('Mina');
    expect(latestRoster[0].online).toBe(true);
    expect(onLockChange).toHaveBeenCalledWith(false, undefined);

    teacher.sendJump(4, 'battle');
    expect(onJump).toHaveBeenCalledWith(4, 'battle');

    teacher.sendChaos({ kind: 'radar', rows: 6 });
    expect(onChaos).toHaveBeenCalledWith({ kind: 'radar', rows: 6 });

    teacher.sendLock(true, 'Watch the board');
    expect(onLockChange).toHaveBeenCalledWith(true, 'Watch the board');

    student.destroy();
    expect(latestRoster[0].online).toBe(false);
    teacher.destroy();
  });

  it('evaluates student code drafts cleanly in Spotlight for Ch.04 and Ch.07', () => {
    const ch04Valid = `static String access(int age, boolean trained, boolean mentor) {
      if (trained && age >= 16) return "CLEAR";
      if (mentor && age >= 13) return "PRACTICE";
      return "WAIT";
    }`;
    const res4 = runSpotlightDraft(4, 'sentinel', ch04Valid);
    expect(res4.passed).toBe(true);
    expect(res4.wavesCleared).toBe(3);

    const ch07Bad = `static String sweep(int rows) { return "#"; }`;
    const res7 = runSpotlightDraft(7, 'radar', ch07Bad);
    expect(res7.passed).toBe(false);
    expect(res7.primaryRun.ok).toBe(true);
  });

  it('tracks connecting -> reconnecting when teacher is absent and auto-handshakes when teacher opens later', () => {
    vi.useFakeTimers();
    globalThis.BroadcastChannel = MockBroadcastChannel as unknown as typeof BroadcastChannel;

    const statuses: string[] = [];
    let latestRoster: StudentSnapshot[] = [];

    const student = new StudentRoomClient(
      { roomCode: 'LATE', studentId: 'stu-late', name: 'LatePilot' },
      {
        onStatusChange: (st) => statuses.push(st),
        onJump: vi.fn(),
        onChaos: vi.fn(),
        onLockChange: vi.fn(),
      },
    );

    expect(statuses[0]).toBe('connecting');
    const state = createInitialState();
    student.sendHello({ activeChapterId: 2, activePhase: 'recon', campaignState: state });

    // Without a teacher, ACK timeout switches student from connecting -> reconnecting
    vi.advanceTimersByTime(4600);
    expect(statuses[statuses.length - 1]).toBe('reconnecting');

    // Now teacher opens the room late; next heartbeat/reconnect hands over student:hello -> teacher:welcome
    const teacher = new TeacherRoomHost('LATE', {
      onRosterChange: (list) => {
        latestRoster = list;
      },
    });

    vi.advanceTimersByTime(8000);
    expect(latestRoster).toHaveLength(1);
    expect(latestRoster[0].name).toBe('LatePilot');
    expect(statuses[statuses.length - 1]).toBe('ready');

    // Manual reconnectNow also cleanly re-handshakes
    student.reconnectNow();
    expect(statuses[statuses.length - 1]).toBe('ready');

    student.destroy();
    teacher.destroy();
  });
});
