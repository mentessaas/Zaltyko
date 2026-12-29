import { demoAnswer, demoClock } from './sample-club';

/** Nobody: whoever tries the app with the sample club has no account. */
export const SAMPLE = { id: 'sample-club', email: null } as const;

/** Inside the sample club nothing leaves the phone. It is not kept: the app opens again at its door. */
let on = false;
export const inSample = () => on;
export const setSample = (value: boolean) => {
  on = value;
};

/** What time it is: in the sample club it is always twenty past five, with a class on the floor. */
export const appNow = () => (on ? demoClock() : new Date());

export const sampleAnswer = demoAnswer;
