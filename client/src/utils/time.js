export const TIMEZONE = 'Asia/Kolkata';

/**
 * Returns today's date string formatted as YYYY-MM-DD in IST
 */
export function getTodayDateStringIST(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(date);
  } catch (e) {
    const d = new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}

/**
 * Returns current month string formatted as YYYY-MM in IST
 */
export function getCurrentMonthStringIST(date = new Date()) {
  return getTodayDateStringIST(date).slice(0, 7);
}

/**
 * Formats any date string or Date object into human-readable IST date
 */
export function formatReadableDateIST(date) {
  if (!date) return '—';
  const d = typeof date === 'string' || typeof date === 'number' ? new Date(date) : date;
  return d.toLocaleDateString('en-US', {
    timeZone: TIMEZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

/**
 * Normalizes shift time strings into 24-hour "HH:mm"
 * E.g. '04:30' with isEnd=true -> '16:30' (4:30 PM)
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
    hours += 12;
  }

  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

/**
 * Converts 24-hour time "09:30" or "18:30" to 12-hour "09:30 AM" or "06:30 PM"
 */
export function to12Hour(time24) {
  if (!time24) return '';
  const match = String(time24).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return time24;
  let h = parseInt(match[1], 10);
  const m = match[2];
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
}

/**
 * Converts 12-hour time "09:30 AM" or "06:30 PM" to 24-hour "09:30" or "18:30" (for <input type="time">)
 */
export function to24Hour(time12, isEnd = false) {
  if (!time12) return '';
  const match = String(time12).trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!match) return time12;
  let h = parseInt(match[1], 10);
  const m = match[2];
  const ampm = match[3] ? match[3].toUpperCase() : null;
  if (ampm === 'PM' && h < 12) h += 12;
  else if (ampm === 'AM' && h === 12) h = 0;
  else if (!ampm && isEnd && h >= 1 && h <= 7) h += 12;
  return `${String(h).padStart(2, '0')}:${m}`;
}

/**
 * Format minutes into "Xh Ym" or "Ym"
 */
export function formatMinutesDuration(mins) {
  if (!mins || mins <= 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

/**
 * Parse time string to minutes
 */
export function parseTimeToMinutes(timeStr, isShiftEnd = false) {
  if (!timeStr) return null;
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!match) return null;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const ampm = match[3] ? match[3].toUpperCase() : null;
  if (ampm === 'PM' && h < 12) h += 12;
  else if (ampm === 'AM' && h === 12) h = 0;
  else if (!ampm && isShiftEnd && h >= 1 && h <= 7) h += 12;
  return h * 60 + m;
}

/**
 * Calculate overtime in minutes with validations against check_in, minimum duration, and status
 */
export function calculateOvertimeMinutes(checkOutTimeStr, shiftEndTimeStr = '18:30', checkInTimeStr = null, status = null) {
  if (!checkOutTimeStr || !shiftEndTimeStr) return 0;
  
  if (status && String(status).trim().toLowerCase() === 'absent') {
    return 0;
  }

  const co = parseTimeToMinutes(checkOutTimeStr);
  const se = parseTimeToMinutes(shiftEndTimeStr, true);
  if (co === null || se === null) return 0;

  let rawOt = co - se;
  if (rawOt < -720) rawOt += 1440;
  if (rawOt <= 0) return 0;

  if (checkInTimeStr) {
    const ci = parseTimeToMinutes(checkInTimeStr);
    if (ci !== null) {
      let duration = co - ci;
      if (duration < 0) duration += 1440;
      if (duration < 30) return 0;
      if (ci >= se && duration < 120) return 0;
      const validOt = Math.min(rawOt, duration);
      return validOt >= 5 ? validOt : 0;
    }
  }

  return rawOt >= 5 ? rawOt : 0;
}


