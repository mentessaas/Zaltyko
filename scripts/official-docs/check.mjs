#!/usr/bin/env node
/**
 * Looks at the official documents that Zaltyko links to (src/modules/official-docs/links.json) and says what has changed since the last time.
 *
 *   node scripts/official-docs/check.mjs [--state seen.json] [--out report.md] [--only ES,MX]
 *
 * It only reads: a HEAD or a GET of public pages that need no account, one at a time in each site, with a pause. It never downloads a copy to keep,
 * and it never looks at usagym.org: its terms do not allow it (ADR-0029), so those links are for a person to look at. Nothing here changes what the
 * clubs see: the report is for whoever reviews it.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const LINKS = new URL("../../src/modules/official-docs/links.json", import.meta.url);
/** A plain name: some sites answer nothing to what looks like a browser, and none has to be told who we are. */
const AGENT = "official-docs-check/1.0";
const PAUSE = 1_500;
const PATIENCE = 30_000;
/** More than this is not read whole: its size and its date are enough. */
const MOST = 12_000_000;
/** What a site answers to a program that it does not want. */
const REFUSED = new Set([401, 403, 429]);
/** Whose terms do not let a program look at them. */
export const BY_HAND = ["usagym.org"];

export const byHand = (url) => BY_HAND.some((host) => new URL(url).hostname === host || new URL(url).hostname.endsWith(`.${host}`));

const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 24);
/** The words of a page are only worth looking at where they say how to compete: the rest have news every day. */
const WORDED = new Set(["programme", "rules", "code", "calendar"]);
/** Shorter than this, the page draws itself in the browser: there is nothing in it to compare. */
const WORDS_LEAST = 200;

/**
 * What tells one version from another. Of a document, the whole of it. Of a page, the documents it links to, or its words when it links to none: never its
 * scripts or its counters. Null when nothing can be told but that it opens: a page of news, or an empty one.
 */
