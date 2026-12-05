export type GradeBand = {
  grade: string;
  points: number;
  minimumPercentage: number;
};

export const GRADE_BANDS: GradeBand[] = [
  { grade: "A", points: 5, minimumPercentage: 70 },
  { grade: "B", points: 4, minimumPercentage: 60 },
  { grade: "C", points: 3, minimumPercentage: 50 },
  { grade: "D", points: 2, minimumPercentage: 45 },
  { grade: "E", points: 1, minimumPercentage: 40 },
  { grade: "F", points: 0, minimumPercentage: 0 },
];

export type CreditGrade = {
  creditUnits: number;
  gradePoints: number;
};

export type GpaSummary = {
  gpa: number;
  creditUnits: number;
};

export function gradeForPercentage(percentage: number): GradeBand | null {
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) return null;
  return GRADE_BANDS.find((band) => percentage >= band.minimumPercentage) ?? null;
}

export function calculateGpa(courses: CreditGrade[]): GpaSummary | null {
  if (courses.length === 0) return null;

  let qualityPoints = 0;
  let creditUnits = 0;
  for (const course of courses) {
    if (
      !Number.isFinite(course.creditUnits)
      || course.creditUnits <= 0
      || !Number.isFinite(course.gradePoints)
      || course.gradePoints < 0
      || course.gradePoints > 5
    ) {
      return null;
    }
    qualityPoints += course.creditUnits * course.gradePoints;
    creditUnits += course.creditUnits;
  }

  return { gpa: qualityPoints / creditUnits, creditUnits };
}

export function calculateSemesterGpas<T extends CreditGrade & { semester: string }>(
  courses: T[],
): Array<GpaSummary & { semester: string }> {
  const grouped = new Map<string, CreditGrade[]>();
  for (const course of courses) {
    const semester = course.semester.trim();
    if (!semester) continue;
    const group = grouped.get(semester) ?? [];
    group.push(course);
    grouped.set(semester, group);
  }

  return Array.from(grouped, ([semester, semesterCourses]) => {
    const summary = calculateGpa(semesterCourses);
    return summary ? { semester, ...summary } : null;
  })
    .filter((summary): summary is GpaSummary & { semester: string } => summary !== null)
    .sort((a, b) => a.semester.localeCompare(b.semester, undefined, { numeric: true, sensitivity: "base" }));
}
