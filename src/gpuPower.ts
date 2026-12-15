export interface GpuPower {
  tflops: number | null;
  aiTops: number | null;
  npuTops: number | null;
}

const NVIDIA: [string, number, number, number | null][] = [
  ["5090", 21760, 2.41, 3352],
  ["5080", 10752, 2.62, 1801],
  ["5070 ti", 8960, 2.45, 1406],
  ["5070", 6144, 2.51, 988],
  ["5060 ti", 4608, 2.57, 759],
  ["5060", 3840, 2.5, 614],
  ["5050", 2560, 2.57, 421],
  ["4090", 16384, 2.52, 1321],
  ["4080 super", 10240, 2.55, 836],
  ["4080", 9728, 2.51, 780],
  ["4070 ti super", 8448, 2.61, 706],
  ["4070 ti", 7680, 2.61, 641],
  ["4070 super", 7168, 2.48, 568],
  ["4070", 5888, 2.48, 466],
  ["4060 ti", 4352, 2.54, 353],
  ["4060", 3072, 2.46, 242],
  ["3090 ti", 10752, 1.86, null],
  ["3090", 10496, 1.7, null],
  ["3080 ti", 10240, 1.67, null],
  ["3080", 8704, 1.71, null],
  ["3070 ti", 6144, 1.77, null],
  ["3070", 5888, 1.73, null],
  ["3060 ti", 4864, 1.67, null],
  ["3060", 3584, 1.78, null],
  ["3050", 2560, 1.78, null],
];

const APPLE_GPU_GHZ: Record<number, number> = { 1: 1.278, 2: 1.398, 3: 1.38, 4: 1.578 };
const APPLE_NPU_TOPS: Record<number, number> = { 1: 11, 2: 15.8, 3: 18, 4: 38 };

const round = (v: number) => (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10);

export function gpuPower(name: string | null | undefined, cores?: number | null): GpuPower | null {
  if (!name) return null;
  const n = name.toLowerCase().replace(/\s+/g, " ");
  if (/laptop|mobile|max-q/.test(n)) return null;
  const rtx = n.match(/rtx (\d{4}(?: ti)?(?: super)?)\b(?! d\b)/);
  if (rtx) {
    const hit = NVIDIA.find(([model]) => model === rtx[1]);
    if (!hit) return null;
    const [, cuda, ghz, tops] = hit;
    return { tflops: round((cuda * 2 * ghz) / 1000), aiTops: tops, npuTops: null };
  }
  const m = n.match(/apple m(\d+)(?: (pro|max|ultra))?/);
  if (m) {
    const gen = Number(m[1]);
    const ghz = APPLE_GPU_GHZ[gen];
    const npu = APPLE_NPU_TOPS[gen];
    const tflops = ghz && cores ? round((cores * 256 * ghz) / 1000) : null;
    const npuTops = npu ? round(m[2] === "ultra" ? npu * 2 : npu) : null;
    return tflops || npuTops ? { tflops, aiTops: null, npuTops } : null;
  }
  return null;
}
