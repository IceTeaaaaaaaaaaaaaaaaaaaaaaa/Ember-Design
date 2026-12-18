/** Fuzzy-rank `items` by `q`: word prefixes beat substrings beat scattered letters. */
export function rank<T>(items: T[], q: string, text: (t: T) => string): T[] {
  const query = q.trim().toLowerCase();
  if (!query) return items;
  const scored: { t: T; s: number }[] = [];
  for (const t of items) {
    const s = score(text(t).toLowerCase(), query);
    if (s > 0) scored.push({ t, s });
  }
  scored.sort((a, b) => b.s - a.s);
  return scored.map((x) => x.t);
}

export function score(hay: string, q: string): number {
  if (hay.startsWith(q)) return 1000 - hay.length;
  const words = q.split(/\s+/).filter(Boolean);
  if (words.every((w) => new RegExp(`(^|[\\s.›/-])${escape(w)}`).test(hay))) return 800 - hay.length;
  const idx = hay.indexOf(q);
  if (idx >= 0) return 600 - idx;
  if (words.every((w) => hay.includes(w))) return 400 - hay.length;
  // Short queries: letters in order (initials like "btf").
  if (q.length > 4) return 0;
  let i = 0;
  for (const ch of hay) if (ch === q[i]) i++;
  return i === q.length ? 100 - hay.length / 10 : 0;
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
