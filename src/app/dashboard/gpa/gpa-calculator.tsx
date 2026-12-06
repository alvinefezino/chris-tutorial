"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import { Calculator, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FeedbackAlert } from "@/components/ui/alert";
import { ConfirmedButton } from "@/components/confirmed-button";
import { calculateGpa, calculateSemesterGpas, gradeForPercentage } from "@/lib/gpa";
import type { PublishedExamResult } from "./page";

type PlannedCourse = {
  id: string;
  examId: string;
  creditUnits: number;
  semester: string;
};

const STORAGE_UNAVAILABLE = "__gpa_storage_unavailable__";
const PLAN_STORAGE_EVENT = "gpa-plan-storage-change";

function subscribeToPlanStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(PLAN_STORAGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(PLAN_STORAGE_EVENT, onChange);
  };
}

function isPlannedCourse(value: unknown): value is PlannedCourse {
  if (typeof value !== "object" || value === null) return false;
  const course = value as Record<string, unknown>;
  return typeof course.id === "string"
    && typeof course.examId === "string"
    && typeof course.creditUnits === "number"
    && typeof course.semester === "string";
}

function MetricCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Card className="space-y-1">
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className="text-3xl font-bold tracking-tight">{value}</p>
      <p className="text-sm text-muted">{detail}</p>
    </Card>
  );
}

