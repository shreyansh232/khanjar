// The second half of the report: the book, read or left, and what Jafar Beg asked in his last week.
import type { Shot } from '../types';
import type { Deeds } from './deeds';
import { alone, arman, elder, LEAD, TAIL, together } from './roof';
import { SPEAKER } from './shared';
import { spoken } from './spoken';

/** A page is turned this long before he reads from it, s: the air of a cut. */
const TURNED = LEAD + TAIL;

/** Three months of the book. The seal is on two of them. */
function pages(): Shot {
  const { lines, end } = spoken(LEAD, [
    [SPEAKER.arman, 'Shawwal. Gunpowder, and his seal.'],
    [SPEAKER.arman, 'The next month. His seal again.', TURNED],
    [SPEAKER.arman, 'Then two men, a hundred rupees.', TURNED],
    [SPEAKER.arman, 'And no seal. That was the night he died.'],
  ]);
  const second = lines[1].at - TURNED;
  const third = lines[2].at - TURNED;
  return {
    duration: end + TAIL,
    lines,
    camera: [{ t: 0, pos: [20.4, 8.6, 29.8], look: [20.8, 8.3, 34], fov: 48 }],
    sheets: [{ at: 0, name: 'shawwal', sealed: -1 }, { at: second, name: 'zulqada', sealed: -1 }, { at: third, name: 'zulhijja' }],
    sounds: [{ t: 0, sound: 'page' }, { t: second, sound: 'page' }, { t: third, sound: 'page' }, { t: lines[3].at, sound: 'music:seal' }],
  };
}

const withBook = (): Shot[] => [
  { ...elder('You have the book.'), cast: alone },
  arman('I read it on the road.'),
  elder('I would have spared you that.'),
  arman('I thought they had stolen his seal. That they were using a dead man’s name.'),
  pages(),
  arman('He was one of them, Dayaram. He sealed it all himself.'),
];

const aPageOfIt = (): Shot[] => [
  arman('I left it. But his clerk wrote me one page.'),
  elder('Read it to me.'),
  { ...arman('Two men, a hundred rupees. Ghazanfar, two hundred, for a lie.'), sounds: [{ t: 0.1, sound: 'page' }] },
  elder('That is what they did. The book says what your father did.'),
];

const leftIt = (): Shot[] => [
  arman('They were too close. I left it.'),
  elder('Then Ghazanfar has it by now, and you must hear it from me.'),
];

const withoutBook = (page: boolean): Shot[] => [
  { ...elder('And the book?'), cast: alone },
  ...(page ? aPageOfIt() : leftIt()),
  { ...elder('Your father’s seal is in that book. On every page, until the week he died.'), sounds: [{ t: LEAD, sound: 'music:seal' }] },
  arman('They took it from his body.'),
  elder('No, Arman. He pressed it there himself.'),
];

/** The breath before Dayaram's last question, and the silence after the answer, s. */
const BREATH = 0.8;
const SILENCE = 1.2;

/** What his father asked, and the last thing they said to each other. The silence after it is the point. */
const heAsked = (): Shot[] => [
  elder('He came to me, that last week. He wanted to get out. He asked me how a man takes back his name.'),
  arman('What did you tell him?'),
  elder('To wait one more week.'),
  arman('He asked me too. On the road, that night.', 'I told him he should never have sealed it.'),
  together(BREATH, [['elder', 'Was that the last thing you said to him?'], ['arman', 'Yes. And he said he was right behind me.']], SILENCE),
];

export const theBook = ({ book, page }: Deeds): Shot[] => [...(book ? withBook() : withoutBook(page)), ...heAsked()];
