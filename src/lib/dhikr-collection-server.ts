import { db } from '@/lib/db';

/** Verify every requested collection exists before connecting/setting them. */
export async function dhikrCollectionsExist(
  collectionIds: string[] | undefined
): Promise<boolean> {
  if (!collectionIds || collectionIds.length === 0) return true;
  const rows = await db.dhikrCollection.findMany({
    where: { id: { in: collectionIds } },
    select: { id: true },
  });
  return rows.length === collectionIds.length;
}
