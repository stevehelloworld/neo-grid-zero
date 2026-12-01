import type { CampaignState } from '../../game/store';
import type { PhaseId } from '../../game/types';
import {
  ChaosPayload,
  ClassroomMessage,
  normalizeRoomCode,
  StudentSnapshot,
  TransportStatus,
} from './types';

function makeMsgId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function getRosterStorageKey(roomCode: string): string {
  return `neo-grid-teacher-roster-${normalizeRoomCode(roomCode)}`;
}

function loadSavedRoster(roomCode: string): Record<string, StudentSnapshot> {
  if (typeof sessionStorage === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(getRosterStorageKey(roomCode));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StudentSnapshot>;
    const normalized: Record<string, StudentSnapshot> = {};
    for (const [id, snap] of Object.entries(parsed)) {
      normalized[id] = { ...snap, online: false };
    }
    return normalized;
  } catch {
    return {};
  }
}

function saveRoster(roomCode: string, roster: Record<string, StudentSnapshot>): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(getRosterStorageKey(roomCode), JSON.stringify(roster));
  } catch {
    // Ignore storage quota errors
  }
}

export interface TeacherHostCallbacks {
  onRosterChange: (students: StudentSnapshot[]) => void;
  onStatusChange?: (status: TransportStatus) => void;
}

export class TeacherRoomHost {
  readonly roomCode: string;
  private callbacks: TeacherHostCallbacks;
  private channel: BroadcastChannel | null = null;
  private peer: { destroy: () => void } | null = null;
  private connections = new Map<string, { send: (data: unknown) => void; close?: () => void; open?: boolean }>();
  private roster: Record<string, StudentSnapshot>;
  private seenIds: string[] = [];
  private sweepTimer: number | null = null;
  private destroyed = false;
  private locked = false;
  private lockedMessage?: string;
  private status: TransportStatus = 'connecting';

  constructor(roomCode: string, callbacks: TeacherHostCallbacks) {
    this.roomCode = normalizeRoomCode(roomCode);
    this.callbacks = callbacks;
    this.roster = loadSavedRoster(this.roomCode);

    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(`neo-grid-room-${this.roomCode}`);
      this.channel.onmessage = (ev: MessageEvent) => {
        this.handleIncomingMessage(ev.data as ClassroomMessage);
      };
    }

    if (typeof window !== 'undefined') {
      this.sweepTimer = window.setInterval(() => this.sweepOfflineStudents(), 10000);
    }

    // Emit initial restored roster on next tick so subscribers are mounted
    queueMicrotask(() => {
      if (!this.destroyed) {
        this.emitRoster();
      }
    });

