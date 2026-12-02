// Parses the free-text deadline typed on the Create Group Order screen.
//
// Accepted formats (case-insensitive):
//   Today at 2:00 PM        Tomorrow 9:30 am        2:00 PM (means today)
//   2026-12-05 18:30        2026-12-05T18:30
//   05/12/2026 6:30 PM      (day/month/year)
//
// parseDeadline never throws. It returns { date } on success or { error } with a
// user-facing message.

export const DEADLINE_FORMAT_HINT =
  'Enter a valid date and time, e.g. "Today at 2:00 PM" or "2026-12-05 18:30".';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseTime(text) {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/.exec(text);
  if (!match) return null;

  const [, hourText, minuteText, meridiem] = match;
  // A bare number like "5" is ambiguous, so require a colon or am/pm.
  if (minuteText === undefined && !meridiem) return null;

  let hour = Number(hourText);
  const minute = minuteText === undefined ? 0 : Number(minuteText);
  if (minute > 59) return null;

  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (meridiem === 'pm' ? 12 : 0);
  } else if (hour > 23) {
    return null;
  }

  return { hour, minute };
}

// Builds a Date and rejects values the Date constructor would silently roll over
// (for example 31 February).
function buildDate(year, month, day, time) {
  if (!time) return null;
  const date = new Date(year, month - 1, day, time.hour, time.minute, 0, 0);
  const isSame =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day &&
    date.getHours() === time.hour &&
    date.getMinutes() === time.minute;
  return isSame ? date : null;
}

export function parseDeadline(input, now = new Date()) {
  const text = String(input ?? '')
    .trim()
    .toLowerCase()
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ');

  if (!text) {
    return { error: 'Please enter an order deadline.' };
  }

  let date = null;
  let match;

  if ((match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:t|\s)(.+)$/.exec(text))) {
    date = buildDate(Number(match[1]), Number(match[2]), Number(match[3]), parseTime(match[4]));
  } else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s(.+)$/.exec(text))) {
    date = buildDate(Number(match[3]), Number(match[2]), Number(match[1]), parseTime(match[4]));
  } else if ((match = /^(today|tomorrow)(?:\sat)?\s(.+)$/.exec(text))) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (match[1] === 'tomorrow') day.setDate(day.getDate() + 1);
    date = buildDate(day.getFullYear(), day.getMonth() + 1, day.getDate(), parseTime(match[2]));
  } else if ((match = /^(?:at\s)?(.+)$/.exec(text))) {
    date = buildDate(now.getFullYear(), now.getMonth() + 1, now.getDate(), parseTime(match[1]));
  }

  if (!date) {
    return { error: DEADLINE_FORMAT_HINT };
  }
  return { date };
}

export function formatDeadline(date) {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}, ${displayHour}:${minutes} ${suffix}`;
}
