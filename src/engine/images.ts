/** Imagens importadas (data URL → bitmap descodificado, em cache). Os desenhos das camadas são síncronos; por isso descodifica-se antes. */
type Decoded = CanvasImageSource & { width: number; height: number };
const cache = new Map<string, Decoded>();
const MAX = 16;

let decoder: (src: string) => Promise<Decoded> = async (src) => {
  const blob = await (await fetch(src)).blob();
  return (await createImageBitmap(blob)) as unknown as Decoded;
};
export const setImageDecoder = (f: typeof decoder) => (decoder = f);

export const getImage = (src?: string) => (src ? cache.get(src) : undefined);

export async function prepareImages(scene: { layers: { src?: string }[] }) {
  for (const L of scene.layers) {
    if (!L.src || cache.has(L.src)) continue;
    try {
      cache.set(L.src, await decoder(L.src));
    } catch {
      /* imagem inválida: a camada fica vazia */
    }
    while (cache.size > MAX) {
      const k = cache.keys().next().value as string;
      cache.delete(k);
    }
  }
}
