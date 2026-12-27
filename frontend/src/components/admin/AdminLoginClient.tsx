"use client";

import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { useId, useRef, useState, type FormEvent } from "react";
import { getFirebaseAuth } from "@/lib/firebase";

export function AdminLoginClient() {
  const router = useRouter();
  const baseId = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Enter a valid admin email address.");
      emailRef.current?.focus();
      return;
    }
    if (password.length < 6) {
      setError("Enter your password (at least 6 characters).");
      passwordRef.current?.focus();
      return;
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      setError(
        "Firebase Authentication is not configured in frontend environment variables."
      );
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const credential = await signInWithEmailAndPassword(
        auth,
        trimmedEmail,
        password
      );
      const tokenResult = await credential.user.getIdTokenResult(true);
      if (tokenResult.claims.admin !== true) {
        await signOut(auth);
        setError("This account does not have admin permissions.");
        return;
      }

      router.push("/admin");
    } catch {
      setError("Invalid email or password, or sign-in was rejected.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const emailId = `${baseId}-admin-email`;
  const passwordId = `${baseId}-admin-password`;

  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16">
      <p className="text-sm font-semibold uppercase tracking-wider text-sky-700">
        Operations Portal
      </p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
        Admin Sign In
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Sign in with an authorized administrator account to manage registrations
        and Mumbai address activations.
      </p>

      <form
        method="POST"
        noValidate
        onSubmit={handleSubmit}
        className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
      >
        <div aria-live="polite">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
            >
              ! {error}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={emailId}
            className="text-sm font-semibold text-slate-900"
          >
            Admin Email
          </label>
          <input
            ref={emailRef}
            id={emailId}
            name="email"
            type="email"
            required
            autoComplete="email"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            aria-invalid={error ? "true" : "false"}
            className="min-h-12 w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-base text-slate-900"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={passwordId}
            className="text-sm font-semibold text-slate-900"
          >
            Password
          </label>
          <input
            ref={passwordRef}
            id={passwordId}
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            aria-invalid={error ? "true" : "false"}
            className="min-h-12 w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-base text-slate-900"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-sky-700 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Signing In..." : "Sign In to Admin Dashboard"}
        </button>
      </form>
    </main>
  );
}
