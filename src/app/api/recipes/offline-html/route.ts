import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get('content-type') || '';
    let htmlContent = '';
    let rawFilename = `Sourashtra_7Day_Meal_Plan_${new Date().toISOString().slice(0, 10)}.html`;

    if (contentType.includes('application/json')) {
      const body = await request.json();
      htmlContent = typeof body.html === 'string' ? body.html : '';
      if (typeof body.filename === 'string' && body.filename.trim()) {
        rawFilename = body.filename.trim();
      }
    } else {
      const formData = await request.formData();
      const htmlField = formData.get('html');
      const fileField = formData.get('filename');
      htmlContent = typeof htmlField === 'string' ? htmlField : '';
      if (typeof fileField === 'string' && fileField.trim()) {
        rawFilename = fileField.trim();
      }
    }

    if (!htmlContent) {
      return NextResponse.json({ error: 'Missing HTML content' }, { status: 400 });
    }

    let safeFilename = rawFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!safeFilename.toLowerCase().endsWith('.html')) {
      safeFilename += '.html';
    }

    return new NextResponse(htmlContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeFilename}"`,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Failed to generate offline HTML download' }, { status: 400 });
  }
}
