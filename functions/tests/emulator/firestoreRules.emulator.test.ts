import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const COLLECTIONS = [
  "registrations",
  "razorpay_orders",
  "processed_webhooks",
  "admin_audit_logs",
] as const;

let testEnv: RulesTestEnvironment;

function parseEmulatorHost() {
  const raw = process.env.FIRESTORE_EMULATOR_HOST;
  if (!raw) {
    throw new Error(
      "FIRESTORE_EMULATOR_HOST is required; run via `npm run test:emulator`."
    );
  }
  const [host, portText] = raw.split(":");
  const port = Number(portText);
  if (!host || !Number.isInteger(port)) {
    throw new Error(`Invalid FIRESTORE_EMULATOR_HOST: ${raw}`);
  }
  return { host, port };
}

describe("firestore.rules fail-closed isolation", () => {
  beforeAll(async () => {
    const { host, port } = parseEmulatorHost();
    const rules = readFileSync(
      resolve(__dirname, "../../../firestore.rules"),
      "utf8"
    );

    testEnv = await initializeTestEnvironment({
      projectId: "demo-get-local-address",
      firestore: {
        host,
        port,
        rules,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "registrations", "GLA-SEED1234"), {
        registrationId: "GLA-SEED1234",
        paymentStatus: "unpaid",
      });
      await setDoc(doc(db, "razorpay_orders", "order_seed_1"), {
        orderId: "order_seed_1",
        registrationId: "GLA-SEED1234",
      });
      await setDoc(doc(db, "processed_webhooks", "evt_seed_1"), {
        eventId: "evt_seed_1",
        outcome: "activated",
      });
      await setDoc(doc(db, "admin_audit_logs", "log_seed_1"), {
        logId: "log_seed_1",
        registrationId: "GLA-SEED1234",
      });
    });
  });

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  const docIds: Record<(typeof COLLECTIONS)[number], string> = {
    registrations: "GLA-SEED1234",
    razorpay_orders: "order_seed_1",
    processed_webhooks: "evt_seed_1",
    admin_audit_logs: "log_seed_1",
  };

  it("denies all unauthenticated reads, queries, creates, updates, and deletes", async () => {
    const db = testEnv.unauthenticatedContext().firestore();

    for (const col of COLLECTIONS) {
      const existingRef = doc(db, col, docIds[col]);
      const newRef = doc(db, col, "new_doc_attempt");

      await assertFails(getDoc(existingRef));
      await assertFails(getDocs(collection(db, col)));
      await assertFails(setDoc(newRef, { tampered: true }));
      await assertFails(updateDoc(existingRef, { tampered: true }));
      await assertFails(deleteDoc(existingRef));
    }
  });

  it("denies all authenticated non-admin and even admin-claim client SDK reads and writes", async () => {
    const regularDb = testEnv.authenticatedContext("user_123").firestore();
    const adminClientDb = testEnv
      .authenticatedContext("admin_123", { admin: true })
      .firestore();

    for (const db of [regularDb, adminClientDb]) {
      for (const col of COLLECTIONS) {
        const existingRef = doc(db, col, docIds[col]);
        const newRef = doc(db, col, "auth_new_doc_attempt");

        await assertFails(getDoc(existingRef));
        await assertFails(getDocs(collection(db, col)));
        await assertFails(setDoc(newRef, { tampered: true }));
        await assertFails(updateDoc(existingRef, { tampered: true }));
        await assertFails(deleteDoc(existingRef));
      }
    }
  });
});
