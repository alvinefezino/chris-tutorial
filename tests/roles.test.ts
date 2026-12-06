import { describe, expect, it } from "vitest";
import { getDefaultPostLoginDestination, isAdminAccount } from "@/lib/roles";

describe("isAdminAccount", () => {
  it("recognizes all non-student, non-tutor staff roles", () => {
    expect(isAdminAccount(["super_admin"])).toBe(true);
    expect(isAdminAccount(["finance_officer"])).toBe(true);
    expect(isAdminAccount(["student", "tutor", "academic_coordinator"])).toBe(true);
  });

  it("does not classify student or tutor-only accounts as admins", () => {
    expect(isAdminAccount(["student"])).toBe(false);
    expect(isAdminAccount(["tutor"])).toBe(false);
    expect(isAdminAccount([])).toBe(false);
  });

  it("sends staff roles to the admin workspace and other accounts to the dashboard", () => {
    expect(getDefaultPostLoginDestination(["super_admin"])).toBe("/admin");
    expect(getDefaultPostLoginDestination(["records_officer"])).toBe("/admin");
    expect(getDefaultPostLoginDestination(["student"])).toBe("/dashboard");
    expect(getDefaultPostLoginDestination(["tutor"])).toBe("/dashboard");
  });
});
