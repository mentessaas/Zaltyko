/* eslint-disable no-console */
/**
 * Compares models for the assistant with the invented cases of ./cases.ts and
 * the same requests and checks the application uses.
 *
 *   pnpm exec tsx scripts/assistant-eval/run.ts [--models a,b] [--out file.json]
 *   pnpm exec tsx scripts/assistant-eval/run.ts --real
 *
 * It asks through the Claude CLI of whoever runs it (`claude -p`), so it needs
 * no API key. The CLI adds some tokens of its own to each request: they are
 * measured with an empty one and taken away. It never reads a database.
 *
 * With --real it asks exactly as the application does (`askModel`): its model,
 * its provider and the key of the environment. See ./staging-key.sh.
 */
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { parseArgs } from "node:util";

import Anthropic from "@anthropic-ai/sdk";

import { ASSISTANT_MODEL, askModel } from "@/modules/assistant/application/model";
import { assistantProvider, PROVIDERS, type ModelRequest } from "@/modules/assistant/domain/assistant";
import { listRequest, prepareList, tidyList, type ListOutput } from "@/modules/assistant/domain/list";
import { fold, mask, maskName } from "@/modules/assistant/domain/minimise";
import { questionRequest, questionsFor, type QuestionOutput } from "@/modules/assistant/domain/questions";
import { NAME_MARK, newNumbers, noticeRequest, progressNoteRequest, readNotice, readProgressNote, type NoticeOutput, type ProgressNoteOutput } from "@/modules/assistant/domain/writing";

import { CASES, type Case } from "./cases";

/** Dollars per million tokens, first-party list prices on 2026-12-24. */
const PRICES: Record<string, [number, number]> = {
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-sonnet-5-5": [2, 10],
  "claude-sonnet-5-6": [2, 10],
  "claude-opus-5-5": [4, 20],
};
const AT_ONCE = 10;
/** The application fixes the shape with structured outputs; the CLI only takes a request in words. */
const SHAPES: Record<Case["kind"], string> = {
  list: '{"rows":[{"n":"…","a":"…","f":null,"g":"…"}]}',
  notice: '{"title":"…","body":"…"}',
  question: '{"id":"…"}',
  note: '{"body":"…"}',
};

const { values } = parseArgs({ options: { models: { type: "string", default: "claude-haiku-5-5,claude-sonnet-5-5,claude-opus-5-5" }, out: { type: "string" }, real: { type: "boolean", default: false } } });

type Reply = { text: string; input: number; output: number; ms: number };

/** `askModel` never says why it failed, so a bad key or an empty account is found here first. */
async function checkKey() {
  const provider = assistantProvider();
  if (!provider) throw new Error("There is no key for the assistant's provider in the environment.");
  const { baseURL, prefix, geo } = PROVIDERS[provider.id];
  const message = await new Anthropic({ apiKey: provider.apiKey, authToken: null, baseURL, maxRetries: 0, timeout: 30_000 }).messages.create({
    model: `${prefix}${ASSISTANT_MODEL.id}`,
    max_tokens: 16,
    ...(geo ? { inference_geo: geo } : {}),
    messages: [{ role: "user", content: "Say hello." }],
  });
  console.log(`${provider.id} answers with ${message.model}, in: ${message.usage.inference_geo ?? "the region of its address"}\n`);
}

function ask(model: string, system: string, text: string): Promise<Reply> {
  return new Promise((done, fail) => {
    const started = Date.now();
    const cli = spawn(
      process.env.CLAUDE_CLI ?? `${homedir()}/.local/bin/claude`,
      ["-p", "--model", model, "--effort", "low", "--output-format", "json", "--system-prompt", system, "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--no-session-persistence"],
      { cwd: tmpdir(), stdio: ["pipe", "pipe", "ignore"] }
    );
    let out = "";
    cli.stdout.on("data", (chunk: Buffer) => (out += chunk));
    cli.on("error", fail);
    cli.on("close", () => {
      try {
        const { result, usage, duration_api_ms: ms } = JSON.parse(out);
        done({
          text: result ?? "",
          input: usage.input_tokens + usage.cache_creation_input_tokens + usage.cache_read_input_tokens,
          output: usage.output_tokens,
          ms: ms ?? Date.now() - started,
        });
      } catch {
        fail(new Error(`${model}: ${out.slice(0, 200) || "no answer"}`));
      }
    });
    cli.stdin.end(text);
  });
}

type Check = { score: number; wrong: string[]; shown: string };

