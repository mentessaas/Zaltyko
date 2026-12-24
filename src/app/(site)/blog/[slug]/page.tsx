import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PublicPageHeader, PublicPageShell, PublicReadingColumn } from "@/app/(site)/mat/PublicPage";
import { GuideScreen } from "@/components/club/web/guides/GuideScreen";
import { topicLook } from "@/components/club/web/looks";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { Schema } from "@/components/Schema";
import { getBlogSlugs, loadBlogPost } from "@/lib/seo/blog";
import { kitFile, type KitFile } from "@/lib/seo/club-kit";
import { loadBlogPostsSafe } from "@/lib/seo/related";
import { getPublicSiteUrl } from "@/lib/seo/site-url";

import { BlogContent } from "../BlogContent";
import { GuideClose, KitDownloads, Sources, guideBreadcrumb, longDate } from "../GuidePieces";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return getBlogSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const post = await loadBlogPost("es", (await params).slug);
  if (!post) return { title: "Guía no encontrada" };
  const url = `${getPublicSiteUrl()}/blog/${post.slug}`;
  return {
    title: post.title,
    description: post.description,
    keywords: post.keywords,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.description,
      url,
      siteName: "Zaltyko",
      locale: "es_ES",
      publishedTime: post.datePublished,
      modifiedTime: post.dateModified,
      authors: [post.author],
      images: ["/og-image.png"],
    },
    twitter: { card: "summary_large_image", title: post.title, description: post.description },
  };
}

export default async function BlogDetailPage({ params }: PageProps) {
  const post = await loadBlogPost("es", (await params).slug);
  if (!post) notFound();

  const baseUrl = getPublicSiteUrl();
  const url = `${baseUrl}/blog/${post.slug}`;
  const related = await loadBlogPostsSafe(post.relatedPosts);
  const downloads = post.downloads.map(kitFile).filter((file): file is KitFile => file !== undefined);

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${url}#article`,
        headline: post.title,
        description: post.description,
        image: `${baseUrl}/og-image.png`,
        datePublished: post.datePublished,
        dateModified: post.dateModified,
        inLanguage: "es",
        author: { "@type": "Organization", name: post.author, url: baseUrl },
        publisher: { "@id": `${baseUrl}/#organization` },
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        keywords: post.keywords.join(", "),
        articleSection: post.category,
        citation: post.sources.map((source) => ({ "@type": "CreativeWork", name: source.title, url: source.url })),
      },
      guideBreadcrumb(post.title, url),
    ],
  };

  if (isNewUiEnabled()) {
    return (
      <PublicPageShell look={topicLook(post.category)} structuredData={<Schema json={structuredData} />}>
        <GuideScreen post={post} checkedOn={longDate(post.dateModified)} related={related} downloads={downloads} />
        <GuideClose />
      </PublicPageShell>
    );
  }

  return (
    <PublicPageShell structuredData={<Schema json={structuredData} />}>
      <PublicPageHeader
        titleId="guide-title"
        size="title"
        back={{ href: "/blog", label: "Guías y plantillas" }}
        title={post.title}
        meta={
          <>
            Revisado el <time dateTime={post.dateModified}>{longDate(post.dateModified)}</time>
          </>
        }
        lede={post.excerpt}
      />
      <PublicReadingColumn>
        <article aria-labelledby="guide-title">
          {downloads.length > 0 ? <KitDownloads files={downloads} /> : null}
          <BlogContent content={post.content} />
          <Sources sources={post.sources} checkedOn={post.dateModified} />
        </article>
        {related.length > 0 ? (
          <nav aria-labelledby="related-title" className="mt-14 border-t border-chalk-line pt-6">
            <h2
              id="related-title"
              className="font-display text-xl font-extrabold uppercase leading-tight text-mat-night"
            >
              Sigue por aquí
            </h2>
            <ul className="mt-3">
              {related.map(({ slug, title }) => (
                <li key={slug}>
                  <Link
                    href={`/blog/${slug}`}
                    className="inline-flex min-h-11 items-center font-semibold text-mat-night underline underline-offset-4"
                  >
                    {title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </PublicReadingColumn>
      <GuideClose />
    </PublicPageShell>
  );
}
