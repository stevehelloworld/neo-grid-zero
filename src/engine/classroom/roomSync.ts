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

const PEER_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

const TEACHER_BACKOFF_MS = [1500, 3000, 5000, 8000, 10000];
const STUDENT_BACKOFF_MS = [2000, 3500, 5500, 8000, 10000];
const STUDENT_ACK_TIMEOUT_MS = 4500;
const STUDENT_HEARTBEAT_MS = 8000;
const TEACHER_STALE_MS = 35000;

interface PeerConnHandle {
  peer: string;
  open?: boolean;
  on: (ev: string, cb: (arg?: unknown) => void) => void;
  send: (data: unknown) => void;
  close?: () => void;
}

interface PeerNodeHandle {
  on: (ev: string, cb: (arg?: unknown) => void) => void;
  connect?: (id: string, opts?: { reliable?: boolean }) => PeerConnHandle;
  reconnect?: () => void;
  destroy: () => void;
  disconnected?: boolean;
  destroyed?: boolean;
}

export interface TeacherHostCallbacks {
  onRosterChange: (students: StudentSnapshot[]) => void;
  onStatusChange?: (status: TransportStatus) => void;
}

export class TeacherRoomHost {
  readonly roomCode: string;
  private callbacks: TeacherHostCallbacks;
  private channel: BroadcastChannel | null = null;
  private peer: PeerNodeHandle | null = null;
  private connections = new Map<string, PeerConnHandle>();
  private roster: Record<string, StudentSnapshot>;
  private seenIds: string[] = [];
  private sweepTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryAttempt = 0;
  private beforeUnloadHandler: (() => void) | null = null;
  private onlineHandler: (() => void) | null = null;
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

    if (typeof setInterval !== 'undefined') {
      this.sweepTimer = setInterval(() => this.sweepOfflineStudents(), 10000);
    }

