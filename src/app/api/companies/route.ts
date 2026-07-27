export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { getActor, getUserAccess, accessibleOrgIds, getActiveOrgRef, actorCan, logActivity } from "@/lib/server/org";

/** List the companies the current user can access. */
export async function GET(req: NextRequest) {
  const actor = getActor(req);
  if (!actor) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  try {
    const db = getAdminDb();
    const ids = await accessibleOrgIds(actor.userId);
    const docs = await Promise.all(ids.map((id) => db.collection("orgs").doc(id).get()));
    const companies = docs
      .filter((d) => d.exists)
      .map((d) => ({ id: d.id, name: (d.data()?.name as string) ?? "Company", industry: d.data()?.industry ?? "", currency: d.data()?.currency ?? "USD" }));
    return NextResponse.json({ success: true, companies });
  } catch (err) {
    return NextResponse.json({ success: false, error: err instanceof Error ? err.message : "Error" }, { status: 500 });
  }
}

/** Update the active company's settings (currently the Company Grade override). */
export async function PATCH(req: NextRequest) {
  const actor = getActor(req);
  if (!actor) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (!(await actorCan(req, "scoping", "edit")))
    return NextResponse.json({ success: false, error: "You don't have permission to change grading settings." }, { status: 403 });
  try {
    const orgRef = await getActiveOrgRef(req);
    if (!orgRef) return NextResponse.json({ success: false, error: "No organization" }, { status: 404 });
    const body = await req.json();
    const raw = body.companyGradeOverride;
    let override: number | null = null;
    if (raw !== null && raw !== undefined && raw !== "") {
      const n = Math.round(Number(raw));
      if (!Number.isFinite(n) || n < 16 || n > 25)
        return NextResponse.json({ success: false, error: "Company Grade must be between 16 and 25." }, { status: 400 });
      override = n;
    }
    await orgRef.update({ companyGradeOverride: override, updatedAt: Date.now() });
    await logActivity(orgRef, actor, {
      type: "scoping_completed",
      summary: override ? `Set Company Grade override to ${override}` : "Cleared Company Grade override",
    });
    return NextResponse.json({ success: true, companyGradeOverride: override });
  } catch (err) {
    return NextResponse.json({ success: false, error: err instanceof Error ? err.message : "Error" }, { status: 500 });
  }
}

/** Create a new, empty company. Only admins / full-access users may create. */
export async function POST(req: NextRequest) {
  const actor = getActor(req);
  if (!actor) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  try {
    const access = await getUserAccess(actor.userId);
    if (!access.allCompanies) {
      return NextResponse.json({ success: false, error: "Only administrators can create companies." }, { status: 403 });
    }
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    if (!name) return NextResponse.json({ success: false, error: "Company name is required" }, { status: 400 });

    const db = getAdminDb();
    const now = Date.now();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 40);
    const ref = await db.collection("orgs").add({
      name,
      slug,
      logoURL: null,
      industry: String(body.industry ?? ""),
      currency: String(body.currency ?? "USD"),
      createdBy: actor.userId,
      createdAt: now,
      updatedAt: now,
      scoping: null,
    });
    return NextResponse.json({ success: true, id: ref.id });
  } catch (err) {
    return NextResponse.json({ success: false, error: err instanceof Error ? err.message : "Error" }, { status: 500 });
  }
}
