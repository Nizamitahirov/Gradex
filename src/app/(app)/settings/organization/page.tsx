"use client";

import * as React from "react";
import Link from "next/link";
import { Target, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { useOrgData } from "@/hooks/use-org-data";
import { useSetCompanyGrade } from "@/hooks/use-mutations";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ScaleVisual } from "@/components/scale-visual";

export default function OrganizationSettingsPage() {
  const { data, isLoading } = useOrgData();

  if (isLoading) return <Skeleton className="h-72 w-full rounded-2xl" />;
  const org = data?.org;
  if (!org) return null;
  const scoping = org.scoping;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Organization profile</CardTitle>
          <CardDescription>Basic details about your organization (stored in Firestore).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="orgname">Name</Label>
              <Input id="orgname" defaultValue={org.name} readOnly />
            </div>
            <div className="space-y-2">
              <Label htmlFor="industry">Industry</Label>
              <Input id="industry" defaultValue={org.industry} readOnly />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-start justify-between">
          <div>
            <CardTitle className="text-base">Scoping</CardTitle>
            <CardDescription>The grade range your organization uses.</CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/scoping"><Target className="size-4" /> Edit scoping</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {scoping?.completed ? (
            <div className="space-y-4">
              <p className="text-sm">
                Company Grade <strong className="tnum">{scoping.result.companyGrade}</strong> (a{" "}
                <strong className="capitalize">{scoping.result.businessSize}</strong> business unit). Jobs span grades{" "}
                <strong className="tnum">1–{scoping.result.topGrade}</strong>; the CEO sits at grade{" "}
                <strong className="tnum">{scoping.result.companyGrade}</strong>.
              </p>
              <ScaleVisual bottom={scoping.result.bottomGrade} top={scoping.result.topGrade} ceo={scoping.result.ceoGrade} className="max-w-md" />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Scoping is not complete. <Link href="/scoping" className="text-primary hover:underline">Complete it now.</Link>
            </p>
          )}
        </CardContent>
      </Card>

      <CompanyGradeOverride current={org.companyGradeOverride ?? null} scopingGrade={scoping?.completed ? scoping.result.companyGrade : null} />
    </div>
  );
}

/**
 * Manual Company Grade for this vertical. Different business units grade against
 * their own ceiling (e.g. Payment=18, FinTech=18, BirMarket=17); set it here and
 * grading uses it instead of the scoping-derived grade.
 */
function CompanyGradeOverride({ current, scopingGrade }: { current: number | null; scopingGrade: number | null }) {
  const setGrade = useSetCompanyGrade();
  const [value, setValue] = React.useState(current != null ? String(current) : "");
  React.useEffect(() => { setValue(current != null ? String(current) : ""); }, [current]);

  const save = async () => {
    const n = value.trim() === "" ? null : Math.round(Number(value));
    if (n != null && (!Number.isFinite(n) || n < 16 || n > 25)) { toast.error("Company Grade 16–25 aralığında olmalıdır."); return; }
    try {
      await setGrade.mutateAsync(n);
      toast.success(n != null ? `Company Grade ${n} olaraq təyin edildi` : "Company Grade override təmizləndi");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Alınmadı");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><SlidersHorizontal className="size-4 text-primary" /> Company Grade (vertical)</CardTitle>
        <CardDescription>
          Bu şirkət/vertical üçün Company Grade-i əl ilə təyin edin (16–25). Təyin edildikdə qiymətləndirmə scoping əvəzinə bu dəyərdən istifadə edir —
          Payment/FinTech üçün 18, BirMarket üçün 17 kimi.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-2">
            <Label htmlFor="cg">Company Grade</Label>
            <Input id="cg" type="number" min={16} max={25} value={value} onChange={(e) => setValue(e.target.value)} placeholder={scopingGrade != null ? `Scoping: ${scopingGrade}` : "16–25"} className="w-40" />
          </div>
          <Button onClick={save} disabled={setGrade.isPending}>{setGrade.isPending ? "Saxlanılır…" : "Save"}</Button>
          {current != null && (
            <Button variant="ghost" onClick={() => { setValue(""); setGrade.mutate(null); }} disabled={setGrade.isPending}>Clear override</Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {current != null
            ? <>Aktiv override: <strong className="tnum">{current}</strong>. Boş qoyub Save etsəniz və ya Clear etsəniz, scoping dəyəri işləyəcək.</>
            : <>Override yoxdur — {scopingGrade != null ? <>scoping-dən gələn <strong className="tnum">{scopingGrade}</strong> istifadə olunur.</> : "scoping tamamlanmayıb."}</>}
        </p>
      </CardContent>
    </Card>
  );
}
