"use strict";

const BPM = 102;
const STEPS_PER_BAR = 16;

// All four melodies share this harmony with the bass and texture tracks.
const HARMONY = [
  { bass: 39, notes: [55, 58, 62, 63, 65] }, // E-flat major ninth
  { bass: 36, notes: [55, 58, 62, 63, 67] }, // C minor ninth
  { bass: 44, notes: [55, 58, 60, 63, 67] }, // A-flat major ninth
  { bass: 46, notes: [53, 55, 60, 63, 65] }, // B-flat suspended sixth
];

// Each event gives the sixteenth-note step, MIDI pitch, length, and accent.
const MELODIES = [
  {
    name: "Отражение", patch: "felt",
    bars: [
      [[0, 67, 3.1, .91], [5, 65, 1.4, .58], [9, 70, 2.4, .77], [13, 74, 1.9, .62]],
      [[0, 72, 4.2, .79], [7, 67, 2.3, .64], [12, 63, 3.1, .70]],
      [[0, 63, 2.7, .77], [4, 67, 1.7, .63], [9, 70, 2.7, .72], [13, 60, 2.4, .57]],
      [[0, 65, 3.8, .83], [7, 63, 2.5, .65], [12, 60, 3.2, .63]],
    ],
  },
  {
    name: "Шаги", patch: "keys",
    bars: [
      [[0, 58, 1.3, .72], [3, 67, 1.2, .85], [6, 65, 1.2, .64], [11, 62, 2.3, .76]],
      [[0, 63, 1.2, .76], [3, 70, 1.7, .81], [8, 67, 1.1, .62], [13, 74, 1.9, .70]],
      [[0, 72, 1.6, .84], [4, 70, 1.1, .61], [7, 67, 1.5, .72], [12, 63, 2.1, .67]],
      [[0, 65, 1.3, .73], [3, 60, 1.5, .66], [9, 67, 1.1, .68], [13, 58, 1.8, .59]],
    ],
  },
  {
    name: "Воздух", patch: "ribbon",
    bars: [
      [[0, 74, 5.2, .72], [6, 70, 1.8, .59], [10, 67, 4.5, .68]],
      [[0, 75, 4.7, .73], [6, 74, 1.8, .57], [11, 70, 3.9, .65]],
      [[0, 72, 5.3, .76], [7, 70, 2.1, .62], [11, 67, 3.5, .62]],
      [[0, 70, 5.0, .73], [6, 67, 2.0, .58], [10, 65, 4.6, .64]],
    ],
  },
  {
    name: "Свет", patch: "pluck",
    bars: [
      [[0, 63, 1.7, .94], [2, 70, 1.5, .70], [6, 74, 2.0, .83], [9, 67, 1.5, .67], [12, 65, 2.7, .74]],
      [[0, 67, 1.7, .89], [2, 72, 1.5, .69], [6, 75, 2.0, .83], [10, 74, 1.7, .66], [13, 70, 1.6, .74]],
      [[0, 60, 1.7, .93], [2, 67, 1.5, .72], [6, 70, 2.0, .82], [9, 72, 1.5, .72], [12, 63, 2.5, .73]],
      [[0, 58, 1.7, .89], [2, 65, 1.5, .71], [6, 72, 2.0, .81], [10, 67, 1.7, .70], [13, 63, 1.6, .66]],
    ],
  },
];

const BASS_PATTERNS = [
  {
    name: "Бас — опорный", patch: "sub",
    notes: [[0, 0, 5.5, .92], [8, 0, 4.0, .80], [13, 7, 1.7, .57]],
  },
  {
    name: "Бас — подвижный", patch: "bass",
    notes: [[0, 0, 2.7, .86], [5, 7, 1.4, .62], [8, 12, 2.2, .72], [11, 0, 2.0, .77], [14, 7, 1.2, .57]],
  },
];

const BEAT_PATTERNS = [
  { name: "Бит — ровный", kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], extra: [3, 15] },
  { name: "Бит — синкопы", kick: [0, 6, 9, 14], snare: [4, 12], hat: [2, 5, 10, 13], extra: [7, 15] },
];

const TEXTURE_PATTERNS = ["Подложка — аккорды", "Подложка — переливы"];
const TEXTURE_COLORS = ["Дымка", "Звон", "Щипок", "Шорох"];

const PATCHES = {
  felt: {
    waves: [["sine", 1, .71, 0], ["sine", 2, .16, 1], ["triangle", 3, .06, -2]],
    attack: .017, decay: .2, sustain: .31, release: .34, cutoff: 2950, fm: [1, .38],
  },
  bass: {
    waves: [["roundBass", 1, .76, 0], ["sine", 1, .18, 0]],
    attack: .022, decay: .16, sustain: .52, release: .13, cutoff: 2800,
  },
  // wave, frequency ratio, relative level, detune in cents
  ribbon: {
    waves: [["triangle", 1, .66, -4], ["sawtooth", 1, .10, 5], ["sine", 2, .085, 2]],
    attack: .045, decay: .27, sustain: .52, release: .32, cutoff: 2550,
  },
  keys: {
    waves: [["sine", 1, .78, 0], ["sine", 2, .13, 2], ["triangle", 3, .048, -1]],
    attack: .013, decay: .21, sustain: .40, release: .25, cutoff: 4300, fm: [2, .79],
  },
  pluck: {
    waves: [["string", 1, .68, 0], ["string", 1, .22, 7], ["sine", 2, .067, -3]],
    attack: .009, decay: .092, sustain: .30, release: .21, cutoff: 5050, bend: 5,
  },
  sub: {
    waves: [["sine", 1, .88, 0], ["triangle", 2, .15, 0]],
    attack: .023, decay: .19, sustain: .57, release: .15, cutoff: 905,
  },
  glass: {
    waves: [["sine", 1, .71, 0], ["sine", 2.763, .081, 2], ["sine", 4.08, .036, -3]],
    attack: .01, decay: .23, sustain: .21, release: .42, cutoff: 4700, fm: [1.507, .67],
  },
  haze: {
    waves: [["triangle", 1, .61, -9], ["sine", 1, .38, 9], ["sine", 2, .08, 0]],
    attack: .34, decay: .51, sustain: .65, release: .86, cutoff: 2440,
  },
};

const WORDS = [
  // text, SVG x, SVG y, color, sound family
  ["manager", 73, 63, "blue", "glass"], ["analyst", 418, 58, "green", "keys"],
  ["developer", 108, 141, "pink", "ribbon"], ["a sad person", 459, 160, "blue", "glass"],
  ["sleepyhead", 207, 212, "purple", "haze"], ["helper", 70, 244, "yellow", "pluck"],
  ["traveler", 343, 260, "yellow", "pluck"], ["artist", 139, 311, "green", "keys"],
  ["technician", 443, 327, "purple", "haze"], ["dreamer", 259, 357, "blue", "glass"],
  ["salesman", 70, 396, "pink", "ribbon"], ["creator", 418, 414, "pink", "ribbon"],
  ["financier", 217, 442, "yellow", "pluck"], ["figure", 74, 531, "yellow", "pluck"],
  ["builder", 199, 523, "purple", "haze"], ["assistant", 468, 523, "blue", "glass"],
  ["architect", 312, 561, "green", "keys"], ["thinker", 130, 577, "pink", "ribbon"],
  ["driver", 209, 637, "purple", "haze"], ["supervisor", 330, 653, "pink", "ribbon"],
  ["teacher", 441, 719, "green", "keys"], ["coder", 94, 759, "yellow", "pluck"],
  ["inventor", 237, 751, "blue", "glass"],
];
