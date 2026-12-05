const signupErrorMessages: Record<string, string> = {
  email_address_invalid: "Enter a valid email address.",
  email_address_not_authorized: "This email address is not allowed to register. Check it or contact support.",
  email_exists: "We couldn't create the account with those details. If you already have an account, try signing in or resetting your password.",
  email_provider_disabled: "Email sign-up is disabled for this Supabase project. Please contact support.",
  over_email_send_rate_limit: "Too many sign-up attempts. Wait a little while, then try again.",
  over_request_rate_limit: "Too many sign-up attempts. Wait a little while, then try again.",
  signup_disabled: "New account registration is disabled. Please contact support.",
  user_already_exists: "We couldn't create the account with those details. If you already have an account, try signing in or resetting your password.",
  weak_password: "Choose a stronger password that meets the password requirements.",
};

const fallbackMessage = "We couldn't finish setting up your account. Please try again later or contact support.";

export function getSignupErrorMessage(code: string | undefined): string {
  return code && Object.hasOwn(signupErrorMessages, code)
    ? signupErrorMessages[code]
    : fallbackMessage;
}
