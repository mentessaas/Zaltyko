import { partId } from "./guides/GuideText";
import { Sheet } from "./WebFrame";

/** On a wide screen, the way to each part of a long page. Its headings carry `partId`. */
export function PartsNav({ title, parts }: { title: string; parts: readonly string[] }) {
  return (
    <Sheet className="hidden p-6 lg:block">
      <nav aria-labelledby="parts-title">
        <h2 id="parts-title" className="text-xl font-bold">
          {title}
        </h2>
        <ol className="mt-2">
          {parts.map((part) => (
            <li key={part}>
              <a
                href={`#${partId(part)}`}
                className="flex min-h-11 items-center border-t border-club-line py-2 font-medium leading-snug underline-offset-4 hover:underline"
              >
                {part}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </Sheet>
  );
}
