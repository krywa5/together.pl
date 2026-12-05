import { eq, or } from 'drizzle-orm';
import type { AppDb } from '../db/index.js';
import { userBlocks } from '../db/schema.js';

/**
 * Returns the set of user IDs that have a block relationship (in either direction)
 * with the given userId.
 */
export async function getBlockedUserIds(db: AppDb, userId: string): Promise<Set<string>> {
  const rows = await db
    .select({
      blockerId: userBlocks.blockerId,
      blockedId: userBlocks.blockedId,
    })
    .from(userBlocks)
    .where(or(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, userId)))
    .all();

  const ids = new Set<string>();
  for (const row of rows) {
    if (row.blockerId === userId) ids.add(row.blockedId);
    if (row.blockedId === userId) ids.add(row.blockerId);
  }
  return ids;
}
