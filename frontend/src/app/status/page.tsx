"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import {
  getRegistrationStatusRequest,
  RegistrationApiError,
  saveStatusTokenForSession,
} from "@/lib/registrationApi";
import {
  validateStatusLookupInput,
  type FieldErrors,
} from "@/lib/registrationValidation";

export default function StatusLookupPage() {
  const router = useRouter();
  const baseId = useId();
  const [registrationId, setRegistrationId] = useState("");
  const [statusToken, setStatusToken] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const regIdRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading) {
      return;
    }
    setSubmitError(null);

    const validation = validateStatusLookupInput({
      registrationId,
      statusToken,
    });
    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      setSubmitError(validation.error);
      if (validation.fieldErrors.registrationId) {
        regIdRef.current?.focus();
      } else if (validation.fieldErrors.statusToken) {
        tokenRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setIsLoading(true);

    try {
      await getRegistrationStatusRequest(validation.data);
      saveStatusTokenForSession(
        validation.data.registrationId,
        validation.data.statusToken
      );
      router.push(`/status/${validation.data.registrationId}`);
    } catch (error) {
      if (error instanceof RegistrationApiError) {
        setFieldErrors(error.fieldErrors);
        setSubmitError(error.message);
      } else {
        setSubmitError("Unable to check registration status right now.");
      }
    } finally {
      setIsLoading(false);
    }
  }

  const regInputId = `${baseId}-reg-id`;
  const regHintId = `${baseId}-reg-hint`;
  const regErrId = `${baseId}-reg-err`;

  const tokenInputId = `${baseId}-token`;
  const tokenHintId = `${baseId}-token-hint`;
  const tokenErrId = `${baseId}-token-err`;

  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-12">
      <p className="text-sm font-semibold uppercase tracking-wider text-sky-700">
        Guest Status Lookup
      </p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
        Check Registration Status
      </h1>
      <p className="mt-2 text-base text-slate-600">
        Enter the Registration ID and Status Access Token shown when you
        registered.
      </p>

      <form
        method="POST"
        noValidate
        onSubmit={handleSubmit}
        className="mt-8 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
      >
        <div aria-live="polite">
          {submitError ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
            >
              <span aria-hidden="true">! </span>
              {submitError}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={regInputId}
            className="text-sm font-semibold text-slate-900"
          >
            Registration ID <span aria-hidden="true">*</span>
          </label>
          <p id={regHintId} className="text-xs text-slate-600">
            Format: GLA-XXXXXXXX
          </p>
          <input
            ref={regIdRef}
            id={regInputId}
            name="registrationId"
            type="text"
            required
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="next"
            value={registrationId}
            onChange={(e) => {
              setRegistrationId(e.target.value);
              setSubmitError(null);
              if (fieldErrors.registrationId) {
                setFieldErrors((prev) => ({
                  ...prev,
                  registrationId: undefined,
                }));
              }
            }}
            aria-invalid={fieldErrors.registrationId ? "true" : "false"}
            aria-describedby={
              fieldErrors.registrationId
                ? `${regHintId} ${regErrId}`
                : regHintId
            }
            className={`min-h-12 w-full rounded-lg border px-3.5 py-2.5 text-base text-slate-900 ${
              fieldErrors.registrationId
                ? "border-rose-600 bg-rose-50"
                : "border-slate-400 bg-white"
            }`}
          />
          {fieldErrors.registrationId ? (
            <p id={regErrId} className="text-sm font-medium text-rose-700">
              Error: {fieldErrors.registrationId}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={tokenInputId}
            className="text-sm font-semibold text-slate-900"
          >
            Status Access Token <span aria-hidden="true">*</span>
          </label>
          <p id={tokenHintId} className="text-xs text-slate-600">
            Paste the private access token issued when you registered.
          </p>
          <input
            ref={tokenRef}
            id={tokenInputId}
            name="statusToken"
            type="text"
            required
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="done"
            value={statusToken}
            onChange={(e) => {
              setStatusToken(e.target.value);
              setSubmitError(null);
              if (fieldErrors.statusToken) {
                setFieldErrors((prev) => ({
                  ...prev,
                  statusToken: undefined,
                }));
              }
            }}
            aria-invalid={fieldErrors.statusToken ? "true" : "false"}
            aria-describedby={
              fieldErrors.statusToken
                ? `${tokenHintId} ${tokenErrId}`
                : tokenHintId
            }
            className={`min-h-12 w-full rounded-lg border px-3.5 py-2.5 text-base text-slate-900 ${
              fieldErrors.statusToken
                ? "border-rose-600 bg-rose-50"
                : "border-slate-400 bg-white"
            }`}
          />
          {fieldErrors.statusToken ? (
            <p id={tokenErrId} className="text-sm font-medium text-rose-700">
              Error: {fieldErrors.statusToken}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-sky-700 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoading ? "Checking Status..." : "View Registration Status"}
        </button>
      </form>
    </main>
  );
}