/** The request the application would send, and the marks of a careful person. */
function prepare(item: Case): { request: ModelRequest<unknown>; check: (output: unknown) => Check } {
  const marks = (rules: Array<[string, boolean]>, shown: string): Check => ({
    score: rules.filter(([, ok]) => ok).length / rules.length,
    wrong: rules.flatMap(([name, ok]) => (ok ? [] : [name])),
    shown,
  });
  const written = (text: string, source: string, must: RegExp[], mustNot: RegExp[] = []) =>
    marks(
      [
        ...must.map((rule): [string, boolean] => [`misses ${rule}`, rule.test(text)]),
        ...mustNot.map((rule): [string, boolean] => [`says ${rule}`, !rule.test(text)]),
        [`invents ${newNumbers(text, source).join(" ")}`, newNumbers(text, source).length === 0],
      ],
      text
    );
  const refused: Check = { score: 0, wrong: ["refused by the server"], shown: "" };
  switch (item.kind) {
    case "list": {
      const source = prepareList(item.text);
      return {
        request: listRequest(source),
        check: (output) => {
          const got = tidyList(output as ListOutput, source).table.split("\n").slice(1).map((row) => row.split("\t"));
          const cells = item.rows.flatMap((expected, index) =>
            expected.split("|").map((value, column): [string, boolean] => {
              const said = got[index]?.[column] ?? "";
              // «Azul» or «grupo azul» is the same group.
              const plain = (text: string) => fold(text).replace(/^(?:grupo|categoria)\s+/u, "");
              return [`${expected} → ${said || "∅"}`, plain(said) === plain(value)];
            })
          );
          return marks([...cells, [`${got.length} rows, not ${item.rows.length}`, got.length === item.rows.length]], got.map((row) => row.join("|")).join(" / "));
        },
      };
    }
    case "notice": {
      const source = mask(item.brief, { dates: false, addresses: false });
      return {
        request: noticeRequest(source),
        check: (output) => {
          const draft = readNotice(output as NoticeOutput, source, "Club Aurora");
          return draft ? written(`${draft.title}\n${draft.body}`, item.brief, item.must, item.mustNot) : refused;
        },
      };
    }
    case "question":
      return {
        request: questionRequest(item.text, questionsFor(item.coach ? "coach" : "owner")),
        check: (output) => marks([[`says ${(output as QuestionOutput).id}`, (output as QuestionOutput).id === item.id]], (output as QuestionOutput).id),
      };
    case "note": {
      const source = mask(item.brief, { dates: true, addresses: true });
      const sent = maskName(source.text, item.gymnast, NAME_MARK);
      return {
        request: progressNoteRequest(sent),
        check: (output) => {
          const draft = readProgressNote(output as ProgressNoteOutput, { sent, restore: source.restore }, item.gymnast.split(" ")[0]!);
          return draft ? written(draft.body, item.brief, item.must, item.mustNot) : refused;
        },
      };
    }
  }
}

async function main() {
  if (values.real) await checkKey();
  const models = values.real ? [ASSISTANT_MODEL.id] : values.models.split(",");
  const report: Array<{ model: string; kind: string; name: string } & Check & { input: number; output: number; ms: number }> = [];
  const own = new Map<string, number>();
  if (!values.real) await Promise.all(models.map(async (model) => own.set(model, (await ask(model, ".", ".")).input)));
  const queue = models.flatMap((model) => CASES.map((item) => ({ model, item })));
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const { model, item } = next;
        const { request, check } = prepare(item);
        if (values.real) {
          const started = Date.now();
          const answer = await askModel(request);
          const result = answer?.output ? check(answer.output) : { score: 0, wrong: [answer?.refused ? "refused by the provider" : answer ? "no valid answer" : "no answer"], shown: "" };
          report.push({ model, kind: item.kind, name: item.name, ...result, input: answer?.spent.inputTokens ?? 0, output: answer?.spent.outputTokens ?? 0, ms: Date.now() - started });
          continue;
        }
        const shape = `\n\nAnswer only with one line of JSON, with nothing before or after it: ${SHAPES[item.kind]}`;
        const reply = await ask(model, request.system + shape, request.text).catch((error: Error) => ({ text: error.message, input: 0, output: 0, ms: 0 }));
        let result: Check;
        try {
          const output = request.schema.safeParse(JSON.parse(reply.text.replace(/^```(?:json)?|```$/gmu, "")));
          result = output.success ? check(output.data) : { score: 0, wrong: ["another shape"], shown: reply.text.slice(0, 200) };
        } catch {
          result = { score: 0, wrong: ["no JSON"], shown: reply.text.slice(0, 200) };
        }
        report.push({ model, kind: item.kind, name: item.name, ...result, input: Math.max(0, reply.input - own.get(model)!), output: reply.output, ms: reply.ms });
      }
    })
  );

  const average = (numbers: number[]) => numbers.reduce((sum, value) => sum + value, 0) / Math.max(1, numbers.length);
  console.log("model | list | notice | question | note | all perfect | $ per 200 uses | seconds");
  for (const model of models) {
    const rows = report.filter((row) => row.model === model);
    const [input, output] = PRICES[model] ?? [NaN, NaN];
    const by = (kind: string) => `${Math.round(100 * average(rows.filter((row) => row.kind === kind).map((row) => row.score)))} %`;
    // Staying in one country costs 10 % more (application/model.ts).
    const each = average(rows.map((row) => ((row.input * input + row.output * output) * (values.real ? 1.1 : 1)) / 1e6));
    console.log(
      [model, by("list"), by("notice"), by("question"), by("note"), `${rows.filter((row) => row.score === 1).length}/${rows.length}`, (200 * each).toFixed(2), (average(rows.map((row) => row.ms)) / 1000).toFixed(1)].join(" | ")
    );
  }
  for (const row of report.filter((item) => item.score < 1).sort((a, b) => a.model.localeCompare(b.model))) {
    console.log(`\n${row.model} · ${row.kind} · ${row.name}: ${row.wrong.join("; ")}\n  ${row.shown.replace(/\n/gu, "\n  ")}`);
  }
  if (values.out) writeFileSync(values.out, JSON.stringify(report, null, 2));
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
