// What Sai says. Add new jokes to these lists; he picks one at random.
export interface TodayCount {
  /** Tasks active today */
  total: number;
  /** Tasks the student still has to submit or correct */
  left: number;
}

const pick = (lines: string[]) => lines[Math.floor(Math.random() * lines.length)];

const HELLO = [
  'I kept your seat warm. Well, it is snowing, so I kept it cold.',
  'I can see you! Wait, no. That is my hat again.',
  'I missed you more than C misses a semicolon.',
  'I was not sleeping. I was debugging with my eyes closed.',
  'I counted every snowflake while you were gone. I started from 0, of course.',
];

const HURRY = [
  'Go, go, go! My hot chocolate is turning into ice cream.',
  'Finish up and I promise to buy a hat that fits.',
  'You type, I cheer. That is teamwork!',
  'If the code breaks, blame my hat. Everyone does.',
  'Bugs look scary, but they are more scared of you.',
];

const DONE = [
  'I would do a cartwheel, but my hat would never survive it.',
  'Even my hat is impressed, and it cannot see anything.',
  'Go and rest. The bugs are all hiding from you.',
];

const FREE = [
  'Your faculty has not given any tasks right now. Snowball fight?',
  'No tasks right now. I will practise standing still.',
  'Nothing to finish right now. Quick, act busy!',
];

const count = (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`;

/** "JILAGAM BHAGYA LAKSHMI" reads better as "Jilagam Bhagya Lakshmi". */
export function friendlyName(fullName?: string | null) {
  const name = (fullName || '').trim().replace(/\s+/g, ' ');
  if (!name) return 'friend';
  return name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s.'-])(\p{L})/gu, (_, gap, letter) => gap + letter.toUpperCase()) : name;
}

export const helloJoke = () => pick(HELLO);

export function taskHeadline({ total, left }: TodayCount) {
  if (total === 0) return 'You are free today!';
  if (left === 0) return `You finished ${total === 1 ? "today's task" : `all ${total} of today's tasks`}!`;
  if (left === total) return `You have ${count(left)} to complete today.`;
  return `${total - left} done, ${count(left)} to go!`;
}

export function taskJoke({ total, left }: TodayCount) {
  return pick(total === 0 ? FREE : left === 0 ? DONE : HURRY);
}
