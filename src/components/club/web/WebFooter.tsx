import Link from "next/link";

import { LANDINGS } from "@/app/(site)/landings/landing-copy";
import { ZaltykoMark } from "@/components/brand/ZaltykoMark";

const SECTIONS: Array<{ title: string; links: Array<{ label: string; href: string }> }> = [
  { title: "Para tu club", links: LANDINGS.map(({ linkLabel, path }) => ({ label: linkLabel, href: path })) },
  {
    title: "Zaltyko",
    links: [
      { label: "Qué es y quién lo hace", href: "/conoce" },
      { label: "Producto", href: "/features" },
      { label: "Precios", href: "/pricing" },
      { label: "Probar la demo", href: "/demo?origen=pie" },
      { label: "Crea tu gimnasta", href: "/crea-tu-gimnasta" },
      { label: "Crear mi club", href: "/auth/register?role=owner" },
      { label: "Entrar", href: "/auth/login" },
    ],
  },
  {
    title: "Ayuda",
    links: [
      { label: "Centro de ayuda", href: "/ayuda" },
      { label: "Guías y plantillas", href: "/blog" },
      { label: "Preguntas", href: "/faq" },
      { label: "Escríbenos", href: "/contact" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Quién está detrás", href: "/terminos#titular" },
      { label: "Términos", href: "/terminos" },
      { label: "Privacidad y cookies", href: "/politica-privacidad" },
      { label: "Contrato de datos", href: "/contrato-datos" },
      { label: "Avisar de un contenido", href: "/avisos-de-contenido" },
    ],
  },
];

export function WebFooter() {
  return (
    <footer className="bg-[#161a3a] text-white [--club-focus:#fff]">
      <div className="mx-auto grid max-w-[1240px] gap-x-10 gap-y-10 px-4 py-14 sm:px-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] lg:py-20">
        <div>
          <Link
            href="/"
            aria-label="Zaltyko, inicio"
            className="inline-flex min-h-12 items-center gap-2.5 font-club-display text-[21px] font-bold"
          >
            <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0" />
            Zaltyko
          </Link>
          <p className="mt-2 max-w-[30ch] text-[#c9cbe4]">
            Hecho en Marbella para clubes de gimnasia artística y rítmica.
          </p>
          <a
            href="mailto:hola@zaltyko.com"
            className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
          >
            hola@zaltyko.com
          </a>
        </div>
        <nav aria-label="Pie de página" className="grid grid-cols-2 gap-x-6 gap-y-9 md:grid-cols-4">
          {SECTIONS.map(({ title, links }) => (
            <div key={title} className="min-w-0">
              <h2 className="text-lg font-bold">{title}</h2>
              <ul className="mt-1.5">
                {links.map(({ label, href }) => (
                  <li key={label}>
                    <Link
                      href={href}
                      className="inline-flex min-h-11 items-center text-[#c9cbe4] underline-offset-4 hover:text-white hover:underline"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <p className="text-sm text-[#c9cbe4] lg:col-span-2">
          © {new Date().getFullYear()} Zaltyko. Sin permanencia. Ayuda en español por correo. Los clubes, nombres y
          cantidades que ves son de ejemplo.
        </p>
      </div>
    </footer>
  );
}
