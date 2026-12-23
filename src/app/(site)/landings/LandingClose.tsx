import Link from "next/link";
import {
  PublicPageClose,
  registerLabel,
  tapeButtonClass,
  tapeOutlineButtonClass,
} from "@/app/(site)/mat/PublicPage";
import type { LandingCopy } from "./landing-copy";

export function LandingClose({
  copy,
  secondary,
}: {
  copy: LandingCopy;
  secondary?: { href: string; label: string };
}): JSX.Element {
  return (
    <PublicPageClose
      titleId="landing-close-title"
      title={copy.closeTitle}
      text={copy.closeText}
      actions={
        <>
          <Link
            href={`/auth/register?role=owner&origen=${copy.slug}`}
            className={tapeButtonClass}
          >
            {registerLabel()}
          </Link>
          {secondary ? (
            <Link href={secondary.href} className={tapeOutlineButtonClass}>
              {secondary.label}
            </Link>
          ) : null}
        </>
      }
      note="Gratis hasta 30 gimnastas · Sin tarjeta"
    />
  );
}
