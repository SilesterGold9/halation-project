/**
 * Marca o PNG com o perfil de cor sRGB (chunk iCCP) para o Photoshop e o Photocraft não adivinharem o espaço de cor.
 * O perfil é gerado aqui (matriz + curva TRC sRGB), por isso funciona offline e sem ficheiros extra.
 */

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const s15 = (v: number) => Math.round(v * 65536);

/** Perfil ICC v2 mínimo e válido de sRGB (primárias adaptadas a D50, curva sRGB com 1024 pontos). */
export function srgbProfile(): Uint8Array {
  const tags: { sig: string; data: Uint8Array }[] = [];
  const enc = new TextEncoder();
  const text = (s: string) => {
    const a = enc.encode(s);
    const o = new Uint8Array(8 + a.length + 1);
    o.set(enc.encode('text'), 0);
    o.set(a, 8);
    return o;
  };
  const desc = (s: string) => {
    const a = enc.encode(s);
    const o = new Uint8Array(12 + a.length + 1 + 4 + 4 + 2 + 1 + 67);
    const dv = new DataView(o.buffer);
    o.set(enc.encode('desc'), 0);
    dv.setUint32(8, a.length + 1);
    o.set(a, 12);
    return o;
  };
  const xyz = (x: number, y: number, z: number) => {
    const o = new Uint8Array(20);
    const dv = new DataView(o.buffer);
    o.set(enc.encode('XYZ '), 0);
    dv.setInt32(8, s15(x));
    dv.setInt32(12, s15(y));
    dv.setInt32(16, s15(z));
    return o;
  };
  const N = 1024;
  const curve = (() => {
    const o = new Uint8Array(12 + N * 2);
    const dv = new DataView(o.buffer);
    o.set(enc.encode('curv'), 0);
    dv.setUint32(8, N);
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1);
      const y = x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
      dv.setUint16(12 + i * 2, Math.round(y * 65535));
    }
    return o;
  })();
  tags.push({ sig: 'desc', data: desc('sRGB IEC61966-2.1') });
  tags.push({ sig: 'cprt', data: text('Public Domain') });
  tags.push({ sig: 'wtpt', data: xyz(0.9642, 1.0, 0.8249) });
  tags.push({ sig: 'rXYZ', data: xyz(0.4360747, 0.2225045, 0.0139322) });
  tags.push({ sig: 'gXYZ', data: xyz(0.3850649, 0.7168786, 0.0971045) });
  tags.push({ sig: 'bXYZ', data: xyz(0.1430804, 0.0606169, 0.7141733) });
  tags.push({ sig: 'rTRC', data: curve });
  // gTRC e bTRC apontam para os mesmos dados (partilhados na tabela)
  const pad4 = (n: number) => (n + 3) & ~3;
  const tableSize = 4 + tags.length * 12 + 2 * 12;
  let off = 128 + tableSize;
  const entries: { sig: string; off: number; size: number }[] = [];
  const bodies: Uint8Array[] = [];
  for (const t of tags) {
    entries.push({ sig: t.sig, off, size: t.data.length });
    bodies.push(t.data);
    off += pad4(t.data.length);
  }
  const rtrc = entries.find((e) => e.sig === 'rTRC')!;
  entries.push({ sig: 'gTRC', off: rtrc.off, size: rtrc.size }, { sig: 'bTRC', off: rtrc.off, size: rtrc.size });
  const total = off;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, total);
  out.set(enc.encode('lcms'), 4);
  dv.setUint32(8, 0x02100000); // v2.1
  out.set(enc.encode('mntr'), 12);
  out.set(enc.encode('RGB '), 16);
  out.set(enc.encode('XYZ '), 20);
  out.set(enc.encode('acsp'), 36);
  dv.setInt32(68, s15(0.9642));
  dv.setInt32(72, s15(1.0));
  dv.setInt32(76, s15(0.8249));
  dv.setUint32(128, entries.length);
  entries.forEach((e, i) => {
    const p = 132 + i * 12;
    out.set(enc.encode(e.sig), p);
    dv.setUint32(p + 4, e.off);
    dv.setUint32(p + 8, e.size);
  });
  let o2 = 128 + tableSize;
  for (const b of bodies) {
    out.set(b, o2);
    o2 += pad4(b.length);
  }
  return out;
}

async function zlib(data: Uint8Array): Promise<Uint8Array> {
  const cs = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(cs).arrayBuffer());
}

const chunk = (type: string, data: Uint8Array) => {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
};

/** Insere o chunk iCCP (sRGB) logo a seguir ao IHDR. Se o PNG já tiver perfil, devolve-o como está. */
export async function tagSrgb(png: Blob): Promise<Blob> {
  try {
    const buf = new Uint8Array(await png.arrayBuffer());
    const sig = [137, 80, 78, 71, 13, 10, 26, 10];
    if (buf.length < 33 || sig.some((v, i) => buf[i] !== v)) return png;
    // percorre os chunks: se já houver iCCP/sRGB, não mexe
    let p = 8;
    const dv = new DataView(buf.buffer);
    while (p + 8 <= buf.length) {
      const len = dv.getUint32(p);
      const type = String.fromCharCode(buf[p + 4], buf[p + 5], buf[p + 6], buf[p + 7]);
      if (type === 'iCCP' || type === 'sRGB') return png;
      if (type === 'IDAT') break;
      p += 12 + len;
    }
    const prof = await zlib(srgbProfile());
    const name = new TextEncoder().encode('sRGB IEC61966-2.1');
    const data = new Uint8Array(name.length + 2 + prof.length);
    data.set(name, 0);
    data[name.length] = 0; // fim do nome
    data[name.length + 1] = 0; // método de compressão: zlib
    data.set(prof, name.length + 2);
    const ihdrEnd = 8 + 12 + 13;
    const c = chunk('iCCP', data);
    const out = new Uint8Array(buf.length + c.length);
    out.set(buf.subarray(0, ihdrEnd), 0);
    out.set(c, ihdrEnd);
    out.set(buf.subarray(ihdrEnd), ihdrEnd + c.length);
    return new Blob([out], { type: 'image/png' });
  } catch {
    return png; // sem perfil é melhor que um export falhado
  }
}
