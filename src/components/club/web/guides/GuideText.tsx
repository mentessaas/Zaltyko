import Link from "next/link";
import type { ReactNode } from "react";

import { parseBlocks, parseInline } from "@/lib/seo/blog-blocks";

const link = "font-semibold text-club-ink underline decoration-2 underline-offset-4 decoration-[var(--group)]";

function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((part, index) => {
        if (part.type === "bold")
          return (
            <strong key={index} className="font-bold text-club-ink">
              {part.text}
            </strong>
          );
        if (part.type !== "link") return part.text;
        return part.href.startsWith("/") ? (
          <Link key={index} href={part.href} className={link}>
            {part.text}
          </Link>
        ) : (
          <a key={index} href={part.href} className={link}>
            {part.text}
          </a>
        );
      })}
    </>
  );
}

/** «Conjuntos de base» → «conjuntos-de-base», to go straight to a part of the guide. */
export const partId = (title: string) =>
  title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** The parts of a guide, in order. */
export const partsOf = (content: readonly string[]) =>
  parseBlocks(content).flatMap((block) => (block.type === "h2" ? [block.text] : []));

/**
 * The table wears the colour of the page. On a phone each row is a piece of its
 * own, with the name of each column beside its value (`club-table`): a date that
 * is out of sight is a date that somebody misses. The roles say it is still a
 * table, which its display no longer does.
 */
export function DressedTable({
  label,
  head,
  rows,
}: {
  label: string;
  head: readonly string[];
  rows: readonly (readonly string[])[];
}) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="mt-5 overflow-x-auto rounded-[18px]">
      <table role="table" className="club-table min-w-full border-separate border-spacing-0 text-left text-base">
        <thead role="rowgroup">
          <tr role="row">
            {head.map((cell) => (
              <th key={cell} role="columnheader" scope="col" className="bg-group px-4 py-3 font-bold text-white">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <tr
              role="row"
              key={row.join("|")}
              className="odd:bg-[color-mix(in_srgb,var(--group-light)_26%,var(--club-bg))] even:bg-[color-mix(in_srgb,var(--group-light)_11%,var(--club-bg))]"
            >
              {row.map((cell, index) =>
                index === 0 ? (
                  <th key={index} role="rowheader" scope="row" className="min-w-28 px-4 py-3 text-[17px] font-bold text-club-ink">
                    <Inline text={cell} />
                  </th>
                ) : (
                  <td key={index} role="cell" data-label={head[index]} className="min-w-24 px-4 py-3 text-club-ink">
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

const Heading = ({ id, children }: { id?: string; children: ReactNode }) => (
  <h2 id={id} className="mt-12 scroll-mt-24 text-balance text-club-ink text-[clamp(26px,3vw,34px)] font-bold !leading-tight first:mt-0">
    {children}
  </h2>
);

/** The text of a guide (src/lib/seo/blog-blocks.ts has the format). */
export function GuideText({ content }: { content: readonly string[] }) {
  let part = "";
  return (
    <div className="text-lg leading-relaxed text-club-soft marker:text-[var(--group)] [&>:not([role=region])]:max-w-[58ch]">
      {parseBlocks(content).map((block, index) => {
        switch (block.type) {
          case "h2":
            part = block.text;
            return (
              <Heading key={index} id={partId(block.text)}>
                {block.text}
              </Heading>
            );
          case "h3":
            return (
              <h3 key={index} className="mt-8 text-[22px] font-bold text-club-ink">
                {block.text}
              </h3>
            );
          case "ul":
            return (
              <ul key={index} className="mt-4 list-disc space-y-2.5 pl-6 marker:text-[1.3em] marker:text-[var(--group)]">
                {block.items.map((item) => (
                  <li key={item}>
                    <Inline text={item} />
                  </li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={index} className="mt-5 grid gap-2.5">
                {block.items.map((item, step) => (
                  <li key={item} className="flex gap-3.5">
                    <span
                      aria-hidden="true"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-group font-club-display text-lg font-bold text-white"
                    >
                      {step + 1}
                    </span>
                    <span className="min-w-0 pt-1">
                      <Inline text={item} />
                    </span>
                  </li>
                ))}
              </ol>
            );
          case "table":
            return <DressedTable key={index} label={`Tabla: ${part}`} head={block.head} rows={block.rows} />;
          default:
            return (
              <p key={index} className={index === 0 ? "text-xl leading-relaxed text-club-ink" : "mt-4"}>
                <Inline text={block.text} />
              </p>
            );
        }
      })}
    </div>
  );
}
