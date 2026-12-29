/**
 * Days a site closes (docs/producto/cerrar-unos-dias.md). There is no table: the
 * days are written in the reason of each class they cancel. Such a class is off,
 * not gone: whatever changes the classes to come (hour, coaches, the end of the
 * class) changes it too, so that opening again finds it as it would have been.
 */
export interface DaysOff {
  from: string;
  to: string;
  name: string;
}

export const daysOffReason = ({ from, to, name }: DaysOff) => `Días sin clase ${from} a ${to}: ${name}`;
export const DAYS_OFF_LIKE = "Días sin clase ____-__-__ a ____-__-__: %";

export function readDaysOffReason(reason: string): DaysOff | null {
  const found = /^Días sin clase (\d{4}-\d{2}-\d{2}) a (\d{4}-\d{2}-\d{2}): (.*)$/u.exec(reason);
  return found ? { from: found[1]!, to: found[2]!, name: found[3]! } : null;
}
