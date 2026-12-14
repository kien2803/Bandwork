import { NextResponse } from "next/server";
import { db } from "@/lib/db";

async function idFrom(params: Promise<{ id: string }>): Promise<number | null> {
  const { id } = await params;
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// PATCH /api/vocab/folders/[id] — rename or retopic a folder.
// Body: { name?, topic? } (topic: null clears it)
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const folderId = await idFrom(params);
  if (!folderId) {
    return NextResponse.json({ error: "invalid id" }, { status: 400 });
  }

  let body: { name?: unknown; topic?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const data: { name?: string; topic?: string | null } = {};
  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return NextResponse.json({ error: "name cannot be empty" }, { status: 400 });
    }
    data.name = body.name.trim().slice(0, 60);
  }
  if (body.topic !== undefined) {
    data.topic =
      typeof body.topic === "string" && body.topic.trim()
        ? body.topic.trim().slice(0, 140)
        : null;
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "nothing to update" }, { status: 400 });
  }

  try {
    const folder = await db.vocabFolder.update({
      where: { id: folderId },
      data,
    });
    return NextResponse.json(folder);
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}

// DELETE /api/vocab/folders/[id] — words inside are unfiled, not deleted.
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const folderId = await idFrom(params);
  if (!folderId) {
    return NextResponse.json({ error: "invalid id" }, { status: 400 });
  }
  try {
    await db.vocabFolder.delete({ where: { id: folderId } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}
