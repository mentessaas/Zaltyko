// What the web already says about a day, a week, a fee or a family is said the
// same way in the app: these files are copies, never edited here.
//   node tools/sync-club.mjs          writes them again
//   node tools/sync-club.mjs --check  fails when one is out of date (a test runs it)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(app, '..', 'src');

const FILES = {
  'lib/club-ui/design.ts': 'lib/club-design.ts',
  'components/club/today/day.ts': 'lib/club/day.ts',
  'components/club/gymnasts/facts.ts': 'lib/club/facts.ts',
  'components/club/schedule/week.ts': 'lib/club/week.ts',
  'components/club/family/words.ts': 'lib/club/family-words.ts',
  'modules/scheduling/domain/calendar.ts': 'lib/club/calendar.ts',
  'modules/organizations/domain/currencies.ts': 'lib/club/currencies.ts',
  'modules/family-portal/domain/local-date.ts': 'lib/club/local-date.ts',
  'lib/offline-attendance/queue.ts': 'lib/attendance/queue.ts',
  'lib/offline-attendance/types.ts': 'lib/attendance/types.ts',
};
/** The types of the server are written by hand in contracts.ts; everything else lives next door. */
const IMPORTS = [
  [/"@\/modules\/scheduling\/domain\/calendar"/g, '"./calendar"'],
  [/"@\/modules\/family-portal\/domain\/local-date"/g, '"./local-date"'],
  [/"@\/modules\/organizations\/domain\/currencies"/g, '"./currencies"'],
  [/"@\/modules\/[^"]+"/g, '"./contracts"'],
  [/"\.\.\/today\/day"/g, '"./day"'],
  [/"\.\.\/gymnasts\/facts"/g, '"./facts"'],
  [/"@\/lib\/club-ui\/design"/g, '"@/lib/club-design"'],
];

const check = process.argv.includes('--check');
const stale = [];
for (const [from, to] of Object.entries(FILES)) {
  const original = readFileSync(join(web, from), 'utf8');
  // The colours are an exact copy: another test compares them byte by byte.
  const text = to.endsWith('club-design.ts')
    ? original
    : `/* Copy of src/${from}: edit it there and run \`npm run sync:club\`. */\n${IMPORTS.reduce((all, [find, put]) => all.replace(find, put), original)}`;
  const file = join(app, to);
  let now = null;
  try {
    now = readFileSync(file, 'utf8');
  } catch {
    // Not there yet.
  }
  if (now === text) continue;
  if (check) stale.push(to);
  else {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    console.log('written', to);
  }
}
if (stale.length) {
  console.error(`Out of date: ${stale.join(', ')}. Run \`npm run sync:club\` in mobile/.`);
  process.exit(1);
}
