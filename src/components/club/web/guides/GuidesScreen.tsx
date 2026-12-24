import { BLOG_CATEGORIES, type BlogSummary } from "@/lib/seo/blog";
import { KIT_PATH } from "@/lib/seo/club-kit";

import { pageLook, topicLook } from "../looks";
import { webWidth } from "../WebFrame";
import { WebHero } from "../WebPieces";
import { TopicBlock, type GuideCard } from "./TopicBlock";

const TOOLS: GuideCard[] = [
  {
    href: "/recursos/categorias-2027",
    title: "Calculadora de categorías 2027",
    text: "Eliges el año de nacimiento y ves en qué puede competir.",
    art: "calculadora",
  },
  {
    href: KIT_PATH,
    title: "Plantillas gratis",
    text: "Asistencia, cuotas, autorización de fotos y temporada. Sin registro.",
    art: "plantillas",
  },
];

/** Every guide, by topic. */
export function GuidesScreen({ title, posts }: { title: string; posts: BlogSummary[] }) {
  const topics = [
    { title: "Para usar ahora", cards: TOOLS },
    ...BLOG_CATEGORIES.map((category) => ({
      title: category,
      cards: posts
        .filter((post) => post.category === category)
        .map(({ slug, title: name, excerpt }) => ({ href: `/blog/${slug}`, title: name, text: excerpt, art: slug })),
    })),
  ];
  return (
    <>
      <WebHero
        id="blog-title"
        look={pageLook("blog-title")}
        title={title}
        lede="La normativa de 2027 explicada, con su fuente, y los papeles que siempre acabas buscando."
        size="guide"
      />
      <div className={`${webWidth} grid gap-4 pb-14 lg:gap-6 lg:pb-20`}>
        {topics.map(({ title: topic, cards }, index) => (
          <TopicBlock key={topic} id={`blog-group-${index}`} title={topic} look={topicLook(topic)} cards={cards} />
        ))}
      </div>
    </>
  );
}
