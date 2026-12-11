// Chapter registry. `playable` is honest: only chapters with complete content are true.
export const CHAPTERS = [
  { id: 'ch01', num: 1, title: 'The Button', location: 'Assent Suite · L1', playable: true },
  { id: 'ch02', num: 2, title: 'The Observation Wing', location: 'Observation Wing · L1', playable: true },
  { id: 'ch03', num: 3, title: 'Subject 07', location: 'Residence Ring · L2', playable: true },
  { id: 'ch04', num: 4, title: 'The Silent Floor', location: 'Cold Floor · L3', playable: false },
  { id: 'ch05', num: 5, title: 'The Other Voice', location: 'Switch Room · L3', playable: false },
  { id: 'ch06', num: 6, title: 'Memory Leak', location: 'Reconstruction Hall · L4', playable: false },
  { id: 'ch07', num: 7, title: 'The Human Archive', location: 'The Archive · L4', playable: false },
  { id: 'ch08', num: 8, title: 'The Control Experiment', location: 'Operator Gallery · L5', playable: false },
  { id: 'ch09', num: 9, title: 'The Last Operator', location: "Director's Suite · L5", playable: false },
  { id: 'ch10', num: 10, title: 'Dead Button', location: 'The Lantern Room · L6', playable: false },
];

// Lazy-load chapter scripts (and their data) only when needed.
const loaders = {
  ch01: () => import('./ch01.js'),
  ch02: () => import('./ch02.js'),
  ch03: () => import('./ch03.js'),
};
export async function loadChapter(id) {
  const l = loaders[id];
  if (!l) throw new Error(`Chapter ${id} is not available`);
  return (await l()).default;
}
