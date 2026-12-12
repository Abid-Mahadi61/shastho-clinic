import { prisma } from "@/lib/db";

// Liveness and database check for Docker Compose and Render. Returns no data.
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ ok: true, db: "up" });
  } catch {
    return Response.json({ ok: false, db: "down" }, { status: 503 });
  }
}
