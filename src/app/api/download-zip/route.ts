import { NextResponse } from 'next/server';
import { readFileSync } from 'fs';
import { join } from 'path';

export async function GET() {
  try {
    const zipPath = join(process.cwd(), 'public', 'noor-app.zip');
    const buffer = readFileSync(zipPath);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="noor-app.zip"',
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'no-cache',
      },
    });
  } catch (error) {
    console.error('Zip download failed:', error);
    return NextResponse.json(
      { error: 'File not found' },
      { status: 404 }
    );
  }
}