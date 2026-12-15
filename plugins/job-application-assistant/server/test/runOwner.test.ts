// Run ownership (U1 plan step 8): the ownerStatus half of P14 (BR-RUN-9, BR-RUN-10). The startup
// and shutdown half is tested with the database in step 12.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  INACTIVE_AFTER_MS,
  closeReasonFor,
  ownerStatus,
} from "../src/core/runOwner.js";
import { toTimestamp } from "../src/core/schema.js";
import { dateArb, idArb } from "./arbitraries.js";
import { check } from "./pbt.js";

const SELF = { instance: "srv_00000000-0000-4000-8000-000000000001", pid: 100 };
const OTHER = "srv_00000000-0000-4000-8000-000000000002";
const NOW = new Date("2026-12-15T20:00:00Z");
const ago = (ms: number) => toTimestamp(new Date(NOW.getTime() - ms));
const alive = () => true;
const dead = () => false;

describe("ownerStatus examples", () => {
  it("is OWN for this instance, even when the run is old and its PID looks dead", () => {
    const run = {
      ownerInstance: SELF.instance,
      ownerPid: 999,
      lastActivityAt: ago(48 * 3600_000),
    };
    expect(ownerStatus(run, SELF, NOW, dead)).toBe("OWN");
  });

  it("is ENDED when the owner process is gone", () => {
    const run = {
      ownerInstance: OTHER,
      ownerPid: 200,
      lastActivityAt: ago(1000),
    };
    expect(ownerStatus(run, SELF, NOW, dead)).toBe("ENDED");
  });

  it("is ENDED when this process reused the dead owner's PID", () => {
    const run = {
      ownerInstance: OTHER,
      ownerPid: SELF.pid,
      lastActivityAt: ago(1000),
    };
    expect(ownerStatus(run, SELF, NOW, alive)).toBe("ENDED");
  });

  it("is LIVE_OTHER at exactly 24 hours and INACTIVE one millisecond later", () => {
    // Timestamps have whole seconds, so "one millisecond later" is reached by moving now.
    const run = {
      ownerInstance: OTHER,
      ownerPid: 200,
      lastActivityAt: ago(INACTIVE_AFTER_MS),
    };
    expect(ownerStatus(run, SELF, NOW, alive)).toBe("LIVE_OTHER");
    expect(ownerStatus(run, SELF, new Date(NOW.getTime() + 1), alive)).toBe(
      "INACTIVE",
    );
  });

  it("passes the owner's PID to the process check", () => {
    const asked: number[] = [];
    ownerStatus(
      { ownerInstance: OTHER, ownerPid: 321, lastActivityAt: ago(0) },
      SELF,
      NOW,
      (pid) => {
        asked.push(pid);
        return true;
      },
    );
    expect(asked).toEqual([321]);
  });

  it("maps statuses to close reasons", () => {
    expect(closeReasonFor("OWN")).toBeNull();
    expect(closeReasonFor("LIVE_OTHER")).toBeNull();
    expect(closeReasonFor("ENDED")).toBe("session_ended");
    expect(closeReasonFor("INACTIVE")).toBe("inactive");
  });
});

describe("P14: ownerStatus", () => {
  // Few PIDs and instances, so equal values are common.
  const pidArb = fc.integer({ min: 1, max: 6 });
  const instanceArb = fc.oneof(
    fc.constant(SELF.instance),
    fc.constant(OTHER),
    idArb("server"),
  );
  const offsetArb = fc.oneof(
    fc.integer({ min: -3600_000, max: 3 * INACTIVE_AFTER_MS }),
    fc.constantFrom(
      0,
      INACTIVE_AFTER_MS - 1000,
      INACTIVE_AFTER_MS,
      INACTIVE_AFTER_MS + 1000,
    ),
  );

  it("decides as the rules say", () => {
    check(
      fc.property(
        fc.record({ ownerInstance: instanceArb, ownerPid: pidArb }),
        fc.record({ instance: instanceArb, pid: pidArb }),
        dateArb,
        offsetArb,
        fc.uniqueArray(pidArb, { maxLength: 6 }),
        (owner, self, now, offset, livePids) => {
          const last = new Date(now.getTime() - offset);
          const lastActivityAt = toTimestamp(last);
          const exists = (pid: number) => livePids.includes(pid);
          const status = ownerStatus(
            { ...owner, lastActivityAt },
            self,
            now,
            exists,
          );
          const reason = closeReasonFor(status);
          const idle =
            now.getTime() - Date.parse(lastActivityAt) > INACTIVE_AFTER_MS;

          // OWN exactly when the instance IDs are equal.
          expect(status === "OWN").toBe(owner.ownerInstance === self.instance);
          if (status === "OWN" || status === "LIVE_OTHER") {
            // Never closed.
            expect(reason).toBeNull();
          } else if (owner.ownerPid === self.pid || !exists(owner.ownerPid)) {
            // An ended owner is always closed as session_ended.
            expect(reason).toBe("session_ended");
          } else {
            expect(reason).toBe("inactive");
          }
          if (owner.ownerInstance !== self.instance) {
            const ended =
              owner.ownerPid === self.pid || !exists(owner.ownerPid);
            // Every run that is not OWN and is ended or idle for more than 24 hours is closed.
            expect(reason !== null).toBe(ended || idle);
          }
        },
      ),
    );
  });
});
