// Where each tall character's resting hand is in her side typing drawing, measured by eye
// (lowest point the hand reaches in the typing loop). The packed hand data marks the raised hand (or the lap) on several sheets, so
// a shared desk fit left Claude's hands behind the table top and Grok's and Qwen's in mid-air.
//
// [up, fwd] in the sheet's own pixels (standing height 400):
//   up  = bottom of the lower hand, measured up from the feet
//   fwd = its fingertips, measured from the anchor (negative = the way she faces)
export const SIDE_TYPE_HANDS_FULL: Record<string, [number, number]> = {
  claude: [166, -95],
  deepseek: [161, -95],
  doubao: [161, -100],
  gemini: [162, -98],
  glm: [162, -73],
  gpt: [168, -87],
  grok: [145, -69],
  kimi: [163, -77],
  qwen: [158, -89],
  minimax: [150, -67],
  minimax_classic: [150, -88],
};

// The same for the chibi side typing drawings (standing height 300), measured by eye on frame 0.
export const SIDE_TYPE_HANDS_CHIBI: Record<string, [number, number]> = {
  claude: [110, -82],
  deepseek: [111, -84],
  doubao: [113, -77],
  gemini: [98, -80],
  glm: [101, -67],
  gpt: [98, -78],
  grok: [98, -80],
  kimi: [102, -80],
  qwen: [107, -92],
  minimax: [103, -67],
  minimax_classic: [98, -67],
};
