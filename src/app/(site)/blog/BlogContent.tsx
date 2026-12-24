import Link from "next/link";

import { parseBlocks, parseInline } from "@/lib/seo/blog-blocks";

const linkClass = "font-semibold text-mat-night underline underline-offset-4";

function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((part, index) => {
        if (part.type === "bold") return <strong key={index} className="text-mat-night">{part.text}</strong>;
        if (part.type === "link")
          return part.href.startsWith("/") ? (
            <Link key={index} href={part.href} className={linkClass}>{part.text}</Link>
          ) : (
            <a key={index} href={part.href} className={linkClass}>{part.text}</a>
          );
        return part.text;
      })}
    </>
  );
}

/** A wide table scrolls inside its own box, also with the keyboard. */
export function GuideTable({ label, head, rows }: { label: string; head: readonly string[]; rows: readonly (readonly string[])[] }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="mt-5 overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-mat"
    >
      <table className="min-w-full border-collapse text-left text-base">
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col" className="bg-chalk px-4 py-3 font-bold text-mat-night">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.join("|")}>
              {row.map((cell, index) =>
                index === 0 ? (
                  <th key={index} scope="row" className="min-w-36 border-b border-chalk-line px-4 py-3 font-bold text-mat-night">
                    <Inline text={cell} />
                  </th>
                ) : (
                  <td key={index} className="min-w-28 border-b border-chalk-line px-4 py-3 text-ramp-600">
                    <Inline text={cell} />
                  </td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The text of an article (src/lib/seo/blog-blocks.ts has the format). */
export function BlogContent({ content }: { content: readonly string[] }) {
  let section = "";
  return (
    <div className="text-lg leading-relaxed text-ramp-600">
      {parseBlocks(content).map((block, index) => {
        switch (block.type) {
          case "h2":
            section = block.text;
            return (
              <h2 key={index} className="mt-12 font-display text-2xl font-black uppercase leading-tight text-mat-night">
                {block.text}
              </h2>
            );
          case "h3":
            return (
              <h3 key={index} className="mt-8 font-display text-xl font-extrabold uppercase leading-tight text-mat-night">
                {block.text}
              </h3>
            );
          case "ul":
            return (
              <ul key={index} className="mt-4 list-disc space-y-2 pl-6">
                {block.items.map((item) => <li key={item}><Inline text={item} /></li>)}
              </ul>
            );
          case "ol":
            return (
              <ol key={index} className="mt-4 list-decimal space-y-2 pl-6">
                {block.items.map((item) => <li key={item}><Inline text={item} /></li>)}
              </ol>
            );
          case "table":
            return <GuideTable key={index} label={`Tabla: ${section}`} head={block.head} rows={block.rows} />;
          default:
            return <p key={index} className="mt-4"><Inline text={block.text} /></p>;
        }
      })}
    </div>
  );
}
