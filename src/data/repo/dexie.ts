import Dexie, { type EntityTable } from "dexie";
import type { Exercise, GymLocation, Routine, WorkoutSession } from "@/types/workout";
import {
  KIND_TABLES,
  TABLE_KINDS,
  TRACKED_KV,
  kvApply,
  kvChanges,
  kvItems,
  kvPayload,
  mergeLog,
  nextStamp,
  type KvKey,
  type KvValues,
  type Repository,
  type SyncKind,
  type SyncRecord,
  type SyncStatusRow,
  type Table,
  type TableName,
  type WorkoutPhoto,
} from "./types";

interface KvRow {
  key: KvKey;
  value: unknown;
}

export class AbotDB extends Dexie {
  sessions!: EntityTable<WorkoutSession, "id">;
  routines!: EntityTable<Routine, "id">;
  exercises!: EntityTable<Exercise, "id">;
  locations!: EntityTable<GymLocation, "id">;
  catalog!: EntityTable<Exercise, "id">;
  kv!: EntityTable<KvRow, "key">;
  syncStatus!: Dexie.Table<SyncStatusRow, [SyncKind, string]>;
  photos!: EntityTable<WorkoutPhoto, "id">;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      sessions: "id, startedAt, status",
      routines: "id",
      exercises: "id",
      locations: "id",
      kv: "key",
    });
    // v2: on-demand exercise catalog. Existing tables are untouched by the upgrade.
    this.version(2).stores({ catalog: "id" });
    // v3: sync bookkeeping. Everything already on the device is queued, so a guest's history
    // uploads on their first sign-in.
    this.version(3)
      .stores({ syncStatus: "[kind+id], status" })
      .upgrade(async (tx) => {
        const now = Date.now();
        const rows: SyncStatusRow[] = [];
        const pending = (kind: SyncKind, id: string) =>
          rows.push({ kind, id, status: "pending_sync", localUpdatedAt: now, lastSyncedAt: null, deleted: false });
        for (const name of Object.keys(TABLE_KINDS) as TableName[]) {
          for (const id of (await tx.table(name).toCollection().primaryKeys()) as string[]) pending(TABLE_KINDS[name], id);
        }
        for (const k of TRACKED_KV) {
          const row = (await tx.table("kv").get(k)) as KvRow | undefined;
          for (const item of kvItems(k, row?.value)) pending(item.kind, item.id);
        }
        await tx.table("syncStatus").bulkPut(rows);
      });
    // v4: workout photos. Device-only, so the upgrade queues nothing for sync.
    this.version(4).stores({ photos: "id, sessionId, createdAt" });
  }
}

const SYNCED_TABLES = ["sessions", "routines", "exercises", "locations", "kv", "syncStatus"] as const;

