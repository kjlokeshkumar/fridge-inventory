import { NextResponse } from 'next/server';
import sql, { initDb } from '@/lib/db';
import { getAuthenticatedUser } from '@/lib/session';

const ALLOWED_EVENTS = new Set([
  'recipe_opened',
  'plan_shuffled',
  'scan_analyzed',
  'item_bought',
  'theme_selected',
  'language_selected',
  'dish_liked',
  'dish_cooked',
]);

export async function POST(request: Request) {
  try {
    await initDb();
    const user = await getAuthenticatedUser(request);
    const body = await request.json();
    const eventType = typeof body?.eventType === 'string' ? body.eventType.trim() : '';

    if (!ALLOWED_EVENTS.has(eventType)) {
      return NextResponse.json({ success: false, error: 'Unsupported eventType.' }, { status: 400 });
    }

    const metadata =
      body?.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)
        ? body.metadata
        : {};

    await sql`
      INSERT INTO user_events ("userId", "eventType", metadata)
      VALUES (${user?.id ?? null}, ${eventType}, ${JSON.stringify(metadata)}::jsonb)
    `;

    if (user?.id) {
      if (eventType === 'scan_analyzed') {
        await sql`
          UPDATE users
          SET "lastActiveAt" = CURRENT_TIMESTAMP,
              "totalScans" = COALESCE("totalScans", 0) + 1
          WHERE id = ${user.id}
        `;
      } else {
        await sql`
          UPDATE users
          SET "lastActiveAt" = CURRENT_TIMESTAMP
          WHERE id = ${user.id}
        `;
      }
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: 'Failed to record event.' }, { status: 500 });
  }
}
