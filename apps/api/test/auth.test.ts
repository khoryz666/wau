import { describe, expect, it } from "vitest";
import { harness, json, signUp } from "./helpers.js";

describe("auth", () => {
  it("signs up, reads the profile and signs out", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const me = await json(await h.request("GET", "/api/me", { cookie }));
    expect(me.user.email).toBe("aina@example.com");
    expect(me.usage.credits.remaining).toBe(40);
    expect(me.ai.mode).toBe("offline");
    await h.request("POST", "/api/auth/signout", { cookie });
    expect((await h.request("GET", "/api/me", { cookie })).status).toBe(401);
  });

  it("rejects duplicate emails and wrong passwords without saying which part is wrong", async () => {
    const h = harness();
    await signUp(h);
    expect(
      (
        await h.request("POST", "/api/auth/signup", {
          json: { email: "AINA@example.com ", password: "another one", displayName: "A" },
        })
      ).status,
    ).toBe(409);
    const bad = await h.request("POST", "/api/auth/signin", {
      json: { email: "aina@example.com", password: "wrong pass" },
    });
    expect(bad.status).toBe(401);
    expect((await json(bad)).error.message).toBe("That email and password do not match.");
  });

  it("validates sign-up input with readable messages", async () => {
    const h = harness();
    const res = await h.request("POST", "/api/auth/signup", {
      json: { email: "a@b.co", password: "short", displayName: "A" },
    });
    expect(res.status).toBe(400);
    expect((await json(res)).error.message).toMatch(/8 characters/);
  });

  it("rate limits repeated sign-in attempts", async () => {
    const h = harness();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push(
        (
          await h.request("POST", "/api/auth/signin", {
            json: { email: "x@y.co", password: "nope" },
          })
        ).status,
      );
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it("stores a key for any provider encrypted, returning only the last four characters", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const key = "sk-test-abcdefghijklmnopqrstuvwxyz1234";
    const missing = await h.request("PUT", "/api/me/key", {
      cookie,
      json: { provider: "openai-compatible", apiKey: key },
    });
    expect(missing.status).toBe(400);
    const saved = await json(
      await h.request("PUT", "/api/me/key", {
        cookie,
        json: {
          provider: "openai-compatible",
          apiKey: key,
          baseUrl: "https://llm.example.com/v1",
          model: "any-model",
        },
      }),
    );
    expect(saved.key).toEqual({
      provider: "openai-compatible",
      baseUrl: "https://llm.example.com/v1",
      model: "any-model",
      last4: "1234",
    });
    const row = h.deps.db.prepare("SELECT ciphertext FROM api_keys").get() as {
      ciphertext: Buffer;
    };
    expect(row.ciphertext.toString("utf8")).not.toContain("abcdefghij");
  });

  it("deletes the account and everything under it", async () => {
    const h = harness();
    const cookie = await signUp(h);
    await h.request("POST", "/api/courses", { cookie, json: { title: "Law", kind: "conceptual" } });
    expect((await h.request("DELETE", "/api/me", { cookie })).status).toBe(200);
    expect((h.deps.db.prepare("SELECT COUNT(*) AS n FROM courses").get() as { n: number }).n).toBe(
      0,
    );
  });
});