    void this.initPeer();
  }

  private setStatus(next: TransportStatus) {
    this.status = next;
    this.callbacks.onStatusChange?.(next);
  }

  private async initPeer() {
    if (typeof window === 'undefined') {
      this.setStatus('local-only');
      return;
    }
    try {
      const mod = await import('peerjs');
      const PeerCtor = mod.Peer ?? (mod.default as unknown as typeof mod.Peer);
      if (!PeerCtor || this.destroyed) {
        this.setStatus('local-only');
        return;
      }
      const peer = new PeerCtor(`neo-grid-room-${this.roomCode}`);
      const peerEvents = peer as unknown as {
        on: (ev: string, cb: (arg: unknown) => void) => void;
        destroy: () => void;
      };
      this.peer = peerEvents;

      peerEvents.on('open', () => {
        if (!this.destroyed) this.setStatus('ready');
      });

      peerEvents.on('connection', (rawConn) => {
        if (this.destroyed) return;
        const connAny = rawConn as unknown as {
          peer: string;
          open?: boolean;
          on: (ev: string, cb: (arg?: unknown) => void) => void;
          send: (data: unknown) => void;
          close?: () => void;
        };
        this.connections.set(connAny.peer, connAny);
        connAny.on('data', (data) => {
          this.handleIncomingMessage(data as ClassroomMessage, connAny.peer);
        });
        connAny.on('close', () => {
          this.connections.delete(connAny.peer);
        });
        connAny.on('error', () => {
          this.connections.delete(connAny.peer);
        });
      });

      peerEvents.on('error', () => {
        if (!this.destroyed && this.status !== 'ready') {
          this.setStatus('local-only');
        }
      });
    } catch {
      if (!this.destroyed) this.setStatus('local-only');
    }
  }

  private isDuplicate(msgId?: string): boolean {
    if (!msgId) return false;
    if (this.seenIds.includes(msgId)) return true;
    this.seenIds.push(msgId);
    if (this.seenIds.length > 250) {
      this.seenIds.shift();
    }
    return false;
  }

  private handleIncomingMessage(msg: ClassroomMessage | null | undefined, _peerId?: string) {
    if (this.destroyed || !msg || typeof msg !== 'object' || !('type' in msg)) return;
    if (this.isDuplicate(msg.msgId)) return;

    const now = Date.now();
    if (msg.type === 'student:hello' || msg.type === 'student:state') {
      const existing = this.roster[msg.snapshot.studentId];
      this.roster[msg.snapshot.studentId] = {
        ...msg.snapshot,
        connectedAt: existing?.connectedAt ?? msg.snapshot.connectedAt ?? now,
        lastSeenAt: now,
        online: true,
      };
      saveRoster(this.roomCode, this.roster);
      this.emitRoster();

      if (msg.type === 'student:hello') {
        this.broadcast({
          type: 'teacher:welcome',
          msgId: makeMsgId(),
          sentAt: now,
          studentId: msg.snapshot.studentId,
          locked: this.locked,
          lockedMessage: this.lockedMessage,
        });
      }
    } else if (msg.type === 'student:bye') {
      const existing = this.roster[msg.studentId];
      if (existing) {
        this.roster[msg.studentId] = { ...existing, online: false, lastSeenAt: now };
        saveRoster(this.roomCode, this.roster);
        this.emitRoster();
      }
    }
  }

  private sweepOfflineStudents() {
    const now = Date.now();
    let changed = false;
    for (const [id, st] of Object.entries(this.roster)) {
      if (st.online && now - st.lastSeenAt > 30000) {
        this.roster[id] = { ...st, online: false };
        changed = true;
      }
    }
    if (changed) {
      saveRoster(this.roomCode, this.roster);
      this.emitRoster();
    }
  }

  private emitRoster() {
    const list = Object.values(this.roster).sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.connectedAt - b.connectedAt;
    });
    this.callbacks.onRosterChange(list);
  }

  private broadcast(msg: ClassroomMessage) {
    if (this.destroyed) return;
    try {
      this.channel?.postMessage(msg);
    } catch {
      // BroadcastChannel closed
    }
    for (const conn of this.connections.values()) {
      try {
        if (conn.open !== false) {
          conn.send(msg);
        }
      } catch {
        // Peer data channel not ready
      }
    }
  }

  sendJump(chapterId: number | null, phase?: PhaseId) {
    this.broadcast({
      type: 'teacher:jump',
      msgId: makeMsgId(),
      sentAt: Date.now(),
      chapterId,
      phase,
    });
  }

  sendChaos(payload: ChaosPayload) {
    this.broadcast({
      type: 'teacher:chaos',
      msgId: makeMsgId(),
      sentAt: Date.now(),
      payload,
    });
  }

  sendLock(locked: boolean, message?: string) {
    this.locked = locked;
    this.lockedMessage = message;
    this.broadcast({
      type: 'teacher:lock',
      msgId: makeMsgId(),
      sentAt: Date.now(),
      locked,
      message,
    });
  }

  clearOfflineStudents() {
    const next: Record<string, StudentSnapshot> = {};
    for (const [id, st] of Object.entries(this.roster)) {
      if (st.online) next[id] = st;
    }
    this.roster = next;
    saveRoster(this.roomCode, this.roster);
    this.emitRoster();
  }

  getStudents(): StudentSnapshot[] {
    return Object.values(this.roster);
  }

  destroy() {
    this.destroyed = true;
    if (this.sweepTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    try {
      this.channel?.close();
    } catch {
      // ignore
    }
    this.channel = null;
    for (const conn of this.connections.values()) {
      try {
        conn.close?.();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.peer = null;
  }
}

export interface StudentClientCallbacks {
  onStatusChange?: (status: TransportStatus) => void;
  onJump: (chapterId: number | null, phase?: PhaseId) => void;
  onChaos: (payload: ChaosPayload) => void;
  onLockChange: (locked: boolean, message?: string) => void;
}

export class StudentRoomClient {
  readonly roomCode: string;
  readonly studentId: string;
  readonly name: string;
  private callbacks: StudentClientCallbacks;
  private channel: BroadcastChannel | null = null;
  private peer: { destroy: () => void } | null = null;
  private conn: { send: (data: unknown) => void; close?: () => void; open?: boolean } | null = null;
  private seenIds: string[] = [];
  private connectedAt = Date.now();
  private heartbeatTimer: number | null = null;
  private latestState: {
    activeChapterId: number | null;
    activePhase: PhaseId;
    campaignState: CampaignState;
  } | null = null;
  private destroyed = false;
  private status: TransportStatus = 'connecting';
  private beforeUnloadHandler: (() => void) | null = null;

  constructor(
    opts: { roomCode: string; studentId: string; name: string },
    callbacks: StudentClientCallbacks,
  ) {
    this.roomCode = normalizeRoomCode(opts.roomCode);
    this.studentId = opts.studentId;
    this.name = opts.name.trim() || 'Pilot';
    this.callbacks = callbacks;

    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(`neo-grid-room-${this.roomCode}`);
      this.channel.onmessage = (ev: MessageEvent) => {
        this.handleIncomingMessage(ev.data as ClassroomMessage);
      };
      this.setStatus('local-only');
    }

    if (typeof window !== 'undefined') {
      this.beforeUnloadHandler = () => {
        this.sendBye();
      };
      window.addEventListener('beforeunload', this.beforeUnloadHandler);
      this.heartbeatTimer = window.setInterval(() => {
        if (this.latestState) {
          this.sendState(this.latestState);
        }
      }, 8000);
    }

    void this.initPeer();
  }

  private setStatus(next: TransportStatus) {
    this.status = next;
    this.callbacks.onStatusChange?.(next);
  }

  private async initPeer() {
    if (typeof window === 'undefined') return;
    try {
      const mod = await import('peerjs');
      const PeerCtor = mod.Peer ?? (mod.default as unknown as typeof mod.Peer);
      if (!PeerCtor || this.destroyed) return;
      const peer = new PeerCtor();
      this.peer = peer as unknown as typeof this.peer;

      peer.on('open', () => {
        if (this.destroyed) return;
        const conn = peer.connect(`neo-grid-room-${this.roomCode}`, { reliable: true });
        const connAny = conn as unknown as {
          open?: boolean;
          on: (ev: string, cb: (arg?: unknown) => void) => void;
          send: (data: unknown) => void;
          close?: () => void;
        };
        this.conn = connAny;
        connAny.on('open', () => {
          if (this.destroyed) return;
          this.setStatus('ready');
          if (this.latestState) {
            this.sendHello(this.latestState);
          }
        });
        connAny.on('data', (data) => {
          this.handleIncomingMessage(data as ClassroomMessage);
        });
        connAny.on('close', () => {
          if (!this.destroyed) {
            this.setStatus('local-only');
          }
        });
        connAny.on('error', () => {
          if (!this.destroyed && this.status !== 'ready') {
            this.setStatus('local-only');
          }
        });
      });

      peer.on('error', () => {
        if (!this.destroyed && this.status !== 'ready') {
          this.setStatus('local-only');
        }
      });
    } catch {
      if (!this.destroyed) {
        this.setStatus('local-only');
      }
    }
  }

  private isDuplicate(msgId?: string): boolean {
    if (!msgId) return false;
    if (this.seenIds.includes(msgId)) return true;
    this.seenIds.push(msgId);
    if (this.seenIds.length > 250) {
      this.seenIds.shift();
    }
    return false;
  }

  private handleIncomingMessage(msg: ClassroomMessage | null | undefined) {
    if (this.destroyed || !msg || typeof msg !== 'object' || !('type' in msg)) return;
    if (this.isDuplicate(msg.msgId)) return;

    if (msg.type === 'teacher:welcome') {
      if (msg.studentId === this.studentId) {
        this.setStatus('ready');
        this.callbacks.onLockChange(msg.locked, msg.lockedMessage);
      }
    } else if (msg.type === 'teacher:jump') {
      this.callbacks.onJump(msg.chapterId, msg.phase);
    } else if (msg.type === 'teacher:chaos') {
      this.callbacks.onChaos(msg.payload);
    } else if (msg.type === 'teacher:lock') {
      this.callbacks.onLockChange(msg.locked, msg.message);
    }
  }

  private emit(msg: ClassroomMessage) {
    if (this.destroyed) return;
    try {
      this.channel?.postMessage(msg);
    } catch {
      // ignore
    }
    try {
      if (this.conn && this.conn.open !== false) {
        this.conn.send(msg);
      }
    } catch {
      // ignore
    }
  }

  sendHello(snapshotState: {
    activeChapterId: number | null;
    activePhase: PhaseId;
    campaignState: CampaignState;
  }) {
    this.latestState = snapshotState;
    this.emit({
      type: 'student:hello',
      msgId: makeMsgId(),
      sentAt: Date.now(),
      snapshot: {
        studentId: this.studentId,
        name: this.name,
        activeChapterId: snapshotState.activeChapterId,
        activePhase: snapshotState.activePhase,
        campaignState: snapshotState.campaignState,
        connectedAt: this.connectedAt,
      },
    });
  }

  sendState(snapshotState: {
    activeChapterId: number | null;
    activePhase: PhaseId;
    campaignState: CampaignState;
  }) {
    this.latestState = snapshotState;
    this.emit({
      type: 'student:state',
      msgId: makeMsgId(),
      sentAt: Date.now(),
      snapshot: {
        studentId: this.studentId,
        name: this.name,
        activeChapterId: snapshotState.activeChapterId,
        activePhase: snapshotState.activePhase,
        campaignState: snapshotState.campaignState,
        connectedAt: this.connectedAt,
      },
    });
  }

  sendBye() {
    this.emit({
      type: 'student:bye',
      msgId: makeMsgId(),
      sentAt: Date.now(),
      studentId: this.studentId,
    });
  }

  destroy() {
    if (this.destroyed) return;
    this.sendBye();
    this.destroyed = true;
    if (this.heartbeatTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.beforeUnloadHandler && typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.beforeUnloadHandler);
      this.beforeUnloadHandler = null;
    }
    try {
      this.channel?.close();
    } catch {
      // ignore
    }
    this.channel = null;
    try {
      this.conn?.close?.();
    } catch {
      // ignore
    }
    this.conn = null;
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.peer = null;
  }
}
