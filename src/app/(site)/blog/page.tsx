import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { PublicPageHeader, PublicPageShell, publicContainerClass } from "@/app/(site)/mat/PublicPage";
import { Schema } from "@/components/Schema";
import { GuidesScreen } from "@/components/club/web/guides/GuidesScreen";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { BLOG_CATEGORIES, listBlogPosts } from "@/lib/seo/blog";
import { KIT_PATH } from "@/lib/seo/club-kit";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { cn } from "@/lib/utils";

import { GuideClose } from "./GuidePieces";

const TITLE = "Guías y plantillas para clubes de gimnasia";
const DESCRIPTION =
  "Niveles y categorías RFEG 2027, calendario con la fecha límite de licencia y plantillas gratis de asistencia, cuotas y autorización de imagen.";
const canonical = `${getPublicSiteUrl()}/blog`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical, types: { "application/rss+xml": `${canonical}/feed.xml` } },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: canonical,
    siteName: "Zaltyko",
    type: "website",
    images: ["/og-image.png"],
  },
};

const TOOLS = [
  {
    href: "/recursos/categorias-2027",
    title: "Calculadora de categorías 2027",
    text: "Eliges el año de nacimiento y ves en qué puede competir.",
  },
  {
    href: KIT_PATH,
    title: "Plantillas gratis",
    text: "Asistencia, cuotas, autorización de fotos y temporada. Sin registro.",
  },
];

export default async function BlogIndexPage() {
  const baseUrl = getPublicSiteUrl();
  const posts = await listBlogPosts("es");
  const groups = [
    { title: "Para usar ahora", rows: TOOLS },
    ...BLOG_CATEGORIES.map((category) => ({
      title: category,
      rows: posts
        .filter((post) => post.category === category)
        .map(({ slug, title, excerpt }) => ({ href: `/blog/${slug}`, title, text: excerpt })),
    })),
  ];

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Blog",
    "@id": `${canonical}#blog`,
    name: TITLE,
    description: DESCRIPTION,
    url: canonical,
    inLanguage: "es",
    isPartOf: { "@id": `${baseUrl}/#website` },
    publisher: { "@id": `${baseUrl}/#organization` },
    blogPost: posts.map((post) => ({
      "@type": "BlogPosting",
      headline: post.title,
      url: `${canonical}/${post.slug}`,
      datePublished: post.datePublished,
      dateModified: post.dateModified,
    })),
  };

  if (isNewUiEnabled()) {
    return (
      <PublicPageShell look="blog-title" structuredData={<Schema json={structuredData} />}>
        <GuidesScreen title={TITLE} posts={posts} />
        <GuideClose />
      </PublicPageShell>
    );
  }

  return (
    <PublicPageShell structuredData={<Schema json={structuredData} />}>
      <PublicPageHeader
        titleId="blog-title"
        size="title"
        title={TITLE}
        lede="La normativa de 2027 explicada, con su fuente, y los papeles que siempre acabas buscando."
      />
      <div className="bg-white">
        <div className={cn(publicContainerClass, "py-10 lg:py-16")}>
          {groups.map(({ title, rows }, index) => (
            <section
              key={title}
              aria-labelledby={`blog-group-${index}`}
              className="grid gap-3 py-6 lg:grid-cols-[minmax(0,0.5fr)_minmax(0,1.2fr)] lg:gap-12 lg:py-10"
            >
              <h2
                id={`blog-group-${index}`}
                className="font-display text-2xl font-black uppercase leading-tight text-mat-night"
              >
                {title}
              </h2>
              <ul className="border-t border-chalk-line">
                {rows.map((row) => (
                  <li key={row.href} className="border-b border-chalk-line">
                    <Link href={row.href} className="group flex min-h-16 items-center justify-between gap-4 py-4">
                      <span className="min-w-0">
                        <span className="block text-lg font-semibold text-mat-night underline-offset-4 group-hover:underline">
                          {row.title}
                        </span>
                        <span className="mt-1 block text-ramp-600">{row.text}</span>
                      </span>
                      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-ramp-400" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <GuideClose />
    </PublicPageShell>
  );
}
