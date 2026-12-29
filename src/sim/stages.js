// Twelve places and the braid of roads between them. Segments: [length in m, curvature in 1/km (+ left, - right), slope at the end in %].
// Every leg but the first starts with the ramp of a fork; every leg but the last ends with a straight for the next one.
export const HALF = 8.2;
export const STAGES = {
  kite: { name: 'KITEHAVEN', sub: 'canvas mills and the harbour wall', col: 0, next: ['thistle', 'lanthorn'], traffic: .8, segs: [[260, 0, 0], [240, 1.6, 0], [200, 0, 2], [260, -2.4, 3], [200, 0, 0], [260, 3, -2], [180, 0, -2], [240, -3.4, 0], [220, 0, 0], [260, 2.2, 3], [180, -1.5, 0], [240, -3.6, -3], [260, 0, 0], [260, 3.8, 0], [180, 0, 2], [220, -2.5, 0], [260, 0, -1]] },
  thistle: { name: 'THISTLEDOWN', sub: 'lavender, straw and balloons', col: 1, next: ['moss', 'glass'], traffic: .9, segs: [[200, 0, 4], [240, -3, 5], [160, 0, -4], [220, 3.4, -6], [180, 0, 4], [260, -4.2, 5], [160, 0, -5], [200, 2.6, -3], [240, 0, 6], [180, 0, -6], [260, 4.6, 0], [160, -2, 4], [240, -4.4, 0], [200, 0, -4], [240, 3.2, 0], [180, 0, 0]] },
  lanthorn: { name: 'LANTHORN GORGE', sub: 'red stone, rope bridges and echoes', col: 1, next: ['glass', 'jade'], traffic: .8, segs: [[180, 0, 0], [200, 4, 2], [140, 0, 3], [240, -5, 0], [160, 0, -3], [200, 5, -4], [160, -2, 0], [240, -5.2, 3], [240, 0, 0], [220, 4.4, 0], [120, 0, -4], [260, -3.6, -4], [180, 3, 0], [220, 5.6, 2], [160, 0, 0], [240, -4.6, 0], [180, 0, 0]] },
  moss: { name: 'MOSSGATE', sub: 'the trees were here first', col: 2, next: ['white', 'vesper'], traffic: .9, segs: [[180, 0, 3], [220, -4.6, 4], [140, 0, 0], [240, 5.2, -4], [140, 0, -3], [220, -5.6, 3], [160, 2, 5], [240, 5.6, 0], [240, 0, -5], [220, -4, -4], [140, 0, 4], [240, 6, 3], [140, -2, 0], [240, -5.8, -3], [200, 0, 0], [220, 4, 0], [160, 0, 0]] },
  glass: { name: 'GLASSWATER', sub: 'a road across the sky', col: 2, next: ['white', 'bone'], traffic: 1.25, segs: [[320, 0, 0], [280, 2.6, 0], [240, 0, 0], [300, -3.2, 0], [300, 0, 1], [260, 3.6, -1], [200, -3.6, 0], [360, 0, 0], [300, -4, 0], [180, 2, 0], [280, 4.4, 0], [240, 0, 0], [260, -2.6, 0]] },
  jade: { name: 'JADE STAIRS', sub: 'rice terraces and paper lanterns', col: 2, next: ['vesper', 'bone'], traffic: .95, segs: [[160, 0, 4], [220, 5, 6], [120, 0, 5], [240, -6, 5], [120, 0, 3], [220, 5.6, 0], [140, 0, -3], [240, -5, -6], [140, 0, -5], [240, 6.2, -3], [160, 0, 0], [240, -5.8, 4], [140, 0, 5], [220, 4.6, 0], [160, 0, -5], [240, -4.4, -4], [180, 0, 0]] },
  white: { name: 'WHITECOMBE PASS', sub: 'snow on the shoulders', col: 3, next: ['observ', 'cloud'], traffic: .95, segs: [[160, 0, 5], [220, -5.4, 7], [120, 0, 7], [240, 6.4, 6], [120, 0, 6], [240, -6.6, 5], [140, 0, 3], [240, 6, 4], [260, 0, 0], [220, -4.6, -5], [140, 0, -6], [260, 6.6, -5], [120, 0, -5], [240, -6.8, -4], [160, 0, -4], [240, 5, 0], [180, 0, 0]] },
  vesper: { name: 'VESPERINE', sub: 'the city that sleeps late', col: 3, next: ['observ', 'coral'], traffic: 1.45, segs: [[260, 0, 0], [220, 4.8, 0], [180, 0, 4], [220, -5.4, 0], [220, 0, -4], [200, 5.6, 0], [160, -2, 0], [220, -5.6, 3], [280, 0, 0], [240, 5, -3], [160, 0, 0], [220, -6, 0], [140, 2, 3], [240, 6, 0], [220, 0, -3], [200, -4, 0]] },
  bone: { name: 'BONEWHITE DUNES', sub: 'something enormous slept here', col: 3, next: ['cloud', 'coral'], traffic: 1.0, segs: [[200, 0, 4], [240, 4.6, 6], [140, 0, -6], [240, -5.4, -4], [180, 0, 6], [200, 3, -6], [240, 6, 0], [160, 0, 5], [180, 0, -5], [260, -6.2, 3], [160, 0, 0], [240, 5.6, -4], [140, -2, 4], [240, -5.8, 0], [180, 0, -4], [240, 4.6, 0], [160, 0, 0]] },
  observ: { name: 'STARWARD HEAD', sub: 'last lamp before the northern lights', col: 4, end: 'observ', traffic: 1.0, segs: [[160, 0, 3], [240, 5.6, 5], [120, 0, 2], [240, -6.4, 0], [120, 0, -4], [240, 6.6, -5], [140, 0, 0], [220, -6.4, 4], [120, 3, 4], [240, 6.8, 2], [220, 0, -3], [240, -6.6, -4], [120, 0, 3], [240, 6.4, 5], [120, 0, 2], [240, -6.8, 0], [160, 0, 3], [220, 4.4, 3], [300, 0, 0]] },
  cloud: { name: 'CLOUDBRIDGE', sub: 'mind the gap, it is all gap', col: 4, end: 'cloud', traffic: 1.1, segs: [[260, 0, 5], [260, -5, 6], [160, 0, 3], [260, 5.8, 0], [200, 0, 4], [240, -6, 5], [140, 2, 0], [260, 6.4, -4], [240, 0, 4], [240, -6.4, 3], [140, 0, 0], [260, 6, 4], [160, -3, 5], [240, -6.6, 0], [260, 0, 3], [240, 5, 4], [320, 0, 0]] },
  coral: { name: 'CORAL CAUSEWAY', sub: 'under the bay in a glass road', col: 4, end: 'coral', traffic: 1.25, segs: [[180, 0, -4], [220, 5.4, -7], [160, 0, -7], [240, -6, -4], [200, 0, 0], [240, 6.4, 0], [120, 0, 2], [240, -6.6, 0], [200, 0, -2], [240, 6, 0], [140, -3, 0], [240, -6.4, 2], [160, 0, 5], [240, 6.6, 7], [160, 0, 6], [240, -5.6, 3], [200, 0, 0], [220, 3, 0], [300, 0, 0]] },
};
export const START = 'kite';
export const LEGS = 5;
for (const k in STAGES) STAGES[k].id = k;
export const ORDER = Object.keys(STAGES);
export const DIFF = {
  easy: { name: 'EASY', time: 1.34, traffic: .62, assist: .62, bump: .6, ship: .80, k: 1 },
  medium: { name: 'MEDIUM', time: 1.15, traffic: 1, assist: .48, bump: 1, ship: .90, k: 1.5 },
  hard: { name: 'HARD', time: 1.02, traffic: 1.4, assist: .34, bump: 1.25, ship: 1.0, k: 2.2 },
};
