"use client";

import { useEffect } from "react";
import { logger } from "@/lib/logger";
import { reportScreenError } from "@/lib/report-screen-error";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logger.error("Global error:", error);
    reportScreenError(error);
  }, [error]);

  // Sustituye al layout raíz, así que no hay Tailwind ni fuentes cargadas:
  // los colores de DESIGN.md en línea y la pila del sistema, sin dependencias.
  return (
    <html lang="es">
      <head>
        <style>{`
          body {
            margin: 0; min-height: 100dvh; display: flex; flex-direction: column; box-sizing: border-box; padding: 20px;
            font-family: Figtree, "Segoe UI", ui-sans-serif, system-ui, -apple-system, Roboto, Arial, sans-serif;
            background: #ffb8d0 linear-gradient(135deg, transparent 38%, #ffcfdf 38% 62%, transparent 62%) fixed;
            color: #161a3a;
          }
          h1, .zaltyko-brand { font-family: Gabarito, "Trebuchet MS", ui-sans-serif, system-ui; font-weight: 700; letter-spacing: -0.012em; }
          .zaltyko-global-error-retry {
            min-height: 52px; padding: 0 22px; border: 0; border-radius: 16px; background: #161a3a; color: #ffffff;
            font: inherit; font-size: 17px; font-weight: 700; cursor: pointer;
          }
          .zaltyko-global-error-retry:focus-visible { outline: 3px solid #161a3a; outline-offset: 3px; }
        `}</style>
      </head>
      <body>
        <span className="zaltyko-brand" style={{ fontSize: "19px" }}>
          Zaltyko
        </span>
        <main style={{ width: "100%", maxWidth: "460px", margin: "auto" }}>
          <h1 style={{ margin: 0, fontSize: "clamp(38px, 11vw, 56px)", lineHeight: 1.02 }}>Algo ha fallado</h1>
          <p style={{ margin: "14px 0 26px", fontSize: "18px", lineHeight: 1.45 }}>
            Vuelve a cargar la página. Si sigue igual, escríbenos a hola@zaltyko.com.
          </p>
          <button type="button" onClick={reset} className="zaltyko-global-error-retry">
            Cargar otra vez
          </button>
        </main>
      </body>
    </html>
  );
}
