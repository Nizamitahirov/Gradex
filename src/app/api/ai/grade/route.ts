export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { getActor, getActiveOrgRef, actorCan } from "@/lib/server/org";
import { gradeFromJD } from "@/lib/server/ai";
import { gradeJob } from "@/lib/grading/engine";

/** AI fills the GGS questionnaire from a JD; the engine computes the grade. */
export async function POST(req: NextRequest) {
  if (!getActor(req)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (!(await actorCan(req, "grading", "create")))
    return NextResponse.json({ success: false, error: "You don't have permission to grade jobs." }, { status: 403 });
  try {
    const body = await req.json();
    const jd = String(body.jd ?? "");
    if (!jd.trim()) return NextResponse.json({ success: false, error: "JD text required" }, { status: 400 });

    const orgRef = await getActiveOrgRef(req);
    const orgSnap = orgRef ? await orgRef.get() : null;
    const scoping = orgSnap?.data()?.scoping;
    const override = orgSnap?.data()?.companyGradeOverride as number | null | undefined;
    const companyGrade = override ?? scoping?.result?.companyGrade ?? 21;
    const scopedRange = {
      lo: scoping?.result?.bottomGrade ?? 1,
      hi: override ?? scoping?.result?.topGrade ?? companyGrade,
    };

    const ai = await gradeFromJD(jd, body.title);

    const { band, careerPath, factors: selections } = ai;

    const result = gradeJob({ selections, band, careerPath, scopedRange, companyGrade });

    return NextResponse.json({
      success: true,
      band,
      careerPath,
      factors: selections,
      reasoning: ai.reasoning ?? "",
      finalGrade: result.finalGrade,
      bandWindow: result.bandWindow,
      anomaly: result.anomaly,
      confidence: result.confidence,
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err instanceof Error ? err.message : "AI error" }, { status: 500 });
  }
}
