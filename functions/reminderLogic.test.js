const test = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULT_SETTINGS, validateSettings, dueDate, hasExercises, hasCompleted } = require("./reminderLogic");
const config = overrides => validateSettings({ ...DEFAULT_SETTINGS, enabled: true, ...overrides });

test("Ecuador local hour and five-minute window", () => {
  const settings = config({ days: [1], time: "08:02" });
  assert.equal(dueDate(settings, new Date("2026-12-28T13:05:00Z")), "2026-12-28");
  assert.equal(dueDate(settings, new Date("2026-12-28T13:10:00Z")), null);
  assert.equal(dueDate(settings, new Date("2026-12-29T13:05:00Z")), null);
});
test("Europe time zone respects winter and summer offsets", () => {
  const settings = config({ days: [1], time: "08:00", timeZone: "Europe/Amsterdam" });
  assert.equal(dueDate(settings, new Date("2026-12-28T07:00:00Z")), "2026-12-28");
  assert.equal(dueDate(settings, new Date("2027-06-28T06:00:00Z")), "2027-06-28");
});
test("no reminders when disabled or invalid", () => {
  assert.equal(dueDate(DEFAULT_SETTINGS, new Date("2026-12-28T13:00:00Z")), null);
  assert.throws(() => config({ days: [] }));
  assert.throws(() => config({ days: [8] }));
  assert.throws(() => config({ time: "24:00" }));
  assert.throws(() => config({ timeZone: "invalid" }));
});
test("the local date is kept at midnight", () => {
  const settings = config({ days: [1], time: "23:59" });
  assert.equal(dueDate(settings, new Date("2026-12-29T05:00:00Z")), "2026-12-28");
});
const week = { days: [{ exercises: [{}, {}] }, { exercises: [{}] }, { exercises: [] }] };
const date = "2026-12-28";
const zone = "America/Guayaquil";
const saved = { savedAt: "2026-12-28T13:00:00Z" };
test("skip only a completed registerable day with a new response on that local date", () => {
  assert.equal(hasCompleted(week, { 0: { 0: saved } }, date, zone), false);
  assert.equal(hasCompleted(week, { 0: { 0: {}, 1: saved } }, date, zone), true);
  assert.equal(hasCompleted(week, { 0: { 0: {}, 1: { savedAt: "2026-12-27T13:00:00Z" } } }, date, zone), false);
});
test("skip finished week even with older responses", () => {
  assert.equal(hasCompleted(week, { 0: { 0: {}, 1: {} }, 1: { 0: {} } }, date, zone), true);
});
test("external exercises are not presumed completed and empty weeks have no exercises", () => {
  const external = { days: [{ exercises: [{ externalOnly: true }] }] };
  const noResponse = { days: [{ exercises: [{ noResponse: true }] }] };
  assert.equal(hasCompleted(external, { 0: { 0: {} } }, date, zone), false);
  assert.equal(hasCompleted(noResponse, { 0: { 0: {} } }, date, zone), false);
  assert.equal(hasExercises(external), true);
  assert.equal(hasExercises({ days: [{ exercises: [] }] }), false);
  assert.equal(hasExercises(undefined), false);
});
