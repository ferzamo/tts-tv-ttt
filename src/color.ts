const aRgb = (hex: string): [number, number, number] => {
  let h = hex.replace("#", "").trim();
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [128, 128, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const aHex = (rgb: number[]) =>
  "#" + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");

/** Mezcla `a` con `b` en proporción `t` (0 = a, 1 = b). */
export const mezclar = (a: string, b: string, t: number) => {
  const x = aRgb(a);
  const y = aRgb(b);
  return aHex(x.map((v, i) => v + (y[i] - v) * t));
};

export const oscurecer = (c: string, t: number) => mezclar(c, "#000000", t);
export const aclarar = (c: string, t: number) => mezclar(c, "#ffffff", t);

/** Luminosidad relativa aproximada (0-1). */
export const luminosidad = (c: string) => {
  const [r, g, b] = aRgb(c);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};
