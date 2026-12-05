import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "../auth-form";
import { register } from "../actions";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Create your account</h1>
        <p className="mt-1 text-muted">
          Create an account and continue directly to student verification. Email confirmation is not required.
        </p>
      </div>
      <AuthForm mode="register" action={register} />
      <p className="text-sm text-muted">
        Already registered?{" "}
        <Link href="/login" className="font-semibold text-accent underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
