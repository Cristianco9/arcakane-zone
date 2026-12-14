import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { server } from "@/test/server";
import { iniciarSesion } from "./api/login";
import { AuthProvider, useAuth } from "./AuthContext";

const sessionKey = "arkanezone.auth.session";
const session = {
  token: "opaque-token",
  usuario: {
    id: 1, username: "customer", email: "customer@example.com",
    first_name: "", last_name: "",
  },
};
const cookieNames = ["arkane_anon_id", "sessionid", "csrftoken", "messages", "unrelated_preference"];

function Probe({ onLogout = () => {} }: { onLogout?: () => void }) {
  const { user, logout, setSession } = useAuth();
  return (
    <>
      <output>{user?.username ?? "Signed out"}</output>
      <button onClick={() => void iniciarSesion({
        username: session.usuario.username,
        password: "test-password",
      }).then(setSession)}>Sign in</button>
      <button onClick={() => void logout().then(onLogout)}>Sign out</button>
    </>
  );
}

beforeEach(() => {
  localStorage.removeItem(sessionKey);
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const name of cookieNames) document.cookie = `${name}=; Max-Age=0; Path=/`;
  localStorage.removeItem(sessionKey);
});

it("stores the login token in the existing local record without accessing cookies", async () => {
  const user = userEvent.setup();
  const readCookies = vi.spyOn(document, "cookie", "get");
  const writeCookies = vi.spyOn(document, "cookie", "set");
  const fetchRequests = vi.spyOn(globalThis, "fetch");
  server.use(http.post("*/api/v1/auth/login/", () =>
    HttpResponse.json({ success: true, data: session }),
  ));
  render(<AuthProvider><Probe /></AuthProvider>);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByText("customer")).toBeVisible();
  expect(JSON.parse(localStorage.getItem(sessionKey) ?? "{}")).toEqual(session);
  expect(fetchRequests).toHaveBeenCalledWith("/api/v1/auth/login/", expect.objectContaining({
    method: "POST", credentials: "omit",
  }));
  expect(readCookies).not.toHaveBeenCalled();
  expect(writeCookies).not.toHaveBeenCalled();
});

it("signs out locally and expires only the obsolete cookie even if the logout request fails", async () => {
  const user = userEvent.setup();
  for (const name of cookieNames) document.cookie = `${name}=test; Path=/`;
  localStorage.setItem(sessionKey, JSON.stringify(session));
  localStorage.setItem("arkanezone.consent.metrics", "granted");
  let failRequest = () => {};
  const pending = new Promise<void>((resolve) => { failRequest = resolve; });
  const onLogout = vi.fn();
  const revoke = vi.fn();
  const fetchRequests = vi.spyOn(globalThis, "fetch");
  server.use(http.post("*/api/v1/auth/logout/", async ({ request }) => {
    revoke(request.headers.get("Authorization"));
    await pending;
    return HttpResponse.error();
  }));

  render(<AuthProvider><Probe onLogout={onLogout} /></AuthProvider>);
  await user.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByText("Signed out")).toBeVisible();
  expect(localStorage.getItem(sessionKey)).toBeNull();
  expect(localStorage.getItem("arkanezone.consent.metrics")).toBe("granted");
  expect(document.cookie).not.toContain("arkane_anon_id=");
  for (const name of cookieNames.slice(1)) expect(document.cookie).toContain(`${name}=test`);
  await waitFor(() => expect(revoke).toHaveBeenCalledWith("Bearer opaque-token"));
  expect(fetchRequests).toHaveBeenCalledWith("/api/v1/auth/logout/", expect.objectContaining({
    method: "POST", credentials: "omit", keepalive: true,
  }));
  expect(onLogout).not.toHaveBeenCalled();

  failRequest();
  await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
  expect(screen.getByText("Signed out")).toBeVisible();
});

it("can clear the obsolete cookie and remain signed out when the token is already gone", async () => {
  const user = userEvent.setup();
  document.cookie = "arkane_anon_id=test; Path=/";
  const fetchRequests = vi.spyOn(globalThis, "fetch");
  render(<AuthProvider><Probe /></AuthProvider>);

  await user.click(screen.getByRole("button", { name: "Sign out" }));

  expect(document.cookie).not.toContain("arkane_anon_id=");
  expect(screen.getByText("Signed out")).toBeVisible();
  expect(fetchRequests).not.toHaveBeenCalled();
});
