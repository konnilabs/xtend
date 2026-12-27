// One data-only plan for both hosts. Targets name local property slots, never selectors.
export const plan = {
  chapters: [
    { id: 'intro', range: [0, 0.2] },
    { id: 'product', range: [0.2, 0.6] },
    { id: 'details', range: [0.6, 1] }
  ],
  tracks: [
    { id: 'turn', target: 'angle', range: [0.2, 0.6],
      frames: [{ offset: 0, value: 0 }, { offset: 1, value: 180 }] },
    { id: 'illuminate', target: 'glow', range: [0, 1], easing: 'ease-in-out',
      frames: [{ offset: 0, value: 0.24 }, { offset: 0.6, value: 1 }, { offset: 1, value: 0.42 }] }
  ]
};