export function fingerprint(type, body, kind) {
  if (type === "pdf") return hash(body);
  const html = body.toString("utf8");
  const documents = [...html.matchAll(/href\s*=\s*["']([^"']+\.(?:pdf|docx?|xlsx?)(?:[?#][^"']*)?)["']/gi)].map(([, href]) => href.split(/[?#]/)[0]);
  if (documents.length) return hash([...new Set(documents)].sort().join("\n"));
  if (!WORDED.has(kind)) return null;
  const words = html
    .replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return words.length < WORDS_LEAST ? null : hash(words);
}

/** A file of Drive is seen in a page that says nothing of it: this is where the file itself is. */
export const fileOf = (url) => {
  const id = /^https:\/\/drive\.google\.com\/file\/d\/([\w-]+)/.exec(url)?.[1];
  return id ? `https://drive.google.com/uc?export=download&id=${id}` : url;
};

/** A year in the name of a document that is already behind: there should be another one. */
export const isOld = ({ edition }, today) => {
  const years = String(edition ?? "").match(/20\d\d/g);
  return Boolean(years) && Math.max(...years.map(Number)) < Number(today.slice(0, 4));
};

/** What is new between two looks. The first time there is nothing to compare with, and only what does not open is said. */
export function compare(links, before, now, today) {
  const found = { gone: [], changed: [], old: [], hand: [], blind: [] };
  for (const link of links) {
    if (byHand(link.url)) found.hand.push(link);
    else if (!now[link.url]?.ok) {
      // One bad day is not news; twice in a row is, and only that time.
      if (before[link.url]?.fails === 1) found.gone.push({ ...link, why: now[link.url]?.why ?? "no answer" });
    } else if (!now[link.url].mark) found.blind.push(link);
    else if (before[link.url]?.mark && now[link.url].mark !== before[link.url].mark) found.changed.push(link);
    if (isOld(link, today)) found.old.push(link);
  }
  return found;
}

export function report({ gone, changed, old, hand, blind }, today) {
  const list = (links, more = () => "") => links.map((one) => `- [ ] **${one.country}** · ${one.publisher} · [${one.title}](${one.url})${more(one)}`);
  const part = (title, about, lines) => (lines.length ? [`## ${title}`, "", about, "", ...lines, ""] : []);
  return [
    `Checked on ${today} by \`scripts/official-docs/check.mjs\`. Nothing has been changed in Zaltyko: this is to be reviewed.`,
    "",
    ...part("Changed", "The document, or the list of documents of the page, is not the same as the last time.", list(changed)),
    ...part("Do not open", "Twice in a row.", list(gone, ({ why }) => ` (${why})`)),
    ...part("Of a past year", "There may already be a new edition.", list(old, ({ edition }) => ` (${edition})`)),
    ...part("To look at by hand", "Their terms do not let a program do it.", list(hand)),
    ...part("Only known to open", "A page of news, one with nothing in it for a program to compare, or a site that refuses programs.", list(blind)),
  ].join("\n");
}

const wait = (time) => new Promise((done) => setTimeout(done, time));

export async function look({ url, type, kind }) {
  try {
    const answer = await fetch(fileOf(url), { headers: { "user-agent": AGENT, accept: "*/*" }, redirect: "follow", signal: AbortSignal.timeout(PATIENCE) });
    // It is there and does not want programs: it is not asked twice, and it is not a link that is broken.
    if (REFUSED.has(answer.status)) return { ok: true, mark: null };
    if (!answer.ok) return { ok: false, why: String(answer.status) };
    const size = Number(answer.headers.get("content-length") ?? 0);
    if (size > MOST) {
      await answer.body?.cancel();
      return { ok: true, mark: `${size} ${answer.headers.get("last-modified") ?? ""}`.trim() };
    }
    const body = Buffer.from(await answer.arrayBuffer());
    // A document that is now a page is not that document any more.
    const isFile = /pdf|octet/.test(answer.headers.get("content-type") ?? "");
    if (type === "pdf" && !isFile && fileOf(url) === url) return { ok: false, why: "no longer a PDF" };
    return { ok: true, mark: fingerprint(isFile ? "pdf" : "page", body, kind) };
  } catch (error) {
    return { ok: false, why: error?.name === "TimeoutError" ? "no answer" : (error?.cause?.code ?? error?.name ?? "error") };
  }
}

async function main(args) {
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const only = option("--only")?.split(",");
  const links = JSON.parse(await readFile(LINKS, "utf8")).filter(({ country }) => !only || only.includes(country));
  const state = option("--state");
  const before = state ? JSON.parse(await readFile(state, "utf8").catch(() => "{}")) : {};
  const sites = new Map();
  for (const link of links) if (!byHand(link.url)) sites.set(new URL(link.url).hostname, [...(sites.get(new URL(link.url).hostname) ?? []), link]);
  const now = {};
  // The sites at the same time, and in each one, one after another.
  await Promise.all(
    [...sites.values()].map(async (mine) => {
      for (const link of new Map(mine.map((one) => [one.url, one])).values()) {
        now[link.url] = await look(link);
        await wait(PAUSE);
        const { mark } = before[link.url] ?? {};
        if (!now[link.url].mark || !mark || now[link.url].mark === mark) continue;
        // Something is not the same. A page that is not the same twice in a minute either changes by itself, and it says nothing.
        const again = await look(link);
        if (again.ok && again.mark !== now[link.url].mark) now[link.url] = { ok: true, mark: null };
        await wait(PAUSE);
      }
    })
  );
  const today = new Date().toISOString().slice(0, 10);
  const found = compare(links, before, now, today);
  const text = report(found, today);
  if (option("--out")) await writeFile(option("--out"), text);
  // What did not open keeps its mark, and how many times it has failed: when it comes back, it is compared with the last one seen. What is no longer linked is forgotten.
  if (state) await writeFile(state, `${JSON.stringify(Object.fromEntries(Object.entries(now).map(([url, one]) => [url, one.ok ? one : { ...one, mark: before[url]?.mark, fails: (before[url]?.fails ?? 0) + 1 }])), null, 1)}\n`);
  const news = found.changed.length + found.gone.length;
  console.log(`${links.length} links; ${found.changed.length} changed, ${found.gone.length} do not open, ${found.old.length} of a past year, ${found.hand.length} by hand, ${found.blind.length} only known to open`);
  console.log(`news=${news > 0}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main(process.argv.slice(2));
