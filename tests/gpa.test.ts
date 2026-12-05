import { describe, expect, it } from "vitest";
import { calculateGpa, calculateSemesterGpas, gradeForPercentage } from "@/lib/gpa";

describe("gradeForPercentage", () => {
  it.each([
    [100, "A", 5],
    [70, "A", 5],
    [69.99, "B", 4],
    [60, "B", 4],
    [59.99, "C", 3],
    [50, "C", 3],
    [45, "D", 2],
    [40, "E", 1],
    [39.99, "F", 0],
    [0, "F", 0],
  ])("maps %s%% to grade %s (%s points)", (percentage, grade, points) => {
    expect(gradeForPercentage(percentage)).toMatchObject({ grade, points });
  });

  it("rejects scores outside the percentage range", () => {
    expect(gradeForPercentage(-1)).toBeNull();
    expect(gradeForPercentage(101)).toBeNull();
    expect(gradeForPercentage(Number.NaN)).toBeNull();
  });
});

describe("GPA calculations", () => {
  it("calculates a credit-weighted GPA", () => {
    expect(calculateGpa([
      { creditUnits: 3, gradePoints: 5 },
      { creditUnits: 2, gradePoints: 4 },
    ])).toEqual({ gpa: 4.6, creditUnits: 5 });
  });

  it("rejects empty or invalid course data", () => {
    expect(calculateGpa([])).toBeNull();
    expect(calculateGpa([{ creditUnits: 0, gradePoints: 5 }])).toBeNull();
  });

  it("groups courses by semester and sorts semester labels naturally", () => {
    expect(calculateSemesterGpas([
      { semester: "Year 2 Semester 1", creditUnits: 2, gradePoints: 4 },
      { semester: "Year 1 Semester 2", creditUnits: 3, gradePoints: 3 },
      { semester: "Year 1 Semester 1", creditUnits: 1, gradePoints: 5 },
      { semester: "Year 1 Semester 1", creditUnits: 3, gradePoints: 4 },
    ])).toEqual([
      { semester: "Year 1 Semester 1", gpa: 4.25, creditUnits: 4 },
      { semester: "Year 1 Semester 2", gpa: 3, creditUnits: 3 },
      { semester: "Year 2 Semester 1", gpa: 4, creditUnits: 2 },
    ]);
  });
});
