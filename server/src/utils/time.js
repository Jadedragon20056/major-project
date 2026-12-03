export const TIMEZONE = 'Asia/Kolkata';

/**
 * Returns current Date
 */
export function getNow() {
  return new Date();
}

/**
 * Returns today's date formatted as YYYY-MM-DD in IST
 * E.g. '2026-11-17'
 */
export function getTodayDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

/**
 * Returns current time formatted as 12-hour 'hh:mm A' in IST
 * E.g. '10:04 AM'
 */
export function getCurrentTimeString(date = new Date()) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(date);
}

/**
 * Format any Date into YYYY-MM-DD in IST
 */
export function formatDate(date) {
  if (!date) return null;
  const d = typeof date === 'string' || typeof date === 'number' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
}

/**
 * Return YYYY-MM string in IST (for monthly reports)
 * E.g. '2026-11'
 */
export function getCurrentMonthString(date = new Date()) {
  const str = getTodayDateString(date);
  return str.slice(0, 7);
}

/**
 * Returns broken-down date/time parts in IST
 */
export function getISTParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long'
  }).formatToParts(date);

  const map = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  return {
    year: parseInt(map.year, 10),
    month: parseInt(map.month, 10),
    day: parseInt(map.day, 10),
    hours: parseInt(map.hour === '24' ? '0' : map.hour, 10),
    minutes: parseInt(map.minute, 10),
    seconds: parseInt(map.second, 10),
    weekday: map.weekday.toLowerCase()
  };
}

/**
 * Normalizes shift time strings into 24-hour "HH:mm"
 * E.g. '04:30' with isEnd=true -> '16:30' (4:30 PM)
 * '04:30 PM' -> '16:30', '18:30' -> '18:30'
 */
export function normalizeShiftTime(timeStr, isEnd = false) {
  if (!timeStr || typeof timeStr !== 'string') return isEnd ? '18:30' : '09:30';
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!match) return timeStr.trim();
  let hours = parseInt(match[1], 10);
  const minutes = match[2];
  const meridiem = match[3] ? match[3].toUpperCase() : null;

  if (meridiem === 'PM' && hours < 12) hours += 12;
  else if (meridiem === 'AM' && hours === 12) hours = 0;
  else if (!meridiem && isEnd && hours >= 1 && hours <= 7) {
    // Normal daytime shifts ending in 1:00-7:59 PM entered without AM/PM or in 12hr format
    hours += 12;
  }

  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

/**
 * Parses time string like '10:04 AM' or '09:45' into minutes from midnight.
 * If isShiftEnd=true and hours are 1..7 without meridiem, it treats as PM (+12 hrs).
 */
export function parseTimeToMinutes(timeStr, isShiftEnd = false) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3] ? match[3].toUpperCase() : null;

  if (meridiem === 'PM' && hours < 12) hours += 12;
  else if (meridiem === 'AM' && hours === 12) hours = 0;
  else if (!meridiem && isShiftEnd && hours >= 1 && hours <= 7) {
    hours += 12;
  }

  return hours * 60 + minutes;
}

/**
 * Difference in minutes between two time strings
 */
export function getMinutesDifference(timeStr1, timeStr2) {
  const m1 = parseTimeToMinutes(timeStr1);
  const m2 = parseTimeToMinutes(timeStr2);
  if (m1 === null || m2 === null) return 999;
  let diff = m2 - m1;
  if (diff < 0) diff += 24 * 60;
  return diff;
}

/**
 * Determines whether the given time in IST exceeds the late threshold time (e.g. '09:45')
 */
export function isLate(currentTimeStr, lateThreshold) {
  if (!lateThreshold) return false;
  const currentMinutes = currentTimeStr ? parseTimeToMinutes(currentTimeStr) : null;
  const actualMinutes = currentMinutes !== null
    ? currentMinutes
    : (() => {
        const p = getISTParts(new Date());
        return p.hours * 60 + p.minutes;
      })();

  const [threshH, threshM] = lateThreshold.split(':').map(Number);
  const thresholdMinutes = threshH * 60 + threshM;
  return actualMinutes > thresholdMinutes;
}

/**
 * Returns date string for N days ago in IST
 */
export function getDaysAgoDateString(daysAgo = 6, fromDate = new Date()) {
  const todayStr = getTodayDateString(fromDate);
  const [y, m, d] = todayStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - daysAgo, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

/**
 * Calculates overtime minutes given check-out time and scheduled shift end time.
 * Takes into account check-in time and record status to prevent false overtime:
 * - Records marked 'Absent' cannot have overtime.
 * - Minimum working duration must be at least 30 minutes (eliminates accidental double-scans).
 * - Overtime can never exceed total duration worked on that day.
 * - If employee checked in after shift end, they must have worked at least 2 hours to qualify for evening OT.
 * - Ignore trivial checkout delays under 5 minutes.
 */
export function calculateOvertimeMinutes(checkOutTimeStr, shiftEndTimeStr = '18:30', checkInTimeStr = null, status = null) {
  if (!checkOutTimeStr || !shiftEndTimeStr) return 0;
  
  if (status && String(status).trim().toLowerCase() === 'absent') {
    return 0;
  }

  const checkOutMins = parseTimeToMinutes(checkOutTimeStr);
  const shiftEndMins = parseTimeToMinutes(shiftEndTimeStr, true);
  if (checkOutMins === null || shiftEndMins === null) return 0;

  let rawOt = checkOutMins - shiftEndMins;
  if (rawOt < -720) rawOt += 1440; // Past midnight checkout (e.g. shiftEnd 18:30, checkout 01:15 AM)
  if (rawOt <= 0) return 0;

  if (checkInTimeStr) {
    const checkInMins = parseTimeToMinutes(checkInTimeStr);
    if (checkInMins !== null) {
      let duration = checkOutMins - checkInMins;
      if (duration < 0) duration += 1440;

      // Discard brief test scans / accidental double punches
      if (duration < 30) return 0;

      // If check-in happened after shift had already ended, require at least 2 hours of actual work
      if (checkInMins >= shiftEndMins && duration < 120) return 0;

      // Overtime can never exceed total duration worked
      const validOt = Math.min(rawOt, duration);
      return validOt >= 5 ? validOt : 0;
    }
  }

  return rawOt >= 5 ? rawOt : 0;
}

/**
 * Format minutes into "Xh Ym" or "Ym"
 */
export function formatMinutesDuration(mins) {
  if (!mins || mins <= 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

/**
 * Builds the 7 days of the week (Monday to Sunday) anchored in IST
 */
export function getWeekDaysIST(referenceDate = new Date()) {
  const todayStr = getTodayDateString(referenceDate);
  const [y, m, d] = todayStr.split('-').map(Number);
  const anchor = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dayOfWeek = anchor.getUTCDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(anchor);
  monday.setUTCDate(anchor.getUTCDate() + mondayOffset);

  const days = [];
  for (let i = 0; i < 7; i++) {
    const day = new Date(monday);
    day.setUTCDate(monday.getUTCDate() + i);
    const key = day.toISOString().slice(0, 10);
    const label = day.toLocaleDateString('en-US', {
      timeZone: 'UTC',
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });
    days.push({ key, label, isToday: key === todayStr, dayOfWeekIndex: day.getUTCDay() });
  }
  return { todayStr, days };
}
