export interface Story {
  tag: 'novo' | 'melhor' | 'corrigido';
  title: string;
  body: string;
  /** id de um Look do engine: o cartão é desenhado ao vivo com o próprio Halation. */
  look?: string;
}
export interface Release {
  version: string;
  date?: string;
  headline: string;
  stories: Story[];
}

const files = import.meta.glob('../../changelog/*.json', { eager: true, import: 'default' }) as Record<string, Release>;

export const cmpVer = (a: string, b: string) => {
  const A = a.split('.').map(Number),
    B = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) - (B[i] || 0);
  return 0;
};

export const RELEASES: Release[] = Object.values(files).sort((a, b) => cmpVer(b.version, a.version));

/** Releases acima de `seen` e até à versão instalada, mais recentes primeiro. */
export const releasesSince = (seen: string, current: string) =>
  RELEASES.filter((r) => cmpVer(r.version, seen) > 0 && cmpVer(r.version, current) <= 0);

/** Reconstrói um Release a partir do corpo da release do GitHub (gerado pelo workflow a partir do changelog). */
export function parseNotes(version: string, body: string | undefined | null): Release {
  const lines = (body ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const stories: Story[] = [];
  let headline = '';
  for (const l of lines) {
    const m = l.match(/^[-*]\s+\*\*(.+?)\*\*\s*[—–-]\s*(.+)$/);
    if (m) stories.push({ tag: 'novo', title: m[1], body: m[2] });
    else if (!headline && !l.startsWith('#')) headline = l;
  }
  if (!stories.length && lines.length) stories.push({ tag: 'melhor', title: 'Melhorias', body: lines.join(' ').slice(0, 280) });
  return { version, headline: headline || `Halation ${version}`, stories };
}
