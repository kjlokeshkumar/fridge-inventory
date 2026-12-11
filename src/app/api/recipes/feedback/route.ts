import { NextResponse } from 'next/server';
import sql, { initDb } from '@/lib/db';
import { getAuthenticatedUser, isAuthConfigurationError } from '@/lib/session';

function authError(error: unknown) {
  const configured = isAuthConfigurationError(error);
  return NextResponse.json(
    { success: false, error: configured ? (error as Error).message : 'Authentication required.' },
    { status: configured ? 503 : 401 }
  );
}

export async function GET(request: Request) {
  try {
    await initDb();
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json({ success: true, feedback: [] });
    }
    const rows = await sql`
      SELECT "dishSlug", reaction, "isFavorite", "cookedCount", "lastCookedAt", "updatedAt"
      FROM user_dish_feedback
      WHERE "userId" = ${user.id}
      ORDER BY "updatedAt" DESC
    `;
    return NextResponse.json({ success: true, feedback: rows });
  } catch (error) {
    if (isAuthConfigurationError(error)) return authError(error);
    return NextResponse.json({ success: false, error: 'Failed to load dish feedback.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await initDb();
    const user = await getAuthenticatedUser(request);
    if (!user) return authError(null);

    const body = await request.json();
    const rawSlug = typeof body?.dishSlug === 'string' ? body.dishSlug.trim() : '';
    if (!rawSlug || rawSlug.length > 255) {
      return NextResponse.json({ success: false, error: 'Valid dishSlug is required.' }, { status: 400 });
    }

    const existing = await sql`
      SELECT reaction, "isFavorite", "cookedCount", "lastCookedAt"
      FROM user_dish_feedback
      WHERE "userId" = ${user.id} AND "dishSlug" = ${rawSlug}
      LIMIT 1
    `;

    const prev = existing[0] ?? {
      reaction: null,
      isFavorite: false,
      cookedCount: 0,
      lastCookedAt: null,
    };

    const nextReaction =
      body?.reaction === 'like' || body?.reaction === 'dislike' || body?.reaction === null
        ? body.reaction
        : prev.reaction;

    const nextFavorite =
      typeof body?.isFavorite === 'boolean'
        ? body.isFavorite
        : body?.reaction === 'like'
          ? true
          : body?.reaction === 'dislike'
            ? false
            : prev.isFavorite;

    const markCooked = body?.markCooked === true;
    const nextCookedCount = markCooked ? Number(prev.cookedCount || 0) + 1 : Number(prev.cookedCount || 0);

    const saved = await sql`
      INSERT INTO user_dish_feedback ("userId", "dishSlug", reaction, "isFavorite", "cookedCount", "lastCookedAt", "updatedAt")
      VALUES (
        ${user.id},
        ${rawSlug},
        ${nextReaction},
        ${Boolean(nextFavorite)},
        ${nextCookedCount},
        ${markCooked ? new Date().toISOString() : prev.lastCookedAt},
        CURRENT_TIMESTAMP
      )
      ON CONFLICT ("userId", "dishSlug")
      DO UPDATE SET
        reaction = EXCLUDED.reaction,
        "isFavorite" = EXCLUDED."isFavorite",
        "cookedCount" = EXCLUDED."cookedCount",
        "lastCookedAt" = COALESCE(EXCLUDED."lastCookedAt", user_dish_feedback."lastCookedAt"),
        "updatedAt" = CURRENT_TIMESTAMP
      RETURNING "dishSlug", reaction, "isFavorite", "cookedCount", "lastCookedAt", "updatedAt"
    `;

    const eventType = markCooked ? 'dish_cooked' : nextFavorite ? 'dish_liked' : 'dish_unliked';
    await sql`
      INSERT INTO user_events ("userId", "eventType", metadata)
      VALUES (${user.id}, ${eventType}, ${JSON.stringify({ dishSlug: rawSlug, reaction: nextReaction })}::jsonb)
    `;
    await sql`UPDATE users SET "lastActiveAt" = CURRENT_TIMESTAMP WHERE id = ${user.id}`;

    return NextResponse.json({ success: true, item: saved[0] });
  } catch (error) {
    if (isAuthConfigurationError(error)) return authError(error);
    return NextResponse.json({ success: false, error: 'Failed to save dish feedback.' }, { status: 500 });
  }
}
