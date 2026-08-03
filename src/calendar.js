const MS_PER_DAY = 24 * 60 * 60 * 1000;

function atUtcNoon(year, monthIndex, day) {
  return new Date(Date.UTC(year, monthIndex, day, 12, 0, 0));
}

function addDays(date, days) {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

function nthWeekdayOfMonth(year, monthIndex, weekday, nth) {
  let date = atUtcNoon(year, monthIndex, 1);
  while (date.getUTCDay() !== weekday) {
    date = addDays(date, 1);
  }
  return addDays(date, (nth - 1) * 7);
}

function lastWeekdayOfMonth(year, monthIndex, weekday) {
  let date = atUtcNoon(year, monthIndex + 1, 0);
  while (date.getUTCDay() !== weekday) {
    date = addDays(date, -1);
  }
  return date;
}

function observedFixedHoliday(year, monthIndex, day) {
  const date = atUtcNoon(year, monthIndex, day);
  const weekday = date.getUTCDay();
  if (weekday === 0) return addDays(date, 1);
  if (weekday === 6) return addDays(date, -1);
  return date;
}

function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return atUtcNoon(year, month - 1, day);
}

export function marketHolidayKeys(year) {
  const holidays = [
    observedFixedHoliday(year, 0, 1),
    nthWeekdayOfMonth(year, 0, 1, 3),
    nthWeekdayOfMonth(year, 1, 1, 3),
    addDays(easterSunday(year), -2),
    lastWeekdayOfMonth(year, 4, 1),
    observedFixedHoliday(year, 5, 19),
    observedFixedHoliday(year, 6, 4),
    nthWeekdayOfMonth(year, 8, 1, 1),
    nthWeekdayOfMonth(year, 10, 4, 4),
    observedFixedHoliday(year, 11, 25)
  ];
  const nextNewYearObserved = observedFixedHoliday(year + 1, 0, 1);
  if (nextNewYearObserved.getUTCFullYear() === year) holidays.push(nextNewYearObserved);
  return new Set(holidays.map(dateKey));
}

export function isLikelyTradingDay(date = new Date()) {
  const probe = atUtcNoon(date.getFullYear(), date.getMonth(), date.getDate());
  const weekday = probe.getUTCDay();
  if (weekday === 0 || weekday === 6) {
    return { tradingDay: false, reason: "Weekend" };
  }

  const holidayKeys = marketHolidayKeys(probe.getUTCFullYear());
  const key = dateKey(probe);
  if (holidayKeys.has(key)) {
    return { tradingDay: false, reason: "U.S. market holiday" };
  }

  return { tradingDay: true, reason: "Regular trading day" };
}

export function nextLikelyTradingDay(fromDate = new Date()) {
  let probe = addDays(atUtcNoon(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate()), 1);
  for (let i = 0; i < 10; i += 1) {
    const check = isLikelyTradingDay(probe);
    if (check.tradingDay) return probe;
    probe = addDays(probe, 1);
  }
  return probe;
}
