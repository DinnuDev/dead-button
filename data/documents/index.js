// Aggregates every chapter's documents and recordings into one lookup.
import ch01 from './ch01.js';
import ch02 from './ch02.js';
import ch03 from './ch03.js';
export const DOCUMENTS = { ...ch01, ...ch02, ...ch03 };
