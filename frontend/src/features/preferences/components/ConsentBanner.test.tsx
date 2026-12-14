import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { METRICS_CONSENT_KEY } from "../consent";
import { PreferencesProvider } from "../PreferencesContext";
import { ConsentBanner } from "./ConsentBanner";

function renderBanner() {
  return render(
    <PreferencesProvider>
      <ConsentBanner />
    </PreferencesProvider>,
  );
}

describe("ConsentBanner", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("aparece cuando no hay decisión y se oculta al aceptar", async () => {
    const user = userEvent.setup();
    renderBanner();

    const banner = screen.getByRole("region", {
      name: "Preferencias de privacidad",
    });
    expect(banner).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Aceptar métricas" }));

    expect(
      screen.queryByRole("region", { name: "Preferencias de privacidad" }),
    ).not.toBeInTheDocument();
    expect(localStorage.getItem(METRICS_CONSENT_KEY)).toBe("granted");
  });

  it("saves the decision when declining metrics", async () => {
    const user = userEvent.setup();
    renderBanner();

    await user.click(screen.getByRole("button", { name: "Rechazar" }));

    expect(localStorage.getItem(METRICS_CONSENT_KEY)).toBe("denied");
  });

  it("no aparece si ya existe una decisión guardada", () => {
    localStorage.setItem(METRICS_CONSENT_KEY, "denied");
    renderBanner();

    expect(
      screen.queryByRole("region", { name: "Preferencias de privacidad" }),
    ).not.toBeInTheDocument();
  });
});
