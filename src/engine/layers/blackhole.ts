import { R, RH, group } from '../controls';
import { blackholeHandles } from '../handles';
import type { LayerTypeDef } from '../types';
import { clamp, hash2, makeLUT, makeNoise } from '../util';

const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * Buraco negro estilizado (à Gargantua): sombra, anel de fotões, disco de acreção com o halo de lente por cima e por baixo,
 * efeito Doppler e estrelas deformadas. É uma aproximação artística por pixel, não um traçado de raios: rápida e controlável.
 * Unidades internas em raios da sombra (rs); o centro da sombra é a origem.
 */
export const blackhole: LayerTypeDef = {
  id: 'blackhole',
  name: 'Buraco negro',
  blurb: 'Sombra, disco de acreção com lente gravitacional e estrelas deformadas, ao estilo Gargantua.',
  handles: blackholeHandles,
  params: [
    ...group('Buraco negro', R('size', 'Tamanho da sombra', 0.06, 0.7, 0.005, 0.22), R('tilt', 'Inclinação do disco', 0, 89, 1, 80, '°'), R('rot', 'Rodar', 0, 360, 1, 0, '°')),
    ...group(
      'Disco',
      R('discIn', 'Borda interior', 1.1, 3, 0.05, 1.5),
      R('discOut', 'Largura do disco', 2, 9, 0.1, 5.5),
      R('bright', 'Brilho', 0.2, 5, 0.05, 2.4),
      R('doppler', 'Efeito Doppler', 0, 1, 0.01, 0.65),
      R('streaks', 'Estrias', 0, 1, 0.01, 0.4),
      R('swirl', 'Redemoinho', 0, 360, 1, 0, '°'),
    ),
    ...group('Lente', R('arcs', 'Halo do disco', 0, 1.5, 0.01, 1), R('ring', 'Anel de fotões', 0, 2, 0.01, 1), R('lens', 'Lente nas estrelas', 0, 1.6, 0.01, 1), R('stars', 'Estrelas', 0, 1, 0.01, 0.45)),
    ...group('Posição', { ...RH('x', 'X', -1, 1, 0.001, 0), noMotion: true } as any, { ...RH('y', 'Y', -1, 1, 0.001, 0), noMotion: true } as any),
  ],
  draw: (ctx, w, h, L, S) => {
    const p = L.p;
    const rs = Math.max(2, p.size * S * 0.5);
    const cx = w / 2 + p.x * S,
      cy = h / 2 + p.y * S;
    const rot = (p.rot * Math.PI) / 180,
      cr = Math.cos(rot),
      sr = Math.sin(rot);
    const inc = (p.tilt * Math.PI) / 180;
    const ci = Math.max(0.03, Math.cos(inc)),
      si = Math.sin(inc);
    const rin = p.discIn,
      rout = Math.max(rin + 0.3, p.discOut);
    const lut = makeLUT(L.colors.slice(0, 5), 256);
    const noise = makeNoise(L.seed);
    const aa = 1.3 / rs;
    const swirl = (p.swirl * Math.PI) / 180;
    const lensK = 0.9 * p.lens;
    const arcW = Math.pow(si, 6) * p.arcs;
    const kLen = 0.26;
    const starCell = Math.max(3, S / 170);
    const starRad = Math.max(0.55, S / 1700);
    const sd = (L.seed | 0) + 7;
    const img = ctx.createImageData(w, h);
    const d = img.data;

    const colAt = (t: number, out: number[], k: number) => {
      const i = Math.round(clamp(t) * 255) * 3;
      out[0] += (lut[i] / 255) * k;
      out[1] += (lut[i + 1] / 255) * k;
      out[2] += (lut[i + 2] / 255) * k;
    };
    // emissão do disco à distância r (em rs) do centro do disco, na direção do plano (xd,yd)
    const disc = (r: number, xd: number, yd: number, sideX: number, acc: number[], gain: number) => {
      if (r < rin - 0.05 || r > rout) return;
      const t = (r - rin) / (rout - rin);
      const prof = Math.pow(rin / r, 1.9) * sstep(rin - 0.05, rin + 0.14, r) * (1 - sstep(0.55, 1, t));
      if (prof <= 0.001) return;
      const a = Math.atan2(yd, xd) + swirl * Math.pow(rin / r, 1.5);
      const n = noise.n2(r * 11 + 3 * Math.cos(a), 3 * Math.sin(a));
      const st = Math.max(0, 1 + p.streaks * (n - 0.5) * 2.2);
      const dop = Math.pow(Math.max(0.05, 1 + p.doppler * 0.65 * sideX), 3);
      colAt(1 - Math.pow(t, 0.55), acc, prof * st * dop * gain);
    };

    const acc = [0, 0, 0];
    const near = [0, 0, 0];
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const u0 = px + 0.5 - cx,
          v0 = py + 0.5 - cy;
        const u = (u0 * cr + v0 * sr) / rs,
          v = (-u0 * sr + v0 * cr) / rs;
        const b = Math.sqrt(u * u + v * v) || 1e-6;
        const shadow = 1 - sstep(1 - aa, 1 + aa, b);
        acc[0] = acc[1] = acc[2] = 0;
        near[0] = near[1] = near[2] = 0;
        const sideX = -u / b; // lado que se aproxima (esquerda) brilha mais

        if (shadow < 1) {
          // estrelas, vistas através da lente
          if (p.stars > 0) {
            const s = Math.max(0.02, b - lensK / b);
            const f = s / b;
            const sx = u * f * rs,
              sy = v * f * rs;
            const ix = Math.floor(sx / starCell),
              iy = Math.floor(sy / starCell);
            const hh = hash2(ix, iy, sd);
            if (hh < p.stars * 0.16) {
              const jx = hash2(ix, iy, sd + 1),
                jy = hash2(ix, iy, sd + 2);
              const dx = sx / starCell - ix - jx,
                dy = sy / starCell - iy - jy;
              const dd = (dx * dx + dy * dy) * starCell * starCell;
              const mag = 0.3 + 0.7 * hash2(ix, iy, sd + 3);
              const k = Math.exp(-dd / (starRad * starRad)) * mag * (1 + lensK * 0.8 / (b * b));
              if (k > 0.004) {
                const tone = hash2(ix, iy, sd + 4);
                acc[0] += k * (0.85 + 0.15 * tone);
                acc[1] += k * (0.85 + 0.1 * (1 - tone));
                acc[2] += k * (0.8 + 0.2 * (1 - tone));
              }
            }
          }
          // halo do disco: a imagem da parte de trás, curvada por cima (e, mais fraca, por baixo)
          if (arcW > 0.001 && b > 0.99) {
            const r2 = rin + (b - 1) / kLen;
            if (r2 < rout) {
              const wt = v < 0 ? sstep(0.1, 0.8, -v / b) : 0.45 * sstep(0.1, 0.8, v / b);
              disc(r2, u, v, sideX, acc, arcW * wt * 2.3);
            }
          }
          // anel de fotões
          if (p.ring > 0) {
            const e = (b - 1.018) / (0.022 + aa);
            const k = Math.exp(-e * e) * p.ring * (1 + 0.5 * p.doppler * sideX);
            if (k > 0.003) colAt(1, acc, k);
          }
          // parte de trás do disco direto, fora da sombra
          const yd = v / ci;
          const rd = Math.sqrt(u * u + yd * yd);
          if (v < 0) disc(rd, u, yd, sideX, acc, 1);
        }
        // parte da frente do disco: passa à frente da sombra
        if (v >= 0) {
          const yd = v / ci;
          const rd = Math.sqrt(u * u + yd * yd);
          disc(rd, u, yd, sideX, near, 1);
        }

        const o = (py * w + px) * 4;
        const k = p.bright;
        const sky = 1 - shadow;
        let r = 1 - Math.exp(-(acc[0] * sky + near[0]) * k),
          g = 1 - Math.exp(-(acc[1] * sky + near[1]) * k),
          bl = 1 - Math.exp(-(acc[2] * sky + near[2]) * k);
        const lum = Math.max(r, g, bl);
        const a = Math.max(shadow * (1 - Math.min(1, (near[0] + near[1] + near[2]) * k)), lum);
        const al = clamp(Math.max(a, lum));
        if (al > 0.0005) {
          d[o] = (r / al) * 255;
          d[o + 1] = (g / al) * 255;
          d[o + 2] = (bl / al) * 255;
          d[o + 3] = al * 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  },
};
