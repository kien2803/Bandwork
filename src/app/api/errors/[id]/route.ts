import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// PATCH /api/errors/[id] — update review state on a notebook entry.
// Body: { "reviewed": boolean }

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const entryId = Number(id);
  if (!Number.isInteger(entryId) || entryId < 1) {
    return NextResponse.json({ error: "invalid id" }, { status: 400 });
  }

  let body: { reviewed?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  if (typeof body.reviewed !== "boolean") {
    return NextResponse.json(
      { error: "reviewed must be a boolean" },
      { status: 400 },
    );
  }

  const existing = await db.errorEntry.findUnique({
    where: { id: entryId },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const entry = await db.errorEntry.update({
    where: { id: entryId },
    data: { reviewedAt: body.reviewed ? new Date() : null },
  });

  return NextResponse.json(entry);
}
