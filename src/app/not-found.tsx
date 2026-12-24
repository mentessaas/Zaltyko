import type { Metadata } from "next";
import Link from "next/link";

import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { ClubRoot } from "@/components/club/ClubRoot";
import { ClubTrouble } from "@/components/club/ClubTrouble";
import { SystemStatusPage, systemPageUi } from "@/components/system/SystemStatusPage";

// 404s nunca deben indexarse. `nocache: true` ademas bloquea caches que
// podrian servir la pagina 404 desde un crawl siguiente.
export const metadata: Metadata = {
  title: "Página no encontrada",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noarchive: true,
      "max-snippet": -1,
    },
  },
};

export default function NotFound() {
  if (isNewUiEnabled()) {
    return (
      <ClubRoot>
        <ClubTrouble
          page
          title="No encontramos esta página"
          home={{ href: "/", label: "Ir al inicio" }}
          also={{ href: "/auth/login", label: "Entrar en mi club" }}
        >
          Puede que el enlace sea antiguo o que ya no tengas acceso.
        </ClubTrouble>
      </ClubRoot>
    );
  }
  return (
    <SystemStatusPage
      code="404"
      title="Página no encontrada"
      description={<p>La página que estás buscando no existe o ha sido movida.</p>}
      actions={
        <>
          <Link href="/" className={systemPageUi.primary}>
            Ir al inicio
          </Link>
          <Link href="/dashboard" className={systemPageUi.outline}>
            Ir al dashboard
          </Link>
        </>
      }
    />
  );
}
