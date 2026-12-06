import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "../auth-form";
import { login, signInWithGoogle } from "../actions";
import { Button } from "@/components/ui/button";
import { FeedbackAlert } from "@/components/ui/alert";
import { FeedbackToast } from "@/components/ui/toast";
import { safeNext } from "@/lib/utils";

export const metadata: Metadata = { title: "Sign in" };

const errors: Record<string, string> = {
  auth_callback: "Sign-in could not be completed. Try again or contact support.",
  oauth: "Google sign-in could not start. Try again or use your email.",
  role_lookup: "Sign-in completed, but account access could not be loaded. Refresh or contact an administrator.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Sign in</h1>
        <p className="mt-1 text-muted">Use the email you registered with.</p>
      </div>
      {error && errors[error] ? (
        <>
          <FeedbackToast tone="error" title="Sign-in issue" description={errors[error]} />
          <FeedbackAlert heading="Sign-in issue">{errors[error]}</FeedbackAlert>
        </>
      ) : null}
      <AuthForm mode="login" action={login} next={next ? safeNext(next) : undefined} />
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next ? safeNext(next) : ""} />
        <Button type="submit" variant="secondary" className="w-full">
          Continue with Google
        </Button>
      </form>
      <p className="text-sm text-muted">
        New student?{" "}
        <Link href="/register" className="font-semibold text-accent underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </div>
  );
}
