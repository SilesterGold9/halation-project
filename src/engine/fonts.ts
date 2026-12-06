import anton from '@fontsource/anton/files/anton-latin-400-normal.woff2?inline';
import bebas from '@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2?inline';
import archivo from '@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2?inline';
import playfair from '@fontsource/playfair-display/files/playfair-display-latin-900-normal.woff2?inline';
import grotesk from '@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2?inline';

/** Fontes que vão dentro da app (licença OFL): funcionam offline e iguais em Windows, Mac e Linux. Têm um só peso. */
export const BUNDLED: Record<string, { family: string; url: string; weight: number; label: string }> = {
  anton: { family: 'Anton', url: anton, weight: 400, label: 'Anton (condensada forte)' },
  bebas: { family: 'Bebas Neue', url: bebas, weight: 400, label: 'Bebas Neue (títulos)' },
  archivo: { family: 'Archivo Black', url: archivo, weight: 400, label: 'Archivo Black' },
  playfair: { family: 'Playfair Display', url: playfair, weight: 900, label: 'Playfair Display (serifa)' },
  grotesk: { family: 'Space Grotesk', url: grotesk, weight: 700, label: 'Space Grotesk' },
};

const loaded = new Map<string, Promise<void>>();
const host = () => ((globalThis as any).fonts ?? (typeof document !== 'undefined' ? document.fonts : undefined)) as FontFaceSet | undefined;

/** Regista a fonte (no worker ou na página) e espera que esteja pronta: o desenho do texto é síncrono. */
export function ensureFont(id: string): Promise<void> {
  const f = BUNDLED[id];
  if (!f) return Promise.resolve();
  let p = loaded.get(id);
  if (!p) {
    p = (async () => {
      try {
        // bytes diretos (sem passar por um pedido a um data URL dentro do worker)
        const bin = atob(f.url.slice(f.url.indexOf(',') + 1));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const face = new FontFace(f.family, bytes.buffer, { weight: String(f.weight) });
        await face.load();
        host()?.add(face);
      } catch {
        /* sem FontFace: o texto usa a letra de recurso */
      }
    })();
    loaded.set(id, p);
  }
  return p;
}

export async function prepareFonts(scene: { layers: { type: string; visible?: boolean; p: Record<string, any> }[] }) {
  const ids = new Set<string>();
  for (const L of scene.layers) if (L.type === 'text' && BUNDLED[L.p.font]) ids.add(L.p.font);
  await Promise.all([...ids].map(ensureFont));
}
