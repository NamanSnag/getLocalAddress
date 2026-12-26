"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import { StatusCard } from "@/components/StatusCard";
import {
  getRegistrationStatusRequest,
  readStatusTokenFromSession,
  RegistrationApiError,
  saveStatusTokenForSession,
  type SanitizedRegistrationStatus,
} from "@/lib/registrationApi";
import { validateStatusLookupInput } from "@/lib/registrationValidation";

export function StatusDetailClient() {
  const params = useParams<{ id: string }>();
  const tokenInputId = useId();
  const rawId = typeof params.id === "string" ? params.id : "";
  const normalizedId = rawId.trim().toUpperCase();

  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState("");
  const [registration, setRegistration] =
    useState<SanitizedRegistrationStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);

  useEffect(() => {
    const resolvedToken = readStatusTokenFromSession(normalizedId);
    if (!resolvedToken) {
      setActiveToken(null);
      setIsInitialLoading(false);
      return;
    }

    setActiveToken(resolvedToken);
    let cancelled = false;
    setIsInitialLoading(true);
    setError(null);

    const validation = validateStatusLookupInput({
      registrationId: normalizedId,
      statusToken: resolvedToken,
    });
    if (!validation.ok) {
      setError(
        validation.fieldErrors.registrationId ??
          validation.fieldErrors.statusToken ??
          validation.error
      );
      setIsInitialLoading(false);
      return;
    }

    getRegistrationStatusRequest(validation.data)
      .then((res) => {
        if (!cancelled) {
          setRegistration(res.registration);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof RegistrationApiError
              ? err.message
              : "Unable to load registration status."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsInitialLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [normalizedId]);

  async function handleTokenSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isVerifying) {
      return;
    }

    const validation = validateStatusLookupInput({
      registrationId: normalizedId,
      statusToken: tokenInput,
    });
    if (!validation.ok) {
      setError(
        validation.fieldErrors.registrationId ??
          validation.fieldErrors.statusToken ??
          validation.error
      );
      return;
    }

    setIsVerifying(true);
    setError(null);
    try {
      const res = await getRegistrationStatusRequest(validation.data);
      saveStatusTokenForSession(
        validation.data.registrationId,
        validation.data.statusToken
      );
      setActiveToken(validation.data.statusToken);
      setRegistration(res.registration);
    } catch (err) {
      setError(
        err instanceof RegistrationApiError
          ? err.message
          : "Unable to verify access token."
      );
    } finally {
      setIsVerifying(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="mb-6 flex items-center justify-between gap-4">
        <Link
          href="/status"
          className="text-sm font-medium text-sky-700 underline hover:text-sky-900"
        >
          ← Look up another registration
        </Link>
      </div>

      {isInitialLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600"
        >
          Loading registration status for {normalizedId}...
        </div>
      ) : registration ? (
        <StatusCard registration={registration} statusToken={activeToken} />
      ) : (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900">
            Verify Status Access for {normalizedId || "Registration"}
          </h1>
          <p className="text-sm text-slate-600">
            Enter your Status Access Token to view this registration record.
          </p>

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

          <form
            method="POST"
            noValidate
            onSubmit={handleTokenSubmit}
            className="space-y-4"
          >
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={tokenInputId}
                className="text-sm font-semibold text-slate-900"
              >
                Status Access Token
              </label>
              <input
                id={tokenInputId}
                name="statusToken"
                type="text"
                required
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={tokenInput}
                onChange={(e) => {
                  setTokenInput(e.target.value);
                  setError(null);
                }}
                aria-invalid={error ? "true" : "false"}
                className="min-h-12 w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-base text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={isVerifying}
              className="inline-flex min-h-12 items-center justify-center rounded-lg bg-sky-700 px-6 py-3 text-base font-semibold text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isVerifying ? "Verifying..." : "View Status"}
            </button>
          </form>
        </section>
      )}
    </main>
  );
}