export function createDexieRepository(name = "abot", db: AbotDB = new AbotDB(name)): Repository {
  /** Marks one item pending inside the caller's transaction. */
  async function mark(kind: SyncKind, id: string, deleted: boolean) {
    const prev = await db.syncStatus.get([kind, id]);
    await db.syncStatus.put({
      kind,
      id,
      status: "pending_sync",
      localUpdatedAt: nextStamp(prev),
      lastSyncedAt: prev?.lastSyncedAt ?? null,
      deleted,
    });
  }

  /*
   * The profile photo and cover (data URLs, tens of KB each) live in their own row, written only
   * when one of them changes: in one settings row, every setting changed (a favourite star, the
   * theme, a sleep pull) rewrote both. Reads merge them back, so the rest of the app, backups and
   * the cloud record still see one settings value. A row saved before this split still holds the
   * images itself and is read as it is; the next write splits it.
   */
  const IMAGES_KEY = "settingsImages" as KvKey;
  /** The images row as last written. Reset when a transaction fails, so a retry writes it again. */
  let lastImages: Record<string, unknown> | null = null;

  async function readSettings(): Promise<unknown> {
    const s = (await db.kv.get("settings"))?.value as Record<string, unknown> | undefined;
    if (!s) return undefined;
    if ("profilePhoto" in s || "profileCover" in s) return s;
    const images = (await db.kv.get(IMAGES_KEY))?.value as Record<string, unknown> | undefined;
    return images ? { ...s, ...images } : s;
  }

  async function writeSettings(value: unknown) {
    const { profilePhoto, profileCover, ...rest } = (value ?? {}) as Record<string, unknown>;
    // Only the keys the value has: a missing one must still fall back to its default on read.
    const images: Record<string, unknown> = {};
    if (value && typeof value === "object" && "profilePhoto" in value) images.profilePhoto = profilePhoto;
    if (value && typeof value === "object" && "profileCover" in value) images.profileCover = profileCover;
    // Compared field by field: the photos are tens of KB, and stringifying them on every
    // settings change (a theme switch, each letter of a name) cost more than the write it saved.
    const same =
      lastImages !== null &&
      Object.keys(images).length === Object.keys(lastImages).length &&
      Object.entries(images).every(([k, v]) => k in lastImages! && lastImages![k] === v);
    if (!same) {
      await db.kv.put({ key: IMAGES_KEY, value: images });
      lastImages = images;
    }
    await db.kv.put({ key: "settings", value: rest });
  }

  async function dropSettings() {
    await db.kv.delete("settings");
    await db.kv.delete(IMAGES_KEY);
    lastImages = null;
  }

  async function kvValue(k: KvKey): Promise<unknown> {
    if (k === "settings") return readSettings();
    return (await db.kv.get(k))?.value;
  }

  async function setKv(k: KvKey, value: unknown, track: boolean) {
    if (track && TRACKED_KV.includes(k)) {
      // Settings is one item: no need to read the old value to know what changed.
      const prev = k === "settings" ? undefined : await kvValue(k);
      for (const c of kvChanges(k, prev, value)) await mark(c.kind, c.id, c.deleted);
    }
    if (k === "settings") await writeSettings(value);
    else await db.kv.put({ key: k, value });
  }

  /** Every write and its sync mark land together, or not at all. */
  const rw = <T>(fn: () => Promise<T>) =>
    db.transaction("rw", [...SYNCED_TABLES.map((t) => db[t])], fn).catch((e: unknown) => {
      // The images row may not have committed: without this a retry after a full disk skipped it
      // as unchanged, and the old photo came back on the next start.
      lastImages = null;
      throw e;
    });

  function table<T extends { id: string }>(n: TableName): Table<T> {
    const t = db[n] as unknown as Dexie.Table<{ id: string }, string>;
    return {
      all: async () => (await t.toArray()) as T[],
      put: (item) =>
        rw(async () => {
          await t.put(item);
          await mark(TABLE_KINDS[n], item.id, false);
        }),
      remove: (id) =>
        rw(async () => {
          if (!(await t.get(id))) return;
          await t.delete(id);
          await mark(TABLE_KINDS[n], id, true);
        }),
    };
  }

  async function putRows(n: TableName, rows: { id: string }[]) {
    await (db[n] as unknown as Dexie.Table<{ id: string }, string>).bulkPut(rows);
    for (const row of rows) await mark(TABLE_KINDS[n], row.id, false);
  }

  async function record(kind: SyncKind, id: string, s: SyncStatusRow | null | undefined): Promise<SyncRecord | null> {
    const n = KIND_TABLES[kind];
    const payload = n
      ? await (db[n] as unknown as Dexie.Table<unknown, string>).get(id)
      : kvPayload(kind, id, {
          settings: await kvValue("settings"),
          bodyweightLog: await kvValue("bodyweightLog"),
          exerciseMedia: await kvValue("exerciseMedia"),
        });
    if (payload === undefined) return null;
    return { kind, id, payload, updatedAt: s?.localUpdatedAt ?? 0, deleted: false };
  }

  const dropPhotos = (sessionId: string) => db.photos.where("sessionId").equals(sessionId).delete();
  const sessions = table<WorkoutSession>("sessions");

  const repo: Repository = {
    sessions: {
      ...sessions,
      remove: async (id) => {
        await sessions.remove(id);
        await dropPhotos(id);
      },
    },
    routines: table<Routine>("routines"),
    exercises: table<Exercise>("exercises"),
    locations: table<GymLocation>("locations"),
    photos: {
      all: () => db.photos.orderBy("createdAt").toArray(),
      list: (sessionId) => db.photos.where("sessionId").equals(sessionId).sortBy("createdAt"),
      add: async (photo) => {
        await db.photos.put(photo);
      },
      remove: (id) => db.photos.delete(id),
      removeForSession: async (sessionId) => {
        await dropPhotos(sessionId);
      },
      prune: () =>
        db.transaction("rw", [db.sessions, db.photos], async () => {
          const keep = new Set((await db.sessions.toCollection().primaryKeys()) as string[]);
          const orphans = (await db.photos.toArray()).filter((p) => !keep.has(p.sessionId)).map((p) => p.id);
          await db.photos.bulkDelete(orphans);
          return orphans.length;
        }),
      clear: () => db.photos.clear(),
    },
    catalog: {
      all: () => db.catalog.toArray(),
      replaceAll: async (rows) => {
        await db.transaction("rw", db.catalog, async () => {
          await db.catalog.clear();
          await db.catalog.bulkPut(rows);
        });
      },
      clear: () => db.catalog.clear(),
    },
    kv: {
      async get<K extends KvKey>(key: K) {
        if (key === "settings") return (await readSettings()) as KvValues[K] | undefined;
        const row = await db.kv.get(key);
        return row ? (row.value as KvValues[K]) : undefined;
      },
      async set(key, value) {
        if (!TRACKED_KV.includes(key)) {
          await db.kv.put({ key, value });
          return;
        }
        await rw(() => setKv(key, value, true));
      },
      async remove(key) {
        await rw(async () => {
          if (TRACKED_KV.includes(key)) for (const c of kvChanges(key, await kvValue(key), undefined)) await mark(c.kind, c.id, c.deleted);
          if (key === "settings") await dropSettings();
          else await db.kv.delete(key);
        });
      },
    },
    sync: {
      pending: () =>
        db.transaction("r", [...SYNCED_TABLES.map((t) => db[t])], async () => {
          const out: SyncRecord[] = [];
          for (const s of await db.syncStatus.where("status").equals("pending_sync").toArray()) {
            const rec = s.deleted ? null : await record(s.kind, s.id, s);
            out.push(rec ?? { kind: s.kind, id: s.id, payload: null, updatedAt: s.localUpdatedAt, deleted: true });
          }
          return out;
        }),
      get: (kind, id) =>
        db.transaction("r", [...SYNCED_TABLES.map((t) => db[t])], async () => {
          const s = (await db.syncStatus.get([kind, id])) ?? null;
          return { record: s?.deleted ? null : await record(kind, id, s), status: s };
        }),
      applyRemote: async (rec, at, expected) => {
        const applied = await rw(async () => {
          if (expected !== undefined && ((await db.syncStatus.get([rec.kind, rec.id]))?.localUpdatedAt ?? null) !== expected) return false;
          const n = KIND_TABLES[rec.kind];
          if (n) {
            const t = db[n] as unknown as Dexie.Table<unknown, string>;
            if (rec.deleted) await t.delete(rec.id);
            else await t.put(rec.payload);
          } else if (!(rec.kind === "settings" && rec.deleted)) {
            const { key, value } = kvApply(rec, {
              bodyweightLog: await kvValue("bodyweightLog"),
              exerciseMedia: await kvValue("exerciseMedia"),
              settings: await kvValue("settings"),
            });
            await setKv(key, value, false);
          }
          await db.syncStatus.put({
            kind: rec.kind,
            id: rec.id,
            status: "synced",
            localUpdatedAt: rec.updatedAt,
            lastSyncedAt: at,
            deleted: rec.deleted,
          });
          return true;
        });
        if (applied && rec.kind === "session" && rec.deleted) await dropPhotos(rec.id);
        return applied;
      },
      markSynced: (kind, id, version, at) =>
        rw(async () => {
          const s = await db.syncStatus.get([kind, id]);
          if (s && s.localUpdatedAt === version) await db.syncStatus.put({ ...s, status: "synced", lastSyncedAt: at });
        }),
      markBatchSynced: (records, at) =>
        db.transaction("rw", db.syncStatus, async () => {
          const rows = await db.syncStatus.bulkGet(records.map(r => [r.kind, r.id] as [SyncKind, string]));
          const updates: SyncStatusRow[] = [];
          rows.forEach((row, i) => {
            if (row && row.localUpdatedAt === records[i]!.updatedAt) {
              updates.push({ ...row, status: "synced", lastSyncedAt: at });
            }
          });
          if (updates.length) await db.syncStatus.bulkPut(updates);
        }),
      purgeTombstones: (olderThan) =>
        rw(async () => {
          const old = await db.syncStatus
            .where("status")
            .equals("synced")
            .filter((s) => s.deleted && (s.lastSyncedAt ?? 0) < olderThan)
            .primaryKeys();
          await db.syncStatus.bulkDelete(old);
          return old.length;
        }),
      markAllPending: () =>
        rw(async () => {
          for (const n of Object.keys(TABLE_KINDS) as TableName[]) {
            for (const id of (await db[n].toCollection().primaryKeys()) as string[]) await mark(TABLE_KINDS[n], id, false);
          }
          for (const k of TRACKED_KV) for (const item of kvItems(k, await kvValue(k))) await mark(item.kind, item.id, false);
        }),
    },
    async replaceAll(data) {
      await rw(async () => {
        for (const n of Object.keys(TABLE_KINDS) as TableName[]) {
          const incoming = new Set(data[n].map((r) => r.id));
          for (const id of (await db[n].toCollection().primaryKeys()) as string[]) {
            if (!incoming.has(id)) await mark(TABLE_KINDS[n], id, true);
          }
          await db[n].clear();
          await putRows(n, data[n]);
        }
        if (data.settings) await setKv("settings", data.settings, true);
        else await dropSettings();
        await db.kv.put({ key: "activeWorkout", value: data.activeWorkout });
        await db.kv.put({ key: "restTimer", value: null });
        await setKv("exerciseMedia", data.exerciseMedia, true);
        await setKv("bodyweightLog", data.bodyweightLog, true);
        await db.kv.put({ key: "foodLog", value: data.foodLog ?? [] });
      });
      await repo.photos.prune();
    },
    async commitFinishedWorkout(session) {
      await rw(async () => {
        await putRows("sessions", [session]);
        await db.kv.put({ key: "activeWorkout", value: null });
        await db.kv.put({ key: "restTimer", value: null });
      });
    },
    async mergeAll(data) {
      await rw(async () => {
        for (const n of Object.keys(TABLE_KINDS) as TableName[]) await putRows(n, data[n]);
        const media = ((await kvValue("exerciseMedia")) as KvValues["exerciseMedia"] | undefined) ?? {};
        await setKv("exerciseMedia", { ...media, ...data.exerciseMedia }, true);
        const log = ((await kvValue("bodyweightLog")) as KvValues["bodyweightLog"] | undefined) ?? [];
        await setKv("bodyweightLog", mergeLog(log, data.bodyweightLog), true);
      });
    },
    async snapshot() {
      return db.transaction("r", [db.sessions, db.routines, db.exercises, db.locations, db.kv], async () => ({
        sessions: await db.sessions.toArray(),
        routines: await db.routines.toArray(),
        exercises: await db.exercises.toArray(),
        locations: await db.locations.toArray(),
        settings: ((await readSettings()) as KvValues["settings"] | undefined) ?? null,
        activeWorkout: ((await db.kv.get("activeWorkout"))?.value as KvValues["activeWorkout"] | undefined) ?? null,
        exerciseMedia: ((await db.kv.get("exerciseMedia"))?.value as KvValues["exerciseMedia"] | undefined) ?? {},
        bodyweightLog: ((await db.kv.get("bodyweightLog"))?.value as KvValues["bodyweightLog"] | undefined) ?? [],
        foodLog: ((await db.kv.get("foodLog"))?.value as KvValues["foodLog"] | undefined) ?? [],
      }));
    },
    async wipe() {
      // Closing first keeps a late write from opening (and so recreating) the database.
      db.close();
      await Dexie.delete(db.name);
    },
  };
  return repo;
}

