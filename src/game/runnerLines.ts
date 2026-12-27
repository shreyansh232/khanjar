// The runner's words: his cry from the roof, what passes as he is held, and the letter he carries. The lines are the story's.
import { timed } from './sceneLines';

export const CRY = { who: 'The runner', text: 'Thief! Kesho-ji, he has your bag!' };
export const CATCH_TALK = timed(0.4, [
  { who: 'The runner', text: 'Please! I only carry letters!' },
  { who: 'Arman', text: 'Then give me this one, and live.' },
]);
export const LETTER = 'Jafar’s son is alive, and he is on the rooftops. Do not sit where he will look for you. G.';
