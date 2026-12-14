import type { ReactNode } from "react";
import { ConsentBanner, NavigationTracker } from "../../features/preferences";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

interface PageLayoutProps {
  children: ReactNode;
}

export function PageLayout({ children }: PageLayoutProps) {
  return (
    <>
      <a
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
        className="sr-only rounded-lg bg-primary px-4 py-2 text-on-primary focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60]"
      >
        Saltar al contenido
      </a>
      <NavigationTracker />
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        {children}
      </main>
      <ConsentBanner />
      <SiteFooter />
    </>
  );
}
