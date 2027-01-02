import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";

import { ClubPageBody } from "@/components/club/page/ClubPage";
import { webLook } from "@/components/club/web/looks";
import { WebFrame, webWidth } from "@/components/club/web/WebFrame";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";
import { readClubPage } from "@/modules/club-page/application/club-page";
import { CLUB_PAGE_PATH } from "@/modules/club-page/domain/club-page";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

const read = cache(async (slug: string) => {
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { user, page: await readClubPage(slug, user?.id ?? null) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { page } = await read((await params).slug);
  if (!page) return { title: "Un club | Zaltyko", robots: { index: false, follow: false } };
  return {
    title: `${page.name}, gimnasia en ${page.city} | Zaltyko`,
    description: (page.about ?? `${page.sports.join(", ")} en ${page.city}.`).replace(/\s+/g, " ").slice(0, 155),
    alternates: { canonical: `${CLUB_PAGE_PATH}/${page.slug}` },
    robots: { index: page.indexed, follow: false },
  };
}

/** The page of a club, for whoever has its address (ADR-0042). */
export default async function ClubPublicPage({ params }: Props) {
  const { slug } = await params;
  const { user, page } = await read(slug);
  if (!page) notFound();
  const name: unknown = user?.user_metadata?.full_name;
  return (
    <WebFrame footer={false} look={webLook("frambuesa", "v")}>
      <div className={cn(webWidth, "min-h-dvh pb-14 pt-[96px] lg:pb-20 lg:pt-32")}>
        <ClubPageBody
          page={page}
          signIn={user ? null : `/auth/login?${new URLSearchParams({ next: `${CLUB_PAGE_PATH}/${page.slug}` })}`}
          name={typeof name === "string" ? name.trim().slice(0, 120) : ""}
          email={user?.email ?? ""}
        />
      </div>
    </WebFrame>
  );
}
