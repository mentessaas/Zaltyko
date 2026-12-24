/** "Alma, Noa y Vera"; "Alma e Irene". Only what the app uses of Intl.ListFormat, in Spanish. */
class SpanishList {
  format(items: Iterable<string>): string {
    const all = [...items];
    const last = all.pop();
    if (last === undefined) return '';
    if (!all.length) return last;
    // "e" before the sound of i, but not before "hie".
    return `${all.join(', ')} ${/^(i|hi(?!e)|í|hí)/i.test(last) ? 'e' : 'y'} ${last}`;
  }
}

const intl = Intl as { ListFormat?: unknown };
intl.ListFormat ??= SpanishList;

export { SpanishList };
