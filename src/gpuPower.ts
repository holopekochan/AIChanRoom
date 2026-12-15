const NVIDIA: [string, number, number][] = [
  ["5090", 21760, 2.41],
  ["5080", 10752, 2.62],
  ["5070 ti", 8960, 2.45],
  ["5070", 6144, 2.51],
  ["5060 ti", 4608, 2.57],
  ["5060", 3840, 2.5],
  ["5050", 2560, 2.57],
  ["4090", 16384, 2.52],
  ["4080 super", 10240, 2.55],
  ["4080", 9728, 2.51],
  ["4070 ti super", 8448, 2.61],
  ["4070 ti", 7680, 2.61],
  ["4070 super", 7168, 2.48],
  ["4070", 5888, 2.48],
  ["4060 ti", 4352, 2.54],
  ["4060", 3072, 2.46],
  ["3090 ti", 10752, 1.86],
  ["3090", 10496, 1.7],
  ["3080 ti", 10240, 1.67],
  ["3080", 8704, 1.71],
  ["3070 ti", 6144, 1.77],
  ["3070", 5888, 1.73],
  ["3060 ti", 4864, 1.67],
  ["3060", 3584, 1.78],
  ["3050", 2560, 1.78],
];

const APPLE_GPU_GHZ: Record<number, number> = { 1: 1.278, 2: 1.398, 3: 1.38, 4: 1.578 };

const round = (v: number) => (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10);

export function gpuTflops(name: string | null | undefined, cores?: number | null): number | null {
  if (!name) return null;
  const n = name.toLowerCase().replace(/\s+/g, " ");
  if (/laptop|mobile|max-q/.test(n)) return null;
  const rtx = n.match(/rtx (\d{4}(?: ti)?(?: super)?)\b(?! d\b)/);
  if (rtx) {
    const hit = NVIDIA.find(([model]) => model === rtx[1]);
    if (!hit) return null;
    const [, cuda, ghz] = hit;
    return round((cuda * 2 * ghz) / 1000);
  }
  const m = n.match(/apple m(\d+)/);
  const ghz = m ? APPLE_GPU_GHZ[Number(m[1])] : null;
  if (ghz && cores) return round((cores * 256 * ghz) / 1000);
  return null;
}
