import { capital } from './week';

const month = new Intl.DateTimeFormat('es-ES', { month: 'long', timeZone: 'UTC' });
/** "diciembre". */
export const monthName = (date: string) => month.format(new Date(`${date.slice(0, 10)}T00:00:00Z`));
export { capital };
