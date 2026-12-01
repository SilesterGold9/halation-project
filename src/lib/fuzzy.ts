const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Pontuação: início de palavra e sequência contínua valem mais; 0 = não corresponde. */
export function score(query: string, text: string): number {
  const q = norm(query).trim(),
    t = norm(text);
  if (!q) return 1;
  const idx = t.indexOf(q);
  if (idx >= 0) return 100 - idx + (idx === 0 || t[idx - 1] === ' ' ? 40 : 0);
  let ti = 0,
    sc = 0,
    prev = -2;
  for (const ch of q.replace(/\s+/g, '')) {
    const f = t.indexOf(ch, ti);
    if (f < 0) return 0;
    sc += f === prev + 1 ? 6 : 2;
    if (f === 0 || t[f - 1] === ' ') sc += 4;
    prev = f;
    ti = f + 1;
  }
  return sc;
}
