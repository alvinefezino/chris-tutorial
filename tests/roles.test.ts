import { describe, expect, it } from "vitest";
import {
  getDefaultPostLoginDestination,
  getRoleAwarePostLoginDestination,
  isAdminAccount,
} from "@/lib/roles";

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

  it("sends each account to the correct default workspace", () => {
    expect(getDefaultPostLoginDestination(["super_admin"])).toBe("/admin");
    expect(getDefaultPostLoginDestination(["records_officer"])).toBe("/admin");
    expect(getDefaultPostLoginDestination(["student"])).toBe("/dashboard");
    expect(getDefaultPostLoginDestination(["tutor"])).toBe("/tutor");
    expect(getDefaultPostLoginDestination(["student", "tutor"])).toBe("/dashboard");
  });

  it("keeps requested destinations within the account's role areas", () => {
    expect(getRoleAwarePostLoginDestination(["tutor"], "/admin/verification")).toBe("/tutor");
    expect(getRoleAwarePostLoginDestination(["tutor"], "/admin?tab=verification")).toBe("/tutor");
    expect(getRoleAwarePostLoginDestination(["tutor"], "/dashboard/profile")).toBe("/tutor");
    expect(getRoleAwarePostLoginDestination(["student"], "/tutor/sessions")).toBe("/dashboard");
    expect(getRoleAwarePostLoginDestination(["student", "tutor"], "/tutor/profile")).toBe("/tutor/profile");
    expect(getRoleAwarePostLoginDestination(["super_admin"], "/admin/verification")).toBe("/admin/verification");
  });
});
