/** Extrai `n` cores dominantes de uns píxeis RGBA (k-means determinístico, ordenadas por luminosidade). */
export function extractPalette(data: ArrayLike<number>, n = 5): string[] {
  const pts: number[][] = [];
  const step = Math.max(1, Math.floor(data.length / 4 / 4000)); // ~4000 amostras
  for (let i = 0; i < data.length; i += 4 * step) if (data[i + 3] > 128) pts.push([data[i], data[i + 1], data[i + 2]]);
  if (!pts.length) return ['#111111', '#444444', '#888888', '#cccccc', '#ffffff'].slice(0, n);
  const d2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // k-means++ determinístico: 1.º = ponto mais afastado da média; seguintes = mais afastados dos já escolhidos
  const mean = [0, 1, 2].map((c) => pts.reduce((s, p) => s + p[c], 0) / pts.length);
  const cent: number[][] = [pts.reduce((b, p) => (d2(p, mean) > d2(b, mean) ? p : b))];
  while (cent.length < n) {
    let best = pts[0],
      bd = -1;
    for (const p of pts) {
      const m = Math.min(...cent.map((c) => d2(p, c)));
      if (m > bd) ((bd = m), (best = p));
    }
    cent.push(best);
  }
  for (let it = 0; it < 12; it++) {
    const sum = cent.map(() => [0, 0, 0, 0]);
    for (const p of pts) {
      let bi = 0,
        bd = Infinity;
      for (let i = 0; i < cent.length; i++) {
        const dd = d2(p, cent[i]);
        if (dd < bd) ((bd = dd), (bi = i));
      }
      sum[bi][0] += p[0];
      sum[bi][1] += p[1];
      sum[bi][2] += p[2];
      sum[bi][3]++;
    }
    sum.forEach((s, i) => s[3] && (cent[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]));
  }
  const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return cent
    .sort((a, b) => lum(a) - lum(b))
    .map((c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''));
}
