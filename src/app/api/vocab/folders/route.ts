import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// POST /api/vocab/folders — create a topic folder.
// Body: { name, topic? }
export async function POST(req: Request) {
  let body: { name?: unknown; topic?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const name =
    typeof body.name === "string" && body.name.trim()
      ? body.name.trim().slice(0, 60)
      : null;
  if (!name) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }
  const topic =
    typeof body.topic === "string" && body.topic.trim()
      ? body.topic.trim().slice(0, 140)
      : null;

  const folder = await db.vocabFolder.create({
    data: { name, topic },
  });
  return NextResponse.json(folder, { status: 201 });
}
