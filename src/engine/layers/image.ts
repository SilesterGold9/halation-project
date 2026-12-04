import { R, SEL, group } from '../controls';
import { getImage } from '../images';
import type { LayerTypeDef } from '../types';
import { imageHandles } from '../handles';

export const image: LayerTypeDef = {
  id: 'image',
  handles: imageHandles,
  name: 'Imagem',
  blurb: 'A tua própria foto ou render, para aplicares efeitos por cima.',
  noColors: true,
  params: [
    ...group(
      'Imagem',
      SEL('fit', 'Ajuste', [['cover', 'Preencher'], ['contain', 'Caber'], ['stretch', 'Esticar']], 'cover'),
      R('zoom', 'Zoom', 0.2, 4, 0.01, 1),
      R('x', 'Posição X', -1, 1, 0.01, 0),
      R('y', 'Posição Y', -1, 1, 0.01, 0),
      R('rot', 'Rotação', -180, 180, 1, 0, '°'),
    ),
  ],
  draw: (ctx, w, h, L) => {
    const img = getImage(L.src);
    if (!img) return;
    const iw = img.width,
      ih = img.height,
      p = L.p;
    let dw = w,
      dh = h;
    if (p.fit !== 'stretch') {
      const k = p.fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
      dw = iw * k;
      dh = ih * k;
    }
    dw *= p.zoom;
    dh *= p.zoom;
    ctx.save();
    ctx.translate(w / 2 + (p.x * w) / 2, h / 2 + (p.y * h) / 2);
    ctx.rotate((p.rot * Math.PI) / 180);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  },
};