    if (typeof window !== 'undefined') {
      this.beforeUnloadHandler = () => this.destroy();
      this.onlineHandler = () => {
        if (!this.destroyed && this.status !== 'ready') {
          this.retryAttempt = 0;
          void this.initPeer();
        }
      };
      window.addEventListener('beforeunload', this.beforeUnloadHandler);
      window.addEventListener('online', this.onlineHandler);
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

  private clearRetryTimer() {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private schedulePeerRetry() {
    if (this.destroyed || typeof window === 'undefined' || this.retryTimer !== null) return;
    const delay = TEACHER_BACKOFF_MS[Math.min(this.retryAttempt, TEACHER_BACKOFF_MS.length - 1)];
    this.retryAttempt++;
    this.setStatus('reconnecting');
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.destroyed) {
        void this.initPeer();
      }
    }, delay);
  }

  private cleanupPeer() {
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.peer = null;
  }

  private async initPeer() {
    if (typeof window === 'undefined' || this.destroyed) {
      this.setStatus('local-only');
      return;
    }
    this.clearRetryTimer();
    this.cleanupPeer();
    try {
      const mod = await import('peerjs');
      const PeerCtor = mod.Peer ?? (mod.default as unknown as typeof mod.Peer);
      if (!PeerCtor || this.destroyed) {
        this.setStatus('local-only');
        return;
      }
      const peer = new (PeerCtor as unknown as new (
        id: string,
        opts: { config: { iceServers: typeof PEER_ICE_SERVERS } },
      ) => PeerNodeHandle)(`neo-grid-room-${this.roomCode}`, {
        config: { iceServers: PEER_ICE_SERVERS },
      });
      this.peer = peer;

      peer.on('open', () => {
        if (this.destroyed || this.peer !== peer) return;
        this.retryAttempt = 0;
        this.clearRetryTimer();
        this.setStatus('ready');
      });

      peer.on('connection', (rawConn) => {
        if (this.destroyed || this.peer !== peer) return;
        const connAny = rawConn as PeerConnHandle;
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

      peer.on('disconnected', () => {
        if (this.destroyed || this.peer !== peer) return;
        this.setStatus('reconnecting');
        try {
          if (peer.reconnect && !peer.destroyed) {
            peer.reconnect();
            return;
          }
        } catch {
          // Fall through to scheduled peer re-init
        }
        this.schedulePeerRetry();
      });

      peer.on('close', () => {
        if (this.destroyed || this.peer !== peer) return;
        this.peer = null;
        this.schedulePeerRetry();
      });

      peer.on('error', () => {
        if (this.destroyed || this.peer !== peer) return;
        // e.g. stale unavailable-id right after page reload -> tear down and retry
        this.cleanupPeer();
        this.schedulePeerRetry();
      });
    } catch {
      if (!this.destroyed) {
        this.schedulePeerRetry();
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
      if (st.online && now - st.lastSeenAt > TEACHER_STALE_MS) {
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
    if (this.destroyed) return;
    this.destroyed = true;
    this.clearRetryTimer();
    if (this.sweepTimer !== null) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    if (typeof window !== 'undefined') {
      if (this.beforeUnloadHandler) {
        window.removeEventListener('beforeunload', this.beforeUnloadHandler);
        this.beforeUnloadHandler = null;
      }
      if (this.onlineHandler) {
        window.removeEventListener('online', this.onlineHandler);
        this.onlineHandler = null;
      }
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
    this.cleanupPeer();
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
  private peer: PeerNodeHandle | null = null;
  private conn: PeerConnHandle | null = null;
  private peerReady = false;
  private welcomeReceived = false;
  private seenIds: string[] = [];
  private connectedAt = Date.now();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private ackTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private latestState: {
    activeChapterId: number | null;
    activePhase: PhaseId;
    campaignState: CampaignState;
  } | null = null;
  private destroyed = false;
  private beforeUnloadHandler: (() => void) | null = null;
  private onlineHandler: (() => void) | null = null;
  private visibilityHandler: (() => void) | null = null;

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
    }

    this.setStatus('connecting');

    if (typeof setInterval !== 'undefined') {
      this.heartbeatTimer = setInterval(() => {
        if (this.destroyed) return;
        if (this.latestState) {
          if (!this.welcomeReceived) {
            this.sendHello(this.latestState);
          } else {
            this.sendState(this.latestState);
          }
        }
        if (this.peerReady && (!this.conn || this.conn.open === false)) {
          this.connectToTeacher();
        }
      }, STUDENT_HEARTBEAT_MS);
    }

    if (typeof window !== 'undefined') {
      this.beforeUnloadHandler = () => {
        this.sendBye();
      };
      this.onlineHandler = () => {
        if (!this.destroyed && !this.welcomeReceived) {
          this.reconnectNow();
        }
      };
      window.addEventListener('beforeunload', this.beforeUnloadHandler);
      window.addEventListener('online', this.onlineHandler);
    }

    if (typeof document !== 'undefined') {
      this.visibilityHandler = () => {
        if (document.visibilityState === 'visible' && !this.destroyed) {
          if (!this.welcomeReceived || (this.peerReady && (!this.conn || this.conn.open === false))) {
            this.reconnectNow();
          } else if (this.latestState) {
            this.sendState(this.latestState);
          }
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }

    void this.initPeer();
  }

  private setStatus(next: TransportStatus) {
    this.callbacks.onStatusChange?.(next);
  }

  private clearAckTimer() {
    if (this.ackTimer !== null) {
      clearTimeout(this.ackTimer);
      this.ackTimer = null;
    }
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private armAckTimer() {
    if (this.destroyed || this.welcomeReceived || this.ackTimer !== null) return;
    if (typeof setTimeout === 'undefined') return;
    this.ackTimer = setTimeout(() => {
      this.ackTimer = null;
      if (!this.destroyed && !this.welcomeReceived) {
        this.setStatus('reconnecting');
        this.scheduleReconnect();
      }
    }, STUDENT_ACK_TIMEOUT_MS);
  }

  private scheduleReconnect() {
    if (this.destroyed || this.welcomeReceived || this.reconnectTimer !== null) return;
    if (typeof window === 'undefined' && typeof setTimeout === 'undefined') return;
    const delay = STUDENT_BACKOFF_MS[Math.min(this.reconnectAttempt, STUDENT_BACKOFF_MS.length - 1)];
    this.reconnectAttempt++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.destroyed || this.welcomeReceived) return;
      if (this.latestState) {
        this.sendHello(this.latestState);
      }
      if (this.peerReady && this.peer && !this.peer.destroyed && !this.peer.disconnected) {
        this.connectToTeacher();
      } else if (this.peer && this.peer.disconnected && !this.peer.destroyed && this.peer.reconnect) {
        try {
          this.peer.reconnect();
        } catch {
          void this.initPeer();
        }
      } else {
        void this.initPeer();
      }
    }, delay);
  }

  private closeConn() {
    try {
      this.conn?.close?.();
    } catch {
      // ignore
    }
    this.conn = null;
  }

  private cleanupPeer() {
    this.closeConn();
    this.peerReady = false;
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.peer = null;
  }

  private connectToTeacher() {
    if (this.destroyed || !this.peer || !this.peer.connect || this.peer.destroyed) return;
    this.closeConn();
    try {
      const conn = this.peer.connect(`neo-grid-room-${this.roomCode}`, { reliable: true });
      this.conn = conn;
      conn.on('open', () => {
        if (this.destroyed || this.conn !== conn) return;
        this.reconnectAttempt = 0;
        this.clearReconnectTimer();
        if (this.latestState) {
          this.sendHello(this.latestState);
        }
        if (!this.welcomeReceived) {
          this.armAckTimer();
        }
      });
      conn.on('data', (data) => {
        this.handleIncomingMessage(data as ClassroomMessage);
      });
      conn.on('close', () => {
        if (this.destroyed || this.conn !== conn) return;
        this.conn = null;
        this.welcomeReceived = false;
        this.setStatus('reconnecting');
        this.scheduleReconnect();
      });
      conn.on('error', () => {
        if (this.destroyed || this.conn !== conn) return;
        this.conn = null;
        this.welcomeReceived = false;
        this.setStatus('reconnecting');
        this.scheduleReconnect();
      });
    } catch {
      if (!this.destroyed) {
        this.setStatus('reconnecting');
        this.scheduleReconnect();
      }
    }
  }

  private async initPeer() {
    if (typeof window === 'undefined' || this.destroyed) return;
    this.clearReconnectTimer();
    this.cleanupPeer();
    try {
      const mod = await import('peerjs');
      const PeerCtor = mod.Peer ?? (mod.default as unknown as typeof mod.Peer);
      if (!PeerCtor || this.destroyed) return;
      const peer = new (PeerCtor as unknown as new (opts: {
        config: { iceServers: typeof PEER_ICE_SERVERS };
      }) => PeerNodeHandle)({
        config: { iceServers: PEER_ICE_SERVERS },
      });
      this.peer = peer;

      peer.on('open', () => {
        if (this.destroyed || this.peer !== peer) return;
        this.peerReady = true;
        this.connectToTeacher();
      });

      peer.on('disconnected', () => {
        if (this.destroyed || this.peer !== peer) return;
        this.peerReady = false;
        if (!this.welcomeReceived) {
          this.setStatus('reconnecting');
        }
        this.scheduleReconnect();
      });

      peer.on('close', () => {
        if (this.destroyed || this.peer !== peer) return;
        this.peerReady = false;
        this.peer = null;
        this.welcomeReceived = false;
        this.setStatus('reconnecting');
        this.scheduleReconnect();
      });

      peer.on('error', () => {
        if (this.destroyed || this.peer !== peer) return;
        // peer-unavailable / network blip -> clean and schedule backoff retry
        if (!this.welcomeReceived) {
          this.setStatus('reconnecting');
        }
        this.scheduleReconnect();
      });
    } catch {
      if (!this.destroyed && !this.welcomeReceived) {
        this.setStatus('reconnecting');
        this.scheduleReconnect();
      }
    }
  }

  reconnectNow() {
    if (this.destroyed) return;
    this.welcomeReceived = false;
    this.reconnectAttempt = 0;
    this.clearReconnectTimer();
    this.clearAckTimer();
    this.setStatus('connecting');
    if (this.latestState) {
      this.sendHello(this.latestState);
    }
    if (this.peerReady && this.peer && !this.peer.destroyed && !this.peer.disconnected) {
      this.connectToTeacher();
    } else if (typeof window !== 'undefined') {
      void this.initPeer();
    }
    this.armAckTimer();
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
        this.welcomeReceived = true;
        this.reconnectAttempt = 0;
        this.clearAckTimer();
        this.clearReconnectTimer();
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
    if (!this.welcomeReceived) {
      this.armAckTimer();
    }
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
    this.clearAckTimer();
    this.clearReconnectTimer();
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (typeof window !== 'undefined') {
      if (this.beforeUnloadHandler) {
        window.removeEventListener('beforeunload', this.beforeUnloadHandler);
        this.beforeUnloadHandler = null;
      }
      if (this.onlineHandler) {
        window.removeEventListener('online', this.onlineHandler);
        this.onlineHandler = null;
      }
    }
    if (typeof document !== 'undefined' && this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    try {
      this.channel?.close();
    } catch {
      // ignore
    }
    this.channel = null;
    this.cleanupPeer();
  }
}
