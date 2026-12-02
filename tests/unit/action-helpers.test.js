import { describe, expect, it } from "vitest";
import { guarded } from "@/server/actions/helpers";
import { ServiceError } from "@/server/errors";

describe("guarded", () => {
  it("returns nothing when the call succeeds, whatever the call returns", async () => {
    // A returned value must not be mistaken for a failure: callers use "if (failure) return failure".
    expect(await guarded(async () => ({ id: "created" }))).toBeUndefined();
  });

  it("turns an expected service error into a form state with the values", async () => {
    const state = await guarded(async () => {
      throw new ServiceError("CONFLICT", "Already exists.");
    }, { name: "x" });
    expect(state).toEqual({ message: "Already exists.", values: { name: "x" } });
  });

  it("rethrows anything unexpected", async () => {
    await expect(guarded(async () => {
      throw new Error("database is down");
    })).rejects.toThrow("database is down");
  });
});
