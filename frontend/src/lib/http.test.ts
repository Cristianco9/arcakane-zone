import { afterEach, expect, it, vi } from "vitest";
import { apiRequest } from "./http";

afterEach(() => vi.restoreAllMocks());

it("submits public API requests without requesting a CSRF cookie", async () => {
  const fetchCall = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    success: true, data: { id: 123 },
  }));
  await expect(apiRequest("/auth/registro/", {
    method: "POST",
    body: JSON.stringify({ username: "test-user" }),
  })).resolves.toEqual({ id: 123 });

  expect(fetchCall).toHaveBeenCalledTimes(1);
  expect(fetchCall).toHaveBeenCalledWith("/api/v1/auth/registro/", expect.objectContaining({
    method: "POST", credentials: "omit",
  }));
  const headers = new Headers(fetchCall.mock.calls[0][1]?.headers);
  expect(headers.has("Authorization")).toBe(false);
  expect(headers.has("X-CSRFToken")).toBe(false);
});

it("sends a bearer token and excludes cookies for protected API requests", async () => {
  const fetchCall = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    success: true, data: { id: 123 },
  }));
  await apiRequest("/auth/me/", { token: "test-opaque-token" });

  expect(fetchCall).toHaveBeenCalledTimes(1);
  const [path, options] = fetchCall.mock.calls[0];
  expect(path).toBe("/api/v1/auth/me/");
  expect(options?.credentials).toBe("omit");
  expect(new Headers(options?.headers).get("Authorization")).toBe("Bearer test-opaque-token");
});
