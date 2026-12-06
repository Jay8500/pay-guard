import { readFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { PayEvent, ProviderName } from './types.js';

type IdState = 'processing' | 'retrying' | 'done';

interface ReplayEntry {
  provider: ProviderName;
  body: unknown;
  at: number;
}

const MAX_IDS = 50_000;
const MAX_REPLAY = 200;
const REPLAY_TTL_MS = 60 * 60_000;

/**
 * Everything Pay Guard remembers, in memory:
 *  - events: newest-last ring of normalised events (masked payloads), capped at `capacity`
 *  - ids: event id → processing / retrying / done, for duplicate blocking (capped, oldest dropped)
 *  - replay: the unmasked parsed body of recent events, ONLY in memory and never sent or saved,
 *    so a failed delivery can be retried or replayed (dropped after 1 hour or 200 entries)
 * Optional: events + ids are saved to a JSON file and loaded again on restart.
 */
export class EventStore {
  private events: PayEvent[] = [];
  private readonly ids = new Map<string, IdState>();
  private readonly replay = new Map<string, ReplayEntry>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private capacity: number,
    private readonly persistPath?: string,
  ) {
    if (persistPath) this.load();
  }

  setCapacity(n: number): void {
    this.capacity = n;
    if (this.events.length > n) this.events = this.events.slice(-n);
  }

  get size(): number {
    return this.events.length;
  }

  all(): PayEvent[] {
    return this.events.slice();
  }

  find(eventKey: string): PayEvent | undefined {
    for (let i = this.events.length - 1; i >= 0; i--) if (this.events[i]!.id === eventKey) return this.events[i];
    return undefined;
  }

  add(e: PayEvent): void {
    this.events.push(e);
    if (this.events.length > this.capacity) this.events.splice(0, this.events.length - this.capacity);
    this.scheduleSave();
  }

  /** Call after changing a stored event in place (e.g. a retry finished). */
  touched(): void {
    this.scheduleSave();
  }

  idState(key: string): IdState | undefined {
    return this.ids.get(key);
  }

  setId(key: string, state: IdState | undefined): void {
    if (state === undefined) this.ids.delete(key);
    else {
      this.ids.delete(key);
      this.ids.set(key, state); // re-insert = newest
      if (this.ids.size > MAX_IDS) this.ids.delete(this.ids.keys().next().value as string);
    }
    this.scheduleSave();
  }

  remember(key: string, provider: ProviderName, body: unknown): void {
    const now = Date.now();
    for (const [k, v] of this.replay) if (now - v.at > REPLAY_TTL_MS) this.replay.delete(k);
    this.replay.delete(key);
    this.replay.set(key, { provider, body, at: now });
    if (this.replay.size > MAX_REPLAY) this.replay.delete(this.replay.keys().next().value as string);
  }

  recall(key: string): ReplayEntry | undefined {
    const r = this.replay.get(key);
    if (r && Date.now() - r.at > REPLAY_TTL_MS) {
      this.replay.delete(key);
      return undefined;
    }
    return r;
  }

  clear(): void {
    this.events = [];
    this.ids.clear();
    this.replay.clear();
    this.scheduleSave();
  }

  // ── optional JSON persistence ───────────────────────────────────────────

  private load(): void {
    try {
      const data = JSON.parse(readFileSync(this.persistPath!, 'utf8')) as { events?: PayEvent[]; ids?: Array<[string, IdState]> };
      if (Array.isArray(data.events)) this.events = data.events.slice(-this.capacity);
      if (Array.isArray(data.ids)) for (const [k, v] of data.ids) if (v === 'done') this.ids.set(k, v);
    } catch {
      // first run or unreadable file — start empty
    }
  }

  private scheduleSave(): void {
    if (!this.persistPath || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = undefined;
      void this.flush();
    }, 1000);
    this.saveTimer.unref?.();
  }

  /** Writes to a temp file, then renames — a crash mid-write never leaves a half-written file. */
  async flush(): Promise<void> {
    if (!this.persistPath) return;
    const tmp = `${this.persistPath}.tmp`;
    const ids = [...this.ids].filter(([, v]) => v === 'done');
    try {
      await mkdir(dirname(this.persistPath), { recursive: true });
      await writeFile(tmp, JSON.stringify({ savedAt: Date.now(), events: this.events, ids }));
      await rename(tmp, this.persistPath);
    } catch {
      // disk full / read-only — keep running from memory
    }
  }
}
