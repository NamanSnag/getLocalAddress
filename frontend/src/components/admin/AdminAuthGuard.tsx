"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  onAuthStateChanged,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getFirebaseAuth } from "@/lib/firebase";

export interface AdminSession {
  idToken: string;
  getFreshIdToken: () => Promise<string>;
  email: string | null;
  signOutAdmin: () => Promise<void>;
}

interface AdminAuthGuardProps {
  children: (session: AdminSession) => ReactNode;
}

export function AdminAuthGuard({ children }: AdminAuthGuardProps) {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  const [sessionState, setSessionState] = useState<{
    idToken: string;
    email: string | null;
    user: User;
    auth: Auth;
  } | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const auth: Auth | null = getFirebaseAuth();
    if (!auth) {
      setAuthError(
        "Firebase Authentication is not configured in frontend environment variables."
      );
      setChecking(false);
      return;
    }

    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      if (!active) {
        return;
      }

      if (!user) {
        setSessionState(null);
        setChecking(false);
        routerRef.current.replace("/admin/login");
        return;
      }

      try {
        const tokenResult = await user.getIdTokenResult();
        if (!active) {
          return;
        }
        if (tokenResult.claims.admin !== true) {
          await signOut(auth);
          if (!active) {
            return;
          }
          setSessionState(null);
          setAuthError("Admin privileges are required to access this portal.");
          setChecking(false);
          return;
        }

        setAuthError(null);
        setSessionState({
          idToken: tokenResult.token,
          email: user.email,
          user,
          auth,
        });
      } catch {
        if (!active) {
          return;
        }
        setSessionState(null);
        setAuthError("Unable to verify admin session. Please sign in again.");
      } finally {
        if (active) {
          setChecking(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const session = useMemo<AdminSession | null>(() => {
    if (!sessionState) {
      return null;
    }
    return {
      idToken: sessionState.idToken,
      email: sessionState.email,
      getFreshIdToken: async () =>
        typeof sessionState.user.getIdToken === "function"
          ? sessionState.user.getIdToken()
          : sessionState.idToken,
      signOutAdmin: async () => {
        await signOut(sessionState.auth);
        routerRef.current.replace("/admin/login");
      },
    };
  }, [sessionState]);

  if (checking) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600"
        >
          Verifying admin session...
        </div>
      </main>
    );
  }

  if (authError || !session) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <div
          role="alert"
          className="space-y-4 rounded-2xl border border-rose-300 bg-rose-50 p-6 text-sm text-rose-900"
        >
          <p className="font-semibold">
            {authError ?? "Authentication required."}
          </p>
          <Link
            href="/admin/login"
            className="inline-flex min-h-12 items-center justify-center rounded-lg bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-800"
          >
            Go to Admin Sign In
          </Link>
        </div>
      </main>
    );
  }

  return <>{children(session)}</>;
}
