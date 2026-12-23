const DEFAULT_SETTINGS = Object.freeze({
  enabled: false, days: [1, 3, 5], time: "08:00",
  timeZone: "America/Guayaquil", skipCompleted: true
});
const DAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function localParts(date, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(date).filter(p => p.type !== "literal").map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`,
    day: DAY_INDEX[parts.weekday], time: `${parts.hour}:${parts.minute}` };
}

function validateSettings(raw) {
  if (!raw || typeof raw.enabled !== "boolean" || typeof raw.skipCompleted !== "boolean" ||
      !Array.isArray(raw.days) || raw.days.some(d => !Number.isInteger(d) || d < 0 || d > 6) ||
      (raw.enabled && raw.days.length === 0) ||
      typeof raw.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(raw.time) ||
      typeof raw.timeZone !== "string" || raw.timeZone.length > 80) {
    throw new Error("Configuración no válida.");
  }
  // Intl validates IANA time zone names (including UTC).
  localParts(new Date(), raw.timeZone);
  return { enabled: raw.enabled, days: [...new Set(raw.days)].sort((a,b)=>a-b),
    time: raw.time, timeZone: raw.timeZone, skipCompleted: raw.skipCompleted };
}

// Runs every five minutes. A reminder may arrive up to four minutes after its selected time.
function dueDate(settings, scheduledAt) {
  if (!settings.enabled) return null;
  for (let minute = 0; minute < 5; minute++) {
    const local = localParts(new Date(scheduledAt.getTime() - minute * 60000), settings.timeZone);
    if (settings.days.includes(local.day) && local.time === settings.time) return local.date;
  }
  return null;
}

function hasExercises(week) {
  return Array.isArray(week?.days) && week.days.some(d => Array.isArray(d.exercises) && d.exercises.length > 0);
}

function hasCompleted(week, responses, date, zone) {
  // External/no-response exercises cannot be verified. Do not suppress a reminder based on them.
  const assigned = (week?.days || []).map((day, di) => ({ di, exercises: day.exercises || [] })).filter(d => d.exercises.length > 0);
  if (!assigned.length) return false;
  const complete = day => day.exercises.every((exercise, ei) =>
    !exercise.externalOnly && !exercise.noResponse && Boolean(responses?.[day.di]?.[ei]));
  if (assigned.every(complete)) return true;
  return assigned.some(day => complete(day) && day.exercises.some((_, ei) => {
    const stamp = responses?.[day.di]?.[ei]?.savedAt;
    if (typeof stamp !== "string") return false;
    const saved = new Date(stamp);
    return !Number.isNaN(saved.getTime()) && localParts(saved, zone).date === date;
  }));
}

module.exports = { DEFAULT_SETTINGS, validateSettings, dueDate, hasExercises, hasCompleted, localParts };
