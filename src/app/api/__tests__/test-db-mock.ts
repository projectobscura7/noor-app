/**
 * Shared Prisma mock for the route integration tests (Phase D5).
 *
 * Every route module imports `{ db, isDbAvailable }` from `@/lib/db`; these
 * tests replace that module with an in-memory fake so route handlers can be
 * executed end-to-end (routing → validation → response) without a database.
 *
 * Defaults are deliberately "empty but healthy": `isDbAvailable()` resolves
 * `true` and every model method resolves an empty/null result, which is exactly
 * the contract routes already handle for a fresh installation.
 */
import { vi, type Mock } from 'vitest';

type ModelMock = {
  findMany: Mock;
  findFirst: Mock;
  findUnique: Mock;
  create: Mock;
  createMany: Mock;
  update: Mock;
  updateMany: Mock;
  upsert: Mock;
  delete: Mock;
  deleteMany: Mock;
  count: Mock;
  groupBy: Mock;
  aggregate: Mock;
};

export function createModelMock(): ModelMock {
  return {
    findMany: vi.fn(async () => []),
    findFirst: vi.fn(async () => null),
    findUnique: vi.fn(async () => null),
    create: vi.fn(async (args: { data?: Record<string, unknown> } = {}) => ({
      id: 'mock-id',
      ...(args.data ?? {}),
    })),
    createMany: vi.fn(async () => ({ count: 0 })),
    update: vi.fn(async () => ({ id: 'mock-id' })),
    updateMany: vi.fn(async () => ({ count: 0 })),
    upsert: vi.fn(async (args: { create?: Record<string, unknown> } = {}) => ({
      id: 'mock-id',
      ...(args.create ?? {}),
    })),
    delete: vi.fn(async () => ({ id: 'mock-id' })),
    deleteMany: vi.fn(async () => ({ count: 0 })),
    count: vi.fn(async () => 0),
    groupBy: vi.fn(async () => []),
    aggregate: vi.fn(async () => ({ _sum: { fileSize: 0 } })),
  };
}

/** Factory used by `vi.mock('@/lib/db', ...)` — must not reference outer scope. */
export function createDbMock() {
  // Hoisted so interactive transactions operate on the same mocks the test
  // asserts against.
  const user = createModelMock();
  const emailVerificationToken = createModelMock();
  const bookmark = createModelMock();
  const bookmarkCollection = createModelMock();
  const readingProgress = createModelMock();
  const readingPlan = createModelMock();
  const pushSubscription = createModelMock();
  const featureFlag = createModelMock();
  const lastRead = createModelMock();
  const prayerLog = createModelMock();
  const dhikrSession = createModelMock();
  const dhikrCollection = createModelMock();
  const dhikrFavorite = createModelMock();
  const dhikrProgress = createModelMock();
  const feedback = createModelMock();
  const userSession = createModelMock();
  const db = {
    $connect: vi.fn(async () => undefined),
    $queryRaw: vi.fn(async () => [{ '1': 1 }]),
    // Support both interactive transactions `$transaction(fn)` and atomic
    // batch arrays `$transaction([op, ...])`.
    $transaction: vi.fn(async (arg: unknown) =>
      Array.isArray(arg)
        ? Promise.all(arg)
        : (arg as (tx: any) => any)({
            user,
            userSession,
            emailVerificationToken,
            bookmark,
            bookmarkCollection,
            readingProgress,
            readingPlan,
            pushSubscription,
            featureFlag,
            lastRead,
            prayerLog,
            dhikrSession,
            dhikrCollection,
            dhikrFavorite,
            dhikrProgress,
          })),
    user,
    userSession,
    bookmark,
    bookmarkCollection,
    readingProgress,
    readingPlan,
    pushSubscription,
    featureFlag,
    lastRead,
    prayerLog,
    dhikrSession,
    dhikrContent: createModelMock(),
    dhikrCollection,
    dhikrFavorite,
    dhikrProgress,
    feedback,
    ebook: createModelMock(),
    mediaFile: createModelMock(),
    siteContent: createModelMock(),
    edition: createModelMock(),
    verseOfTheDay: createModelMock(),
    prayerMethod: createModelMock(),
    reciter: createModelMock(),
    tajweedRule: createModelMock(),
    islamicEvent: createModelMock(),
    appConfig: createModelMock(),
    emailVerificationToken,
  };

  return {
    isDbAvailable: vi.fn(async () => true),
    getDb: vi.fn(() => db),
    db,
  };
}

/** JSON `Response` helper for `fetch` mocks. */
export function jsonResponse(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });
}

/** Binary `Response` helper (audio/PDF proxies). */
export function binaryResponse(init: ResponseInit = {}): Response {
  return new Response(new Uint8Array([0x49, 0x44, 0x33]), {
    status: 200,
    headers: { 'content-type': 'audio/mpeg', 'content-length': '3' },
    ...init,
  });
}
