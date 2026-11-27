import type { Firestore } from 'firebase/firestore';
import { APP_VERSION } from '@/config/app';
import {
  PLAN_SCHEMA_VERSION,
  deserializePlan,
  hasContent,
  planStats,
  serializePlan,
} from '@/core/serialization';
import type { Plan } from '@/core/plan';
import { getFirebaseApp } from '@/platform/firebase';
import {
  StorageError,
  type PlanRepository,
  type SavedPlanMeta,
  type StorageErrorCode,
} from './types';

type FirestoreModule = typeof import('firebase/firestore');

interface FirestoreContext {
  db: Firestore;
  mod: FirestoreModule;
}

const ERROR_MAP: Record<string, StorageErrorCode> = {
  'permission-denied': 'permission',
  unavailable: 'network',
  'deadline-exceeded': 'network',
  'not-found': 'not-found',
  'resource-exhausted': 'too-large',
  'invalid-argument': 'invalid-data',
};

function mapError(error: unknown): StorageError {
  if (error instanceof StorageError) return error;
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code).replace('firestore/', '')
      : '';
  return new StorageError(ERROR_MAP[code] ?? 'unknown', error);
}

/** Converts either a numeric epoch ms or a Firestore Timestamp into epoch ms. */
function toEpochMs(raw: unknown, fallback: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (
    typeof raw === 'object' &&
    raw !== null &&
    'toMillis' in raw &&
    typeof (raw as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (raw as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

export class FirestorePlanRepository implements PlanRepository {
  private context: Promise<FirestoreContext> | null = null;

  private getContext(): Promise<FirestoreContext> {
    this.context ??= (async () => {
      const [app, mod] = await Promise.all([
        getFirebaseApp(),
        import('firebase/firestore'),
      ]);

      let db: Firestore;
      try {
        // Attempt persistent local cache for offline work on web & Capacitor WebViews.
        db = mod.initializeFirestore(app, {
          localCache: mod.persistentLocalCache(),
        });
      } catch {
        // Already initialized or persistent cache not supported in environment.
        db = mod.getFirestore(app);
      }

      return { db, mod };
    })();
    return this.context;
  }

  async list(userId: string): Promise<SavedPlanMeta[]> {
    if (!userId) throw new StorageError('permission', new Error('User ID is required'));
    try {
      const { db, mod } = await this.getContext();
      const plansRef = mod.collection(db, 'users', userId, 'plans');
      const q = mod.query(plansRef, mod.orderBy('savedAt', 'desc'));
      const snapshot = await mod.getDocs(q);

      return snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const savedAt = toEpochMs(data['savedAt'], Date.now());
        const stats = data['stats'] as Record<string, unknown> | undefined;

        return {
          id: docSnap.id,
          name: typeof data['name'] === 'string' ? data['name'] : null,
          savedAt,
          createdAt: data['createdAt'] !== undefined ? toEpochMs(data['createdAt'], savedAt) : savedAt,
          updatedAt: data['updatedAt'] !== undefined ? toEpochMs(data['updatedAt'], savedAt) : savedAt,
          schemaVersion:
            typeof data['schemaVersion'] === 'number' ? data['schemaVersion'] : undefined,
          pending: docSnap.metadata.hasPendingWrites,
          wallCount: typeof stats?.['wallCount'] === 'number' ? stats['wallCount'] : 0,
          openingCount:
            typeof stats?.['openingCount'] === 'number' ? stats['openingCount'] : 0,
          wallLengthCm:
            typeof stats?.['wallLengthCm'] === 'number' ? stats['wallLengthCm'] : 0,
          textCount: typeof stats?.['textCount'] === 'number' ? stats['textCount'] : 0,
          noteCount: typeof stats?.['noteCount'] === 'number' ? stats['noteCount'] : 0,
        };
      });
    } catch (e) {
      throw mapError(e);
    }
  }

  async load(userId: string, id: string): Promise<Plan> {
    if (!userId) throw new StorageError('permission', new Error('User ID is required'));
    if (!id) throw new StorageError('not-found', new Error('Plan ID is required'));

    try {
      const { db, mod } = await this.getContext();
      const docRef = mod.doc(db, 'users', userId, 'plans', id);
      const snapshot = await mod.getDoc(docRef);

      if (!snapshot.exists()) {
        throw new StorageError('not-found');
      }

      const data = snapshot.data();
      return deserializePlan(data['plan']);
    } catch (e) {
      throw mapError(e);
    }
  }

  async save(
    userId: string,
    plan: Plan,
    name?: string | null,
    planId?: string | null,
  ): Promise<SavedPlanMeta> {
    if (!userId) throw new StorageError('permission', new Error('User ID is required'));
    if (!hasContent(plan)) {
      throw new StorageError('invalid-data', new Error('Plan is empty'));
    }

    try {
      const { db, mod } = await this.getContext();
      const stats = planStats(plan);
      const now = Date.now();
      const serialized = serializePlan(plan);
      const cleanName = name ? name.trim() : null;

      // Top-level version & timestamp metadata supports scalable server queries and migrations.
      const basePayload = {
        name: cleanName,
        savedAt: now,
        updatedAt: now,
        schemaVersion: PLAN_SCHEMA_VERSION,
        appVersion: APP_VERSION,
        stats,
        plan: serialized,
      };

      let finalId: string;
      if (planId) {
        const docRef = mod.doc(db, 'users', userId, 'plans', planId);
        // Merge preserves `createdAt` from the initial document creation.
        await mod.setDoc(docRef, basePayload, { merge: true });
        finalId = planId;
      } else {
        const plansRef = mod.collection(db, 'users', userId, 'plans');
        const docRef = await mod.addDoc(plansRef, {
          ...basePayload,
          createdAt: now,
        });
        finalId = docRef.id;
      }

      return {
        id: finalId,
        name: cleanName,
        savedAt: now,
        updatedAt: now,
        createdAt: planId ? undefined : now,
        schemaVersion: PLAN_SCHEMA_VERSION,
        pending: true,
        ...stats,
      };
    } catch (e) {
      throw mapError(e);
    }
  }

  async remove(userId: string, id: string): Promise<void> {
    if (!userId) throw new StorageError('permission', new Error('User ID is required'));
    if (!id) throw new StorageError('not-found');

    try {
      const { db, mod } = await this.getContext();
      const docRef = mod.doc(db, 'users', userId, 'plans', id);
      await mod.deleteDoc(docRef);
    } catch (e) {
      throw mapError(e);
    }
  }
}
