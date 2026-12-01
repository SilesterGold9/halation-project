import { extractPalette } from '../engine/palette-extract';
import { useStore } from '../state/store';

const MAX_SIDE = 1600;

export async function pickImageFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp,image/gif';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

async function decode(file: File) {
  return createImageBitmap(file);
}

/** Reduz a MAX_SIDE e devolve data URL: PNG se tiver transparência provável, senão JPEG (cabe no autosave). */
export async function fileToSrc(file: File): Promise<{ src: string; w: number; h: number }> {
  const bm = await decode(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bm.width, bm.height));
  const w = Math.max(1, Math.round(bm.width * k)),
    h = Math.max(1, Math.round(bm.height * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(bm, 0, 0, w, h);
  bm.close();
  const alpha = /png|webp|gif/i.test(file.type);
  const src = alpha ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9);
  // PNG demasiado pesado para o autosave → cai para WebP com alfa
  const final = alpha && src.length > 3.5e6 ? c.toDataURL('image/webp', 0.9) : src;
  return { src: final, w, h };
}

export async function addImageFile(file: File) {
  const st = useStore.getState();
  if (!/^image\//.test(file.type)) return st.toast('info', 'Isso não parece uma imagem (PNG, JPG ou WebP).');
  try {
    const { src, w, h } = await fileToSrc(file);
    st.addImageLayer(src, file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Imagem');
    // tela vazia: adapta o canvas à imagem (mantém a escala útil, máx 2048 no lado maior)
    if (st.scene.layers.length === 0) {
      const f = 2048 / Math.max(w, h);
      st.setCanvas({ w: Math.round(w * f), h: Math.round(h * f) });
    }
  } catch {
    st.toast('error', 'Não consegui abrir essa imagem.');
  }
}

export async function importImage() {
  const f = await pickImageFile();
  if (f) await addImageFile(f);
}

/** "Da imagem…": extrai 5 cores e aplica-as como paleta. */
export async function paletteFromImage(): Promise<string[] | null> {
  const f = await pickImageFile();
  if (!f) return null;
  try {
    const bm = await createImageBitmap(f);
    const k = 96 / Math.max(bm.width, bm.height);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bm.width * k));
    c.height = Math.max(1, Math.round(bm.height * k));
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bm, 0, 0, c.width, c.height);
    bm.close();
    return extractPalette(ctx.getImageData(0, 0, c.width, c.height).data, 5);
  } catch {
    useStore.getState().toast('error', 'Não consegui ler essa imagem.');
    return null;
  }
}
