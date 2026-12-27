import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

export async function applyAdminClaimForEmail(
  email: string,
  grantAdmin: boolean
): Promise<{ uid: string; admin: boolean }> {
  if (getApps().length === 0) {
    initializeApp();
  }

  const auth = getAuth();
  const user = await auth.getUserByEmail(email.trim());
  const existingClaims = user.customClaims ?? {};
  await auth.setCustomUserClaims(user.uid, {
    ...existingClaims,
    admin: grantAdmin,
  });

  if (!grantAdmin) {
    await auth.revokeRefreshTokens(user.uid);
  }

  return {
    uid: user.uid,
    admin: grantAdmin,
  };
}

export function parseCliArgs(argv: string[]): { email: string; revoke: boolean } {
  let email = "";
  let revoke = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--revoke") {
      revoke = true;
    } else if (arg === "--email" && i + 1 < argv.length) {
      const candidate = argv[i + 1];
      if (!candidate || candidate.startsWith("-")) {
        throw new Error(
          "Usage: npm --prefix functions run set-admin-claim -- --email <admin-email> [--revoke]"
        );
      }
      email = candidate;
      i += 1;
    } else if (!arg.startsWith("-") && !email) {
      email = arg;
    }
  }

  if (!email.trim()) {
    throw new Error(
      "Usage: npm --prefix functions run set-admin-claim -- --email <admin-email> [--revoke]"
    );
  }

  return { email: email.trim(), revoke };
}

async function runCli(): Promise<void> {
  const { email, revoke } = parseCliArgs(process.argv.slice(2));
  const result = await applyAdminClaimForEmail(email, !revoke);
  console.log(
    JSON.stringify({
      status: "ok",
      uid: result.uid,
      admin: result.admin,
    })
  );
}

if (require.main === module) {
  runCli().catch((error: unknown) => {
    const message =
      error instanceof Error ? error.message : "Failed to update admin claim.";
    console.error(message);
    process.exitCode = 1;
  });
}
