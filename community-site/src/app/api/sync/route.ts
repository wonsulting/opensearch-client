import { NextResponse, type NextRequest } from "next/server";
import { syncHiringNowFromSheet, defaultSyncAuthorId } from "@/lib/sheet";

// Secured endpoint for scheduled syncs. Point a scheduler (cron-job.org, Vercel
// Cron, or a Google Apps Script time trigger) at:
//   GET /api/sync?secret=YOUR_SECRET     every ~5 minutes
// Set SYNC_SECRET in the environment to enable it.
export async function GET(request: NextRequest) {
  const secret = process.env.SYNC_SECRET;
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "SYNC_SECRET is not configured on the server." },
      { status: 503 },
    );
  }
  if (request.nextUrl.searchParams.get("secret") !== secret) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const authorId = await defaultSyncAuthorId();
  if (!authorId) {
    return NextResponse.json({ ok: false, error: "No admin user to attribute posts to." }, { status: 500 });
  }

  const result = await syncHiringNowFromSheet(authorId);
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}

export const POST = GET;
