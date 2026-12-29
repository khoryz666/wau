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

  it("lets a whole class behind one address sign up and sign in", async () => {
    const h = harness();
    for (let i = 0; i < 12; i++) {
      const cookie = await signUp(h, `student${i}@example.com`);
      expect(cookie).toContain("wau_session=");
      const res = await h.request("POST", "/api/auth/signin", {
        json: { email: `student${i}@example.com`, password: "correct horse" },
      });
      expect(res.status).toBe(200);
    }
    const signUpAgain = () =>
      h.request("POST", "/api/auth/signup", { json: { email: "x", password: "x" } });
    for (let i = 12; i < 100; i++) expect((await signUpAgain()).status).toBe(400);
    expect((await signUpAgain()).status).toBe(429);
  });

  it("rate limits failed sign-ins, also when sent all at once", async () => {
    const h = harness();
    await signUp(h);
    const signIn = async (password: string) =>
      (
        await h.request("POST", "/api/auth/signin", {
          json: { email: "aina@example.com", password },
        })
      ).status;
    const guesses = await Promise.all(Array.from({ length: 11 }, () => signIn("wrong")));
    expect(guesses.sort()).toEqual([...Array<number>(10).fill(401), 429]);
    expect(await signIn("correct horse")).toBe(429);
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
