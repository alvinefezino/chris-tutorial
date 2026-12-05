import { describe, expect, it } from "vitest";
import { getSignupErrorMessage } from "@/lib/signup-error";

describe("getSignupErrorMessage", () => {
  it("explains common sign-up problems", () => {
    expect(getSignupErrorMessage("weak_password")).toMatch(/stronger password/i);
    expect(getSignupErrorMessage("over_email_send_rate_limit")).toMatch(/too many sign-up attempts/i);
    expect(getSignupErrorMessage("email_provider_disabled")).toMatch(/email sign-up is disabled/i);
    expect(getSignupErrorMessage("user_already_exists")).toMatch(/try signing in/i);
  });

  it("uses a safe fallback for missing and unfamiliar codes", () => {
    expect(getSignupErrorMessage(undefined)).toMatch(/try again later/i);
    expect(getSignupErrorMessage("unrecognized_auth_error")).toMatch(/contact support/i);
  });
});
