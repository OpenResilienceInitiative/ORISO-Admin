/**
 * A plain day (`YYYY-MM-DD`) as instants in Europe/Berlin, for endpoints that take ISO instants instead of
 * days (the configuration log, ORISO-UserService#1941). The other log endpoints read plain days themselves;
 * this keeps the same meaning: Von is the start of that Berlin day, Bis includes the whole day.
 */
const BERLIN = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
});

/** Minutes Berlin is ahead of UTC at `time`. */
const berlinOffset = (time: number) => {
    const part = Object.fromEntries(BERLIN.formatToParts(new Date(time)).map(({ type, value }) => [type, value]));
    const wall = Date.UTC(+part.year, +part.month - 1, +part.day, +part.hour, +part.minute, +part.second);
    return (wall - time) / 60000;
};

/** Midnight at the start of year-month-day in Berlin; midnight never falls into a switch gap. */
const berlinMidnight = (year: number, month: number, day: number) => {
    const wall = Date.UTC(year, month - 1, day);
    const guess = wall - berlinOffset(wall) * 60000;
    return new Date(wall - berlinOffset(guess) * 60000).toISOString();
};

export const berlinDayStart = (day: string) => {
    const [year, month, date] = day.split('-').map(Number);
    return berlinMidnight(year, month, date);
};

/** Exclusive end: the start of the next Berlin day. */
export const berlinDayEnd = (day: string) => {
    const [year, month, date] = day.split('-').map(Number);
    return berlinMidnight(year, month, date + 1);
};
