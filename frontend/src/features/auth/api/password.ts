import { apiRequest } from "@/lib/http";

export interface CambioPasswordInput {
  old_password: string;
  new_password: string;
  new_password_confirm: string;
}

export function cambiarPassword(
  token: string | null,
  input: CambioPasswordInput,
): Promise<void> {
  return apiRequest<void>("/auth/me/password/", {
    method: "POST",
    token,
    body: JSON.stringify(input),
  });
}
