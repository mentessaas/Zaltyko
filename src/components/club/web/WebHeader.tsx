"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { ZaltykoMark } from "@/components/brand/ZaltykoMark";
import { isPublicNavigationActive } from "@/lib/navigation/active";
import { cn } from "@/lib/utils";

import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";

const LINKS = [
  { href: "/features", label: "Producto" },
  { href: "/pricing", label: "Precios" },
  { href: "/ayuda", label: "Ayuda" },
];
const REGISTER = "/auth/register?role=owner";

/** The menu of the public pages. It lies on whatever colour the page begins with. */
export function WebHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  // On the way up, once the top is out of sight, it comes back over the page.
  const [back, setBack] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const read = () => {
      const now = window.scrollY;
      // A finger trembles: only what is clearly a movement counts.
      if (Math.abs(now - last) < 12 && now > 90) return;
      setBack(now > 90 && now < last);
      last = now;
    };
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      menu.current?.focus();
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);

  return (
    <header
      className={cn(
        "inset-x-0 top-0 z-30 text-[#161a3a] [--club-focus:#161a3a]",
        back || open ? "fixed" : "absolute",
        back && "club-turn-down bg-club-paper shadow-[0_10px_34px_-18px_#0b0d2070]"
      )}
    >
      <nav
        aria-label="Navegación principal"
        className="mx-auto flex min-h-[72px] max-w-[1240px] items-center gap-2 px-4 sm:px-7"
      >
        <Link
          href="/"
          aria-label="Zaltyko, inicio"
          className="mr-auto flex min-h-12 items-center gap-2.5 font-club-display text-[21px] font-bold"
        >
          <ZaltykoMark title={null} className="h-[34px] w-[34px] shrink-0" />
          Zaltyko
        </Link>
        <ul className="hidden items-center md:flex">
          {LINKS.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={isPublicNavigationActive(pathname, href) ? "page" : undefined}
                className="inline-flex min-h-12 items-center px-3.5 font-semibold underline-offset-[6px] hover:underline aria-[current=page]:underline aria-[current=page]:decoration-2"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <Link
          href="/auth/login"
          className="hidden min-h-12 items-center px-3.5 font-semibold underline-offset-[6px] hover:underline sm:inline-flex"
        >
          Entrar
        </Link>
        <ClubButton asChild className="hidden bg-[#161a3a] text-white sm:inline-flex">
          <Link href={REGISTER}>Crear mi club gratis</Link>
        </ClubButton>
        <button
          ref={menu}
          type="button"
          aria-expanded={open}
          aria-controls="web-menu"
          onClick={() => setOpen(!open)}
          className="inline-flex min-h-12 items-center gap-2 rounded-[14px] px-3 font-semibold hover:bg-[#161a3a14] md:hidden"
        >
          {open ? "Cerrar" : "Menú"}
          <ClubIcon name={open ? "cerrar" : "siguiente"} className="h-5 w-5" />
        </button>
      </nav>
      {open ? (
        <div id="web-menu" className="mx-3 rounded-[22px] bg-club-paper p-3 text-club-paper-ink shadow-[0_16px_50px_#0b0d2040] md:hidden">
          <ul>
            {[...LINKS, { href: "/auth/login", label: "Entrar" }].map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isPublicNavigationActive(pathname, href) ? "page" : undefined}
                  className="flex min-h-[52px] items-center rounded-[14px] px-3.5 font-club-display text-xl font-bold hover:bg-[#f1f1f7] aria-[current=page]:bg-[#f1f1f7]"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
          <ClubButton asChild className="mt-2 w-full bg-[#161a3a] text-white">
            <Link href={REGISTER}>Crear mi club gratis</Link>
          </ClubButton>
        </div>
      ) : null}
    </header>
  );
}