export function GpaCalculator({
  results,
  storageKey,
}: {
  results: PublishedExamResult[];
  storageKey: string;
}) {
  const getStorageSnapshot = useCallback(() => {
    try {
      return window.localStorage.getItem(storageKey);
    } catch {
      return STORAGE_UNAVAILABLE;
    }
  }, [storageKey]);
  const getServerSnapshot = useCallback(() => null, []);
  const savedPlan = useSyncExternalStore(subscribeToPlanStorage, getStorageSnapshot, getServerSnapshot);
  const [volatileCourses, setVolatileCourses] = useState<PlannedCourse[] | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [selectedExamId, setSelectedExamId] = useState(results[0]?.exam_id ?? "");
  const [creditUnitsInput, setCreditUnitsInput] = useState("3");
  const [semesterInput, setSemesterInput] = useState("Semester 1");
  const [formError, setFormError] = useState<string | null>(null);

  const resultById = useMemo(() => new Map(results.map((result) => [result.exam_id, result])), [results]);
  const parsedPlan = useMemo(() => {
    if (savedPlan === STORAGE_UNAVAILABLE) {
      return { courses: [] as PlannedCourse[], error: "Saved calculator data is unavailable in this browser." };
    }
    if (savedPlan === null) return { courses: [] as PlannedCourse[], error: null };
    try {
      const parsed: unknown = JSON.parse(savedPlan);
      if (!Array.isArray(parsed) || !parsed.every(isPlannedCourse)) {
        return { courses: [] as PlannedCourse[], error: "The saved calculator plan could not be read." };
      }
      return {
        courses: parsed.filter((course) => resultById.has(course.examId)),
        error: null,
      };
    } catch {
      return { courses: [] as PlannedCourse[], error: "The saved calculator plan could not be read." };
    }
  }, [resultById, savedPlan]);
  const courses = volatileCourses ?? parsedPlan.courses;
  const storageError = writeError ?? parsedPlan.error;
  const usedExamIds = useMemo(() => new Set(courses.map((course) => course.examId)), [courses]);
  const availableResults = results.filter((result) => !usedExamIds.has(result.exam_id));

  const activeSelectedExamId = availableResults.some((result) => result.exam_id === selectedExamId)
    ? selectedExamId
    : availableResults[0]?.exam_id ?? "";

  function saveCourses(nextCourses: PlannedCourse[]) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextCourses));
      setVolatileCourses(null);
      setWriteError(null);
      window.dispatchEvent(new Event(PLAN_STORAGE_EVENT));
    } catch {
      setVolatileCourses(nextCourses);
      setWriteError("Your plan could not be saved in this browser. The current calculation will remain until you leave this page.");
    }
  }

  const resolvedCourses = courses.flatMap((course) => {
    const result = resultById.get(course.examId);
    if (!result || result.max_points <= 0) return [];
    const percentage = (result.score_points / result.max_points) * 100;
    const grade = gradeForPercentage(percentage);
    if (!grade) return [];
    return [{ ...course, result, percentage, grade }];
  });
  const planIsComplete = resolvedCourses.length === courses.length
    && courses.every((course) =>
      Number.isInteger(course.creditUnits)
      && course.creditUnits >= 1
      && course.creditUnits <= 30
      && course.semester.trim().length > 0,
    );
  const total = planIsComplete
    ? calculateGpa(resolvedCourses.map((course) => ({
        creditUnits: course.creditUnits,
        gradePoints: course.grade.points,
      })))
    : null;
  const semesterSummaries = planIsComplete
    ? calculateSemesterGpas(resolvedCourses.map((course) => ({
        creditUnits: course.creditUnits,
        gradePoints: course.grade.points,
        semester: course.semester,
      })))
    : [];

  function addCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const creditUnits = Number(creditUnitsInput);
    const semester = semesterInput.trim();
    if (!availableResults.some((result) => result.exam_id === activeSelectedExamId)) {
      setFormError("Select an available published result.");
      return;
    }
    if (!Number.isInteger(creditUnits) || creditUnits < 1 || creditUnits > 30) {
      setFormError("Enter credit units from 1 to 30.");
      return;
    }
    if (semester.length < 2 || semester.length > 60) {
      setFormError("Enter a semester name between 2 and 60 characters.");
      return;
    }

    saveCourses([
      ...courses,
      { id: window.crypto.randomUUID(), examId: activeSelectedExamId, creditUnits, semester },
    ]);
    setFormError(null);
  }

  function updateCourse(id: string, updates: Partial<Pick<PlannedCourse, "creditUnits" | "semester">>) {
    saveCourses(courses.map((course) => course.id === id ? { ...course, ...updates } : course));
  }

  function clearPlan() {
    try {
      window.localStorage.removeItem(storageKey);
      setVolatileCourses(null);
      setWriteError(null);
      setFormError(null);
      window.dispatchEvent(new Event(PLAN_STORAGE_EVENT));
    } catch {
      setWriteError("The saved plan could not be cleared from this browser.");
    }
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
            <Calculator size={22} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold">GPA &amp; CGPA calculator</h1>
            <p className="mt-1 text-muted">Build course combinations from your published results.</p>
          </div>
        </div>
      </header>

      <FeedbackAlert tone="warning" heading="Estimate only">
        This uses Chris Tutorial exam scores, not official university grades. Choose each course&apos;s credit units
        and semester yourself. Your plan is saved only in this browser and is not part of your official record.
      </FeedbackAlert>

      {storageError ? (
        <FeedbackAlert heading="Local save unavailable">
          <div className="space-y-2">
            <p>{storageError}</p>
            <Button type="button" variant="secondary" onClick={clearPlan}>Clear saved plan</Button>
          </div>
        </FeedbackAlert>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2" aria-label="GPA estimates">
        <MetricCard
          label="Cumulative CGPA estimate"
          value={total ? total.gpa.toFixed(2) : "—"}
          detail={total ? `Across ${total.creditUnits} selected credit units` : "Add complete course entries to calculate"}
        />
        <MetricCard
          label="Courses in calculation"
          value={planIsComplete ? String(resolvedCourses.length) : "—"}
          detail={planIsComplete ? `${semesterSummaries.length} semesters in this plan` : "Complete each course entry"}
        />
      </section>

      {results.length === 0 ? (
        <Card className="space-y-2">
          <h2 className="font-semibold">No published results to calculate yet</h2>
          <p className="text-sm text-muted">
            Published tutorial exam results will appear here as selectable courses. You can build a combination after
            results are published.
          </p>
        </Card>
      ) : (
        <>
          <Card className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Add a course to your combination</h2>
              <p className="mt-1 text-sm text-muted">Select one published result, then enter its credit units and semester.</p>
            </div>
            {availableResults.length > 0 ? (
              <form onSubmit={addCourse} className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="gpa-result" className="block text-sm font-semibold">Published result</label>
                  <select
                    id="gpa-result"
                    value={activeSelectedExamId}
                    onChange={(event) => setSelectedExamId(event.target.value)}
                    required
                    className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base"
                  >
                    {availableResults.map((result) => {
                      const percentage = result.max_points > 0 ? (result.score_points / result.max_points) * 100 : 0;
                      return (
                        <option key={result.exam_id} value={result.exam_id}>
                          {result.subject_name} — {result.exam_title} ({percentage.toFixed(1)}%)
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="gpa-credit-units" className="block text-sm font-semibold">Credit units</label>
                  <input
                    id="gpa-credit-units"
                    type="number"
                    min="1"
                    max="30"
                    step="1"
                    value={creditUnitsInput}
                    onChange={(event) => setCreditUnitsInput(event.target.value)}
                    required
                    className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="gpa-semester" className="block text-sm font-semibold">Semester / term</label>
                  <input
                    id="gpa-semester"
                    type="text"
                    maxLength={60}
                    value={semesterInput}
                    onChange={(event) => setSemesterInput(event.target.value)}
                    placeholder="e.g. 100 Level — First Semester"
                    required
                    className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base"
                  />
                </div>
                {formError ? <FeedbackAlert className="sm:col-span-2">{formError}</FeedbackAlert> : null}
                <div className="sm:col-span-2">
                  <Button type="submit"><Plus size={18} aria-hidden="true" /> Add to combination</Button>
                </div>
              </form>
            ) : (
              <p className="text-sm text-muted">All published results have been added to this plan.</p>
            )}
          </Card>

          {courses.length > 0 ? (
            <section className="space-y-3" aria-labelledby="course-combination-heading">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="course-combination-heading" className="text-lg font-semibold">Your course combination</h2>
                  <p className="text-sm text-muted">Grade bands: A 70–100, B 60–69, C 50–59, D 45–49, E 40–44, F below 40.</p>
                </div>
                <ConfirmedButton
                  title="Clear your GPA plan?"
                  description="Remove all courses and saved credit-unit and semester details from this browser? This cannot be undone."
                  confirmLabel="Clear plan"
                  onConfirm={clearPlan}
                >
                  Clear plan
                </ConfirmedButton>
              </div>
              {!planIsComplete ? (
                <FeedbackAlert tone="warning">Enter valid credit units and a semester for each course to calculate GPA.</FeedbackAlert>
              ) : null}
              <ul className="space-y-3">
                {resolvedCourses.map((course) => (
                  <li key={course.id}>
                    <Card className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem_minmax(12rem,1fr)_auto] sm:items-end">
                      <div className="min-w-0">
                        <p className="break-words font-semibold">{course.result.subject_name}</p>
                        <p className="break-words text-sm text-muted">{course.result.exam_title}</p>
                        <p className="mt-1 text-sm font-semibold">
                          {course.percentage.toFixed(1)}% · Grade {course.grade.grade} ({course.grade.points} points)
                        </p>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor={`units-${course.id}`} className="block text-sm font-semibold">Units</label>
                        <input
                          id={`units-${course.id}`}
                          type="number"
                          min="1"
                          max="30"
                          step="1"
                          value={course.creditUnits || ""}
                          onChange={(event) => updateCourse(course.id, { creditUnits: Number(event.target.value) })}
                          className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor={`semester-${course.id}`} className="block text-sm font-semibold">Semester / term</label>
                        <input
                          id={`semester-${course.id}`}
                          type="text"
                          maxLength={60}
                          value={course.semester}
                          onChange={(event) => updateCourse(course.id, { semester: event.target.value })}
                          className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base"
                        />
                      </div>
                      <ConfirmedButton
                        variant="ghost"
                        ariaLabel={`Remove ${course.result.subject_name} from combination`}
                        title={`Remove ${course.result.subject_name}?`}
                        description="Remove this course and its saved credit-unit and semester details from your GPA plan?"
                        confirmLabel="Remove course"
                        onConfirm={() => saveCourses(courses.filter((item) => item.id !== course.id))}
                      >
                        <Trash2 size={18} aria-hidden="true" />
                        <span className="sm:hidden">Remove course</span>
                      </ConfirmedButton>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <Card><p className="text-muted">Choose published results above to build a course combination.</p></Card>
          )}

          {semesterSummaries.length > 0 ? (
            <section className="space-y-3" aria-labelledby="semester-gpas-heading">
              <h2 id="semester-gpas-heading" className="text-lg font-semibold">Semester GPA estimates</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {semesterSummaries.map((summary) => (
                  <MetricCard
                    key={summary.semester}
                    label={summary.semester}
                    value={summary.gpa.toFixed(2)}
                    detail={`${summary.creditUnits} credit units`}
                  />
                ))}
              </div>
            </section>
          ) : null}
          <p className="text-xs text-muted" role="status">Your course combination auto-saves in this browser only.</p>
        </>
      )}
    </div>
  );
}
