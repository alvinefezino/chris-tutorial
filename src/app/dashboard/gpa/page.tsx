import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { getRoles, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { GpaCalculator } from "./gpa-calculator";

export const metadata: Metadata = { title: "GPA & CGPA calculator" };

export type PublishedExamResult = {
  exam_id: string;
  exam_title: string;
  subject_name: string;
  score_points: number;
  max_points: number;
  submitted_at: string;
};

export default async function GpaPage() {
  const user = await requireUser();
  const roles = await getRoles();
  if (!roles.includes("student")) {
    return <Card><p className="text-muted">The GPA calculator is available to student accounts.</p></Card>;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_published_results");
  if (error) throw new Error("Published results could not be loaded for the GPA calculator.");

  return (
    <GpaCalculator
      results={(data ?? []) as PublishedExamResult[]}
      storageKey={`chris-tutorial:gpa-plan:v1:${user.id}`}
    />
  );
}
