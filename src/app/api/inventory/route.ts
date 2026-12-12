import { NextRequest, NextResponse } from 'next/server';
import { toTamilItemName } from '@/lib/translations';
import { getAuthenticatedUser, isAuthConfigurationError } from '@/lib/session';
import { getIngredientImage } from '@/lib/produce-styles';

function authError(error?: unknown) {
  const configured = isAuthConfigurationError(error);
  return NextResponse.json(
    { error: configured ? (error as Error).message : 'Authentication required.' },
    { status: configured ? 503 : 401 },
  );
}

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return authError();
    const { default: db, initDb, purgeStaleInventoryItems } = await import('@/lib/db');
    await initDb();
    await purgeStaleInventoryItems(user.id);

    const items = await db`SELECT * FROM inventory WHERE "userId" = ${user.id} ORDER BY "expirationDate" ASC, name ASC`;

    const lang = req.nextUrl.searchParams.get('lang') || 'English';

    if (lang === 'Tamil' && items.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      items.forEach((i: any) => {
        i.name = toTamilItemName(i.name);
      });
    }

    return NextResponse.json({ items });
  } catch (error) {
    if (isAuthConfigurationError(error)) return authError(error);
    console.error('Failed to fetch inventory:', error);
    return NextResponse.json({ error: 'Failed to fetch inventory' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return authError();
    const body = await req.json().catch(() => ({}));

    const { default: db, initDb } = await import('@/lib/db');
    await initDb();

    if (body.clearAll === true) {
      const result = await db`DELETE FROM inventory WHERE "userId" = ${user.id} RETURNING id`;
      return NextResponse.json({ success: true, clearedCount: result.length });
    }

    const itemId = Number(body.id);
    if (!Number.isSafeInteger(itemId) || itemId <= 0) return NextResponse.json({ error: 'ID required' }, { status: 400 });

    const result = await db`DELETE FROM inventory WHERE id = ${itemId} AND "userId" = ${user.id} RETURNING id`;

    if (result.length > 0) return NextResponse.json({ success: true, id: itemId });
    return NextResponse.json({ error: 'Item not found.' }, { status: 404 });
  } catch (error) {
    if (isAuthConfigurationError(error)) return authError(error);
    console.error('Failed to delete item:', error);
    return NextResponse.json({ error: 'Failed to delete item' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return authError();

    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const name = String(body.name || '').trim();
    if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });

    const quantity = Math.max(1, Number(body.quantity) || 1);
    const category = String(body.category || 'Produce').trim();
    const expirationDate = body.expirationDate ? String(body.expirationDate).trim() : null;
    const imageUrl = body.imageUrl
      ? String(body.imageUrl).trim()
      : (getIngredientImage(name, category) || null);

    const { default: db, initDb } = await import('@/lib/db');
    await initDb();

    const [item] = await db`
      INSERT INTO inventory (name, quantity, category, "expirationDate", "imageUrl", "userId")
      VALUES (${name}, ${quantity}, ${category}, ${expirationDate}, ${imageUrl}, ${user.id})
      RETURNING *
    `;

    return NextResponse.json({ success: true, item }, { status: 201 });
  } catch (error) {
    if (isAuthConfigurationError(error)) return authError(error);
    console.error('Failed to create inventory item:', error);
    return NextResponse.json({ error: 'Failed to create item' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return authError();

    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const itemId = Number(body.id);
    if (!Number.isSafeInteger(itemId) || itemId <= 0) {
      return NextResponse.json({ error: 'Valid ID required' }, { status: 400 });
    }

    const { default: db, initDb } = await import('@/lib/db');
    await initDb();

    if (body.quantity !== undefined && Number(body.quantity) === 0) {
      await db`DELETE FROM inventory WHERE id = ${itemId} AND "userId" = ${user.id}`;
      return NextResponse.json({ success: true, id: itemId, deleted: true });
    }

    const name = body.name ? String(body.name).trim() : null;
    const category = body.category ? String(body.category).trim() : null;
    const imageUrl = name ? getIngredientImage(name) : (body.imageUrl || null);
    const newQty = body.quantity !== undefined ? Math.max(1, Number(body.quantity) || 1) : null;

    const [updated] = await db`
      UPDATE inventory 
      SET 
        name = COALESCE(${name}, name),
        category = COALESCE(${category}, category),
        "imageUrl" = COALESCE(${imageUrl}, "imageUrl"),
        quantity = COALESCE(${newQty}, quantity),
        "updatedAt" = CURRENT_TIMESTAMP
      WHERE id = ${itemId} AND "userId" = ${user.id}
      RETURNING *
    `;

    return NextResponse.json({ success: true, item: updated });
  } catch (error) {
    if (isAuthConfigurationError(error)) return authError(error);
    console.error('Failed to update inventory item:', error);
    return NextResponse.json({ error: 'Failed to update item' }, { status: 500 });
  }
}
