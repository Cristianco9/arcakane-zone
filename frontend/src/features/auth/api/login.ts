import { apiRequest, ApiError } from "@/lib/http";
import type { SesionAuth } from "../types";
import { z } from "zod";
import { sessionSchema, type SesionAuth } from "../types";
import { ApiError, type ApiEnvelopeError } from "./registro";

const API_BASE = "/api/v1";

export interface LoginPayload {
  username: string;
  password: string;
}

export async function iniciarSesion(
  payload: LoginPayload,
  signal?: AbortSignal,
): Promise<SesionAuth> {
  return login("login", payload, signal);
}

export async function iniciarSesionAdmin(payload: LoginPayload, signal?: AbortSignal) {
  const session = await login("admin/login", payload, signal);
  return sessionSchema.extend({ expires_at: z.iso.datetime({ offset: true }) }).parse(session);
}

async function login(endpoint: "login" | "admin/login", payload: LoginPayload, signal?: AbortSignal) {
  const res = await fetch(`${API_BASE}/auth/${endpoint}/`, {
    // El portal administrativo utiliza el token, incluso si hay una cookie comercial.
    credentials: endpoint === "admin/login" ? "omit" : "same-origin",
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export { ApiError };
