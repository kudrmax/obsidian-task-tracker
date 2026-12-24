#!/usr/bin/env node
// obsidian-task-calendar: built from agent/ by `node agent/build.mjs`. Do not edit.

// agent/compose.ts
import { existsSync, realpathSync } from "node:fs";
import { readdir as readdir2, readFile as readFile2 } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname as dirname2, join as join2, resolve } from "node:path";

// core/application/agent/agentWire.ts
var AgentError = class extends Error {
  constructor(code, message, candidates, place, detail) {
    super(message);
    this.code = code;
    this.candidates = candidates;
    this.place = place;
    this.detail = detail;
    this.name = "AgentError";
  }
};
var HOUR = 60;
var DAY_HOURS = 24;
var pad2 = (n) => String(n).padStart(2, "0");
function clockTime(minutes) {
  return `${pad2(Math.floor(minutes / HOUR) % DAY_HOURS)}:${pad2(minutes % HOUR)}`;
}
function localMoment(at) {
  return `${at.getFullYear()}-${pad2(at.getMonth() + 1)}-${pad2(at.getDate())}T${pad2(at.getHours())}:${pad2(at.getMinutes())}`;
}
function mapNull(value, map) {
  return value === null || value === void 0 ? void 0 : map(value);
}
function defined(value) {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== void 0 && v !== null));
}
function present(value) {
  const empty = (v) => v === void 0 || v === null || v === false || v === "" || Array.isArray(v) && v.length === 0;
  return Object.fromEntries(Object.entries(value).filter(([, v]) => !empty(v)));
}
var REF_RE = /^t(?:[0-9a-f]{8}|[0-9a-f]{16})$/;
function keyText(key, parents) {
  return JSON.stringify([key.section, parents, key.raw]);
}
function wholeText(key) {
  return JSON.stringify([key.section, key.index, key.path, key.raw]);
}
function fnv1a(text, basis) {
  let hash = basis >>> 0;
  for (const byte of utf8(text)) hash = Math.imul(hash ^ byte, 16777619) >>> 0;
  return hash.toString(16).padStart(8, "0");
}
var BASIS = 2166136261;
var SECOND_BASIS = 84696351;
function shortRef(key, parents = []) {
  return `t${fnv1a(keyText(key, parents), BASIS)}`;
}
function longRef(key) {
  return `t${fnv1a(wholeText(key), BASIS)}${fnv1a(wholeText(key), SECOND_BASIS)}`;
}
function isRef(text) {
  return REF_RE.test(text);
}
function textHash(text) {
  return fnv1a(text, BASIS);
}
function descHash(description) {
  return textHash(description ?? "");
}
var RefBook = class {
  constructor(tasks) {
    this.byKey = /* @__PURE__ */ new Map();
    this.byRef = /* @__PURE__ */ new Map();
    const shorts = tasks.map(({ key, parents }) => shortRef(key, parents));
    const counts2 = /* @__PURE__ */ new Map();
    for (const ref of shorts) counts2.set(ref, (counts2.get(ref) ?? 0) + 1);
    tasks.forEach(({ key }, i) => {
      const ref = counts2.get(shorts[i]) > 1 ? longRef(key) : shorts[i];
      this.byKey.set(wholeText(key), ref);
      this.byRef.set(ref, key);
    });
  }
  /** The task's ref; a key the read did not find gets the short ref of its own line. */
  refOf(key) {
    return this.byKey.get(wholeText(key)) ?? shortRef(key);
  }
  /** The key a ref names in this file; null for none. */
  keyOf(ref) {
    return this.byRef.get(ref) ?? null;
  }
};
function utf8(text) {
  return [...unescape(encodeURIComponent(text))].map((ch) => ch.charCodeAt(0));
}

// core/domain/Task.ts
function isSoon(section) {
  return section === "soon" || section === "soonFar" || section === "soonNear";
}
function isOpen(status) {
  return status === "todo" || status === "inProgress";
}
function nextProgress(statuses) {
  return statuses.every((status) => status === "inProgress") ? "todo" : "inProgress";
}
function sameSlot(a, b) {
  return a !== null && b !== null && a.date === b.date && a.start === b.start && a.end === b.end;
}
var REMINDER_KINDS = ["live", "notification", "alarm", "none"];
var DEFAULT_REMINDER = "live";
function canRemind(slot) {
  return slot !== null;
}
function closedOnFor(task, status, today) {
  if (isOpen(status)) return null;
  return isOpen(task.status) || task.closedOn === null ? today : task.closedOn;
}
var STATUS_CHARS = {
  todo: " ",
  inProgress: "/",
  done: "x",
  cancelled: "-"
};

// core/domain/LocalDate.ts
var DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
var TIME_RE = /^(\d{2}):(\d{2})$/;
var DAY_MS = 864e5;
var HOUR_MINUTES = 60;
var MINUTES_PER_DAY = 1440;
function pad22(n) {
  return n < 10 ? `0${n}` : String(n);
}
function formatUtc(d) {
  return `${d.getUTCFullYear()}-${pad22(d.getUTCMonth() + 1)}-${pad22(d.getUTCDate())}`;
}
function localDateOf(d) {
  return `${d.getFullYear()}-${pad22(d.getMonth() + 1)}-${pad22(d.getDate())}`;
}
function isValidLocalDate(s) {
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  return year >= 1e3 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}
function addDays(date, n) {
  return formatUtc(new Date(utcMs(date) + n * DAY_MS));
}
function addMonths(date, n) {
  const { year, month, day } = partsOf(date);
  const index = year * 12 + (month - 1) + n;
  const y = Math.floor(index / 12);
  const m = index - y * 12 + 1;
  return `${String(y).padStart(4, "0")}-${pad22(m)}-${pad22(Math.min(day, daysInMonth(y, m)))}`;
}
var MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function isLeapYear(year) {
  return year % 4 === 0 && year % 100 !== 0 || year % 400 === 0;
}
function daysInMonth(year, month) {
  const index = year * 12 + month - 1;
  const y = Math.floor(index / 12);
  const m = index - y * 12;
  return m === 1 && isLeapYear(y) ? 29 : MONTH_DAYS[m];
}
function weekdayOf(date) {
  return (new Date(utcMs(date)).getUTCDay() + 6) % 7;
}
function partsOf(date) {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Not a date: ${date}`);
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}
function daysBetween(from, to) {
  return Math.round((utcMs(to) - utcMs(from)) / DAY_MS);
}
function utcMs(date) {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Not a date: ${date}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
function minutesToHHMM(minutes) {
  return `${pad22(Math.floor(minutes / 60))}:${pad22(minutes % 60)}`;
}
function parseHHMM(s) {
  const m = TIME_RE.exec(s);
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (hours > 24 || minutes > 59) return null;
  const total = hours * HOUR_MINUTES + minutes;
  return total > MINUTES_PER_DAY ? null : total;
}

// core/domain/Repeat.ts
function sameRule(a, b) {
  if (a === null || b === null) return a === b;
  const days = (rule) => [...rule.days].sort((x, y) => x - y).join();
  return a.kind === b.kind && a.every === b.every && a.unit === b.unit && a.dayOfMonth === b.dayOfMonth && days(a) === days(b);
}
var WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
var RULE_RE = /^every(?: (\d+))? (day|week|month)(s)?(?: (when done)| on (.+?))?(?: from (\d{4}-\d{2}-\d{2}))?$/;
var ORDINAL_RE = /^the (\d{1,2})(?:st|nd|rd|th)$/;
function ordinal(n) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th";
  return `${n}${suffix}`;
}
function repeatParts({ kind, every, unit, days, dayOfMonth }) {
  const head = every === 1 ? `every ${unit}` : `every ${every} ${unit}s`;
  const schedule = kind === "schedule";
  const weekly = schedule && unit === "week";
  const on = weekly ? `on ${days.map((d) => WEEKDAY_NAMES[d]).join(", ")}` : schedule && unit === "month" ? `on the ${ordinal(dayOfMonth ?? 1)}` : null;
  return { every: head, on, days: weekly ? days : null, afterDone: kind === "afterDone" };
}
function monthIndexOf(date) {
  const { year, month } = partsOf(date);
  return year * 12 + month - 1;
}
function mondayOf(date) {
  return addDays(date, -weekdayOf(date));
}
var Repeat = class _Repeat {
  constructor(rule) {
    this.rule = rule;
  }
  /** Throws for a rule the grammar cannot write: it would loop in `next` or not read back. */
  static of(rule) {
    const problem = _Repeat.problemWith(rule);
    if (problem) throw new Error(`Invalid repeat rule: ${problem}`);
    return new _Repeat(rule);
  }
  /** A schedule of every few units counts from `date`; any other rule as it is. */
  static anchored(rule, date) {
    return rule.kind === "schedule" && rule.every > 1 ? { ...rule, from: date } : rule;
  }
  /** What keeps the rule from being written, or null: every from 1, weekdays for a weekly schedule only and at least one, a month's day for a monthly one only, `from` for a schedule of every few units only. */
  static problemWith({ kind, every, unit, days, dayOfMonth, from }) {
    if (!Number.isInteger(every) || every < 1) return "every must be a whole number from 1";
    const wantsDays = kind === "schedule" && unit === "week";
    const wantsDayOfMonth = kind === "schedule" && unit === "month";
    if (wantsDays && (days.length === 0 || !days.every((d, i) => Number.isInteger(d) && d >= 0 && d <= 6 && (i === 0 || d > days[i - 1])))) {
      return "days must be Monday to Sunday, in week order, without repeats";
    }
    if (!wantsDays && days.length > 0) return "days belong to a weekly schedule only";
    if (wantsDayOfMonth && !(dayOfMonth !== null && Number.isInteger(dayOfMonth) && dayOfMonth >= 1 && dayOfMonth <= 31)) {
      return "the day of the month must be from 1 to 31";
    }
    if (!wantsDayOfMonth && dayOfMonth !== null) return "a day of the month belongs to a monthly schedule only";
    const wantsFrom = kind === "schedule" && every > 1;
    if (wantsFrom && (from === null || !isValidLocalDate(from))) return "a schedule with every above 1 needs a valid from date";
    if (!wantsFrom && from !== null) return "from belongs to a schedule with every above 1 only";
    return null;
  }
  /**
   * The rule a line's field writes. A schedule of every few units written without `from` (by hand: `every 2 months on
   * the 5th`) counts from `anchor`, the task's own day, as though written with it; without an anchor it is no rule.
   */
  static parse(text, anchor = null) {
    const m = RULE_RE.exec(text.trim());
    if (!m) return null;
    const [, count, unit, plural, whenDone, on, written] = m;
    const every = count === void 0 ? 1 : Number(count);
    if (every < 1 || count !== void 0 && every === 1) return null;
    if (written !== void 0 && (every === 1 || !isValidLocalDate(written))) return null;
    if (plural !== void 0 !== every > 1) return null;
    if (whenDone !== void 0) {
      const rule2 = { every, unit, days: [], dayOfMonth: null, from: null };
      return written === void 0 ? new _Repeat({ ...rule2, kind: "afterDone" }) : null;
    }
    const from = written ?? (every > 1 ? anchor : null);
    if (every > 1 && from === null) return null;
    const rule = { every, unit, days: [], dayOfMonth: null, from };
    if (unit === "day") return on === void 0 ? new _Repeat({ ...rule, kind: "schedule" }) : null;
    if (on === void 0) return null;
    if (unit === "week") {
      const days = _Repeat.parseDays(on);
      return days ? new _Repeat({ ...rule, kind: "schedule", days }) : null;
    }
    const dayOfMonth = Number(ORDINAL_RE.exec(on)?.[1]);
    if (!(dayOfMonth >= 1 && dayOfMonth <= 31) || on !== `the ${ordinal(dayOfMonth)}`) return null;
    return new _Repeat({ ...rule, kind: "schedule", dayOfMonth });
  }
  static parseDays(text) {
    const days = text.split(", ").map((name) => WEEKDAY_NAMES.indexOf(name));
    const inWeekOrder = days.every((d, i) => d >= 0 && (i === 0 || d > days[i - 1]));
    return inWeekOrder ? days : null;
  }
  format() {
    const { every, on, afterDone } = repeatParts(this.rule);
    if (afterDone) return `${every} when done`;
    const from = this.rule.from;
    return `${every}${on ? ` ${on}` : ""}${from ? ` from ${from}` : ""}`;
  }
  /** Spec §3.2: strictly after max(today, taskDate); afterDone: today + N. */
  next(taskDate, today) {
    const { kind, every, unit } = this.rule;
    if (kind === "afterDone") {
      return unit === "month" ? addMonths(today, every) : addDays(today, every * (unit === "week" ? 7 : 1));
    }
    const base = taskDate !== null && taskDate > today ? taskDate : today;
    return this.firstAfter(this.rule.from ?? taskDate ?? today, base);
  }
  /** Spec §3.5: first matching day ≥ today for a schedule, null for afterDone. */
  first(today) {
    if (this.rule.kind === "afterDone") return null;
    return this.firstAfter(this.rule.from ?? today, addDays(today, -1));
  }
  /** The same rule anchored: `from` set to `date` when every > 1, else unchanged. */
  anchoredAt(date) {
    const rule = _Repeat.anchored(this.rule, date);
    return rule === this.rule ? this : new _Repeat(rule);
  }
  firstAfter(anchor, base) {
    switch (this.rule.unit) {
      case "day":
        return this.firstDayAfter(anchor, base);
      case "week":
        return this.firstWeekdayAfter(anchor, base);
      case "month":
        return this.firstMonthDayAfter(anchor, base);
    }
  }
  firstDayAfter(anchor, base) {
    const { every } = this.rule;
    const cycles = Math.max(0, Math.floor(daysBetween(anchor, base) / every) + 1);
    return addDays(anchor, cycles * every);
  }
  firstWeekdayAfter(anchor, base) {
    const { every, days } = this.rule;
    const anchorWeek = mondayOf(anchor);
    const weeks = Math.floor(daysBetween(anchorWeek, mondayOf(base)) / 7);
    for (let cycle = Math.max(0, Math.floor(weeks / every)); ; cycle++) {
      const week = addDays(anchorWeek, cycle * every * 7);
      const hit = days.map((d) => addDays(week, d)).find((date) => date > base);
      if (hit) return hit;
    }
  }
  firstMonthDayAfter(anchor, base) {
    const { every, dayOfMonth } = this.rule;
    const anchorMonth = monthIndexOf(anchor);
    const months = monthIndexOf(base) - anchorMonth;
    for (let cycle = Math.max(0, Math.floor(months / every)); ; cycle++) {
      const index = anchorMonth + cycle * every;
      const year = Math.floor(index / 12);
      const month = index - year * 12 + 1;
      const day = Math.min(dayOfMonth ?? 1, daysInMonth(year, month));
      const date = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (date > base) return date;
    }
  }
};

// core/domain/RepeatDraft.ts
var KINDS = ["schedule", "afterDone"];
var UNITS = ["day", "week", "month"];
function repeatDay(taskDay, today) {
  return taskDay ?? today;
}
function ruleOf({ kind, every, unit, days, dayOfMonth }) {
  const schedule = kind === "schedule";
  return { kind, every, unit, days: schedule && unit === "week" ? days : [], dayOfMonth: schedule && unit === "month" ? dayOfMonth : null, from: null };
}
function writable(state) {
  return Repeat.problemWith(Repeat.anchored(ruleOf(state), state.day)) === null;
}
function detailOf({ kind, unit }) {
  if (kind !== "schedule") return null;
  return unit === "week" ? "weekdays" : unit === "month" ? "monthDay" : null;
}
function draftOf(state) {
  return { ...state, kinds: KINDS, units: UNITS, detail: detailOf(state), can: { fewer: writable({ ...state, every: state.every - 1 }) }, rule: ruleOf(state) };
}
function repeatDraft(day, rule) {
  return draftOf({
    kind: rule?.kind ?? "schedule",
    every: rule?.every ?? 1,
    unit: rule?.unit ?? "week",
    days: rule && rule.days.length > 0 ? rule.days : [weekdayOf(day)],
    dayOfMonth: rule?.dayOfMonth ?? partsOf(day).day,
    day,
    removable: rule !== null
  });
}
function changed(draft, change2) {
  switch (change2.what) {
    case "kind":
      return change2.to === draft.kind ? null : { ...draft, kind: change2.to };
    case "unit":
      return change2.to === draft.unit ? null : { ...draft, unit: change2.to };
    case "every":
      return { ...draft, every: draft.every + change2.by };
    case "weekday": {
      if (draft.detail !== "weekdays") return null;
      const on = draft.days.includes(change2.day);
      return { ...draft, days: on ? draft.days.filter((d) => d !== change2.day) : [...draft.days, change2.day].sort((a, b) => a - b) };
    }
  }
}
function editRepeat(draft, change2) {
  const next = changed(draft, change2);
  return next && writable(next) ? draftOf(next) : null;
}

// core/domain/DayBoundary.ts
var HOUR_MINUTES2 = 60;
var DAY_HOURS2 = MINUTES_PER_DAY / HOUR_MINUTES2;
var MIN_SLOT_MINUTES = 5;
function clampSlot(start3, end) {
  const duration = end === null ? null : end - start3;
  const latest = MINUTES_PER_DAY - (duration ?? MIN_SLOT_MINUTES);
  const moved4 = Math.min(latest, Math.max(0, start3));
  return { start: moved4, end: duration === null ? null : moved4 + duration };
}
var DayBoundary = class _DayBoundary {
  static {
    this.MIDNIGHT = new _DayBoundary(0);
  }
  constructor(startHour) {
    const hour = Math.floor(startHour);
    this.startHour = hour >= 0 && hour < DAY_HOURS2 ? hour : 0;
  }
  get startMinute() {
    return this.startHour * HOUR_MINUTES2;
  }
  dayOf(at) {
    return this.dayOfClock(localDateOf(at), at.getHours() * HOUR_MINUTES2 + at.getMinutes());
  }
  dayOfSlot(slot) {
    return this.dayOfClock(slot.date, slot.start);
  }
  /** Minutes from the start of `day` to `at`; negative before it, past 1440 after it. */
  offsetOf(day, at) {
    return this.offsetOfClock(day, localDateOf(at), at.getHours() * HOUR_MINUTES2 + at.getMinutes());
  }
  /** Minutes from the start of `day` to `start` and to `end`, cut at the day's edges: an event that began before it or ends after it. */
  clipToDay(day, start3, end) {
    return { start: Math.max(0, this.offsetOf(day, start3)), end: Math.min(MINUTES_PER_DAY, this.offsetOf(day, end)) };
  }
  /** Minutes from the start of `day` to the start and the end of `slot`. */
  spanOf(slot, day) {
    const start3 = this.offsetOfClock(day, slot.date, slot.start);
    return { start: start3, end: slot.end === null ? null : start3 + slot.end - slot.start };
  }
  /** The slot that takes the minutes from `start` to `end` past the start of `day`, at the clock's date and time. */
  slotAt(day, start3, end) {
    const clock = this.startMinute + start3;
    const nextDay = clock >= MINUTES_PER_DAY;
    const slotStart = nextDay ? clock - MINUTES_PER_DAY : clock;
    return { date: nextDay ? addDays(day, 1) : day, start: slotStart, end: end === null ? null : slotStart + end - start3 };
  }
  /** The clock hour the `index`-th hour line of a day stands at. */
  hourAt(index) {
    return (this.startHour + index) % DAY_HOURS2;
  }
  /** Minutes from the start of a day to `hour` o'clock in it. */
  offsetOfHour(hour) {
    return (hour - this.startHour + DAY_HOURS2) % DAY_HOURS2 * HOUR_MINUTES2;
  }
  /** The slot moved and cut to lie within its day and last at least `stepMinutes`; one without a duration starts a step before the day ends. */
  clamp(slot, stepMinutes) {
    const day = this.dayOfClock(slot.date, Math.max(0, slot.start));
    const span = this.spanOf(slot, day);
    if (span.end === null) return this.slotAt(day, Math.max(0, Math.min(span.start, MINUTES_PER_DAY - stepMinutes)), null);
    let { start: start3, end } = span;
    if (start3 < 0) {
      end -= start3;
      start3 = 0;
    }
    end = Math.min(Math.max(end, stepMinutes), MINUTES_PER_DAY);
    start3 = Math.max(0, Math.min(start3, end - stepMinutes));
    return this.slotAt(day, start3, end);
  }
  dayOfClock(date, minutes) {
    return minutes < this.startMinute ? addDays(date, -1) : date;
  }
  offsetOfClock(day, date, minutes) {
    return daysBetween(day, date) * MINUTES_PER_DAY + minutes - this.startMinute;
  }
};

// core/domain/TaskText.ts
var TOKEN_RE = new RegExp(
  [
    "(?<code>`[^`]*`)",
    "(?<escape>\\\\.)",
    "(?<embed>!\\[\\[[^\\]]*\\]\\]|!\\[[^\\]]*\\]\\([^)]*\\))",
    "\\[\\[(?<wiki>[^\\[\\]|]+?)(?:\\|(?<alias>[^\\[\\]]+?))?\\]\\]",
    "\\[(?<label>[^\\[\\]]+)\\]\\((?<href><[^>]+>|[^()\\s]+)\\)",
    "(?<bare>https?://[^\\s<>]+)"
  ].join("|"),
  "gu"
);
var SCHEME_RE = /^[a-z][a-z\d+.-]*:/i;
var SAFE_SCHEME_RE = /^(?:https?|mailto|obsidian):/i;
var TRAILING_PUNCTUATION_RE = /[.,;:!?)\]}'"»]+$/u;
function textParts(text) {
  const parts = [];
  const pushText = (s) => {
    if (s === "") return;
    const last = parts[parts.length - 1];
    if (last?.kind === "text") parts[parts.length - 1] = { kind: "text", text: last.text + s };
    else parts.push({ kind: "text", text: s });
  };
  let at = 0;
  for (const m of text.matchAll(TOKEN_RE)) {
    const link2 = linkOf(m.groups);
    if (!link2) continue;
    pushText(text.slice(at, m.index));
    parts.push(link2.part);
    pushText(link2.rest);
    at = m.index + m[0].length;
  }
  pushText(text.slice(at));
  return parts;
}
function plainText(text) {
  return textParts(text).map((p) => p.kind === "text" ? p.text : p.label).join("");
}
function linkOf(g) {
  if (g.wiki !== void 0) {
    const target = g.wiki.trim();
    return { part: { kind: "note", label: g.alias?.trim() || noteLabel(target), target }, rest: "" };
  }
  if (g.label !== void 0 && g.href !== void 0) {
    const href = g.href.startsWith("<") ? g.href.slice(1, -1) : g.href;
    if (!SCHEME_RE.test(href)) return { part: { kind: "note", label: g.label, target: decoded(href) }, rest: "" };
    return SAFE_SCHEME_RE.test(href) ? { part: { kind: "url", label: g.label, target: href }, rest: "" } : null;
  }
  if (g.bare !== void 0) {
    const rest = TRAILING_PUNCTUATION_RE.exec(g.bare)?.[0] ?? "";
    const url = g.bare.slice(0, g.bare.length - rest.length);
    return { part: { kind: "url", label: url, target: url }, rest };
  }
  return null;
}
function noteLabel(target) {
  const [note, ...subpath] = target.split("#");
  if (subpath.length === 0) return note;
  return note === "" ? subpath.join(" > ") : [note, ...subpath].join(" > ");
}
function decoded(href) {
  try {
    return decodeURI(href);
  } catch {
    return href;
  }
}

// core/domain/search.ts
var SNIPPET_LEAD = 24;
var ELLIPSIS = "…";
var SPACE_RE = /\s/;
var PUNCTUATION_RE = /[ -⁯⸀-⹿\\'!"#$%&()*+,\-./:;<=>?@[\]^_`{|}~]/;
var WORD_CHAR_RE = /[\p{L}\p{N}]/u;
var ACCENTS_RE = /[̀-ͯ]/g;
function foldedChar(char) {
  const lower = char.toLowerCase();
  const bare2 = lower.normalize("NFD").replace(ACCENTS_RE, "");
  if (bare2.length === 1) return bare2;
  return lower.length === 1 ? lower : char;
}
function foldedText(text) {
  return folded(text);
}
function lettersApart(a, b) {
  const x = [...folded(a.trim())];
  const y = [...folded(b.trim())];
  let row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[y.length];
}
function folded(text) {
  let out = "";
  for (let i = 0; i < text.length; i++) out += foldedChar(text.charAt(i));
  return out;
}
function insideWord(text, at) {
  if (at === 0) return false;
  const char = text.charAt(at);
  const before = text.charAt(at - 1);
  if (!WORD_CHAR_RE.test(char) || !WORD_CHAR_RE.test(before)) return false;
  const startsCapital = char !== char.toLowerCase() && before === before.toLowerCase();
  return !startsCapital;
}
var FuzzyQuery = class _FuzzyQuery {
  constructor(length, words, letters2) {
    this.length = length;
    this.words = words;
    this.letters = letters2;
  }
  /** Null for a query of spaces: it finds nothing. */
  static of(query) {
    const text = folded(query.trim());
    if (text === "") return null;
    const words = [];
    let from = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text.charAt(i);
      if (!SPACE_RE.test(char) && !PUNCTUATION_RE.test(char)) continue;
      if (from !== i) words.push(text.slice(from, i));
      if (!SPACE_RE.test(char)) words.push(char);
      from = i + 1;
    }
    if (from !== text.length) words.push(text.slice(from));
    const letters2 = [...text].filter((char) => !SPACE_RE.test(char));
    return new _FuzzyQuery(text.length, words, letters2);
  }
  /** The words in their order, failing that the letters in theirs. */
  match(text) {
    const lower = folded(text);
    return this.matchPieces(this.words, text, lower, false) ?? this.matchPieces(this.letters, text, lower, true);
  }
  /** The words in their order only: letters scattered over a long text would find nearly anything. */
  matchWords(text) {
    return this.matchPieces(this.words, text, folded(text), false);
  }
  matchPieces(pieces, text, lower, letters2) {
    if (pieces.length === 0) return null;
    const found = [];
    let at = 0;
    let broken = 0;
    for (const piece of pieces) {
      const start3 = lower.indexOf(piece, at);
      if (start3 < 0) return null;
      const joined2 = letters2 && start3 === at;
      if (!joined2 && insideWord(text, start3)) broken++;
      const last = found[found.length - 1];
      if (last && last.end === start3) last.end = start3 + piece.length;
      else found.push({ start: start3, end: start3 + piece.length });
      at = start3 + piece.length;
    }
    return { score: this.score(found, broken, text.length), found };
  }
  /** Fewer pieces, fewer of them inside words, tighter, earlier and in a shorter text score higher. */
  score(found, broken, textLength) {
    const span = found[found.length - 1].end - found[0].start;
    return -(found.length - 1) - broken / 10 - (span + 1 - this.length) / 100 - found[0].start / 1e3 - textLength / 1e4;
  }
};
function matchParts(text, found) {
  const parts = [];
  let at = 0;
  for (const piece of found) {
    if (piece.start > at) parts.push({ text: text.slice(at, piece.start), match: false });
    parts.push({ text: text.slice(piece.start, piece.end), match: true });
    at = piece.end;
  }
  if (at < text.length) parts.push({ text: text.slice(at), match: false });
  return parts;
}
var EMBED_RE = /!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g;
var BLOCK_MARK_RE = /^\s*(?:>\s?)*\s*(?:#{1,6}\s+|(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?)?/;
var LITERAL_RE = /`([^`]*)`|\\(.)/gu;
var EMPHASIS_RE = /(\*\*|~~|==|\*|(?<![\p{L}\p{N}])__|(?<![\p{L}\p{N}])_)(?=\S)(.+?)(?<=\S)\1(?![\p{L}\p{N}])/gu;
function withoutEmphasis(text) {
  let out = text;
  for (let before = ""; before !== out; ) {
    before = out;
    out = out.replace(EMPHASIS_RE, "$2");
  }
  return out;
}
function plainInline(text) {
  let out = "";
  let at = 0;
  for (const m of text.matchAll(LITERAL_RE)) {
    out += plainText(withoutEmphasis(text.slice(at, m.index)));
    out += m[1] ?? m[2];
    at = m.index + m[0].length;
  }
  return out + plainText(withoutEmphasis(text.slice(at)));
}
function plainDescription(markdown) {
  return plainInline(
    markdown.split("\n").map((line) => line.replace(BLOCK_MARK_RE, "")).join(" ").replace(EMBED_RE, "")
  ).replace(/\s+/g, " ").trim();
}
function snippetParts(text, found) {
  const first = found[0].start;
  if (first <= SNIPPET_LEAD) return matchParts(text, found);
  const tail = text.slice(first - SNIPPET_LEAD, first);
  const space = tail.indexOf(" ");
  const lead = space >= 0 && space < tail.length - 1 ? tail.slice(space + 1) : tail;
  const cut = first - lead.length;
  const shifted = found.map((piece) => ({ start: piece.start - cut + 1, end: piece.end - cut + 1 }));
  return matchParts(ELLIPSIS + text.slice(cut), shifted);
}

// core/application/taskKeys.ts
function keyOf(entry) {
  return { section: entry.section, index: entry.index, path: entry.path, raw: entry.raw, id: entry.id };
}
function samePlace(a, b) {
  return a.section === b.section && a.index === b.index && a.path.length === b.path.length && a.path.every((i, k) => b.path[k] === i);
}
function sameLine(a, b) {
  return a.raw === b.raw;
}
function keyId(key) {
  return `${key.section}:${key.index}:${key.path.join(".")}:${key.raw}`;
}
function isUnder(a, b) {
  return a.section === b.section && a.index === b.index && b.path.length < a.path.length && b.path.every((i, k) => a.path[k] === i);
}
function titleKey(title) {
  return foldedText(title.replace(/\s+/g, " ").trim());
}

// core/application/nesting.ts
function levelRange(cards, index, group) {
  const prev = cards[index - 1] && cards[index - 1].group === group ? cards[index - 1] : void 0;
  const next = cards[index] && cards[index].group === group ? cards[index] : void 0;
  return { min: next?.level ?? 0, max: prev ? prev.level + 1 : 0 };
}
function fitLevel(cards, place) {
  const { min, max } = levelRange(cards, place.index, place.group);
  return { ...place, level: Math.max(min, Math.min(max, place.level)) };
}
function shiftLevel(cards, place, delta) {
  const level = place.level + delta;
  const { min, max } = levelRange(cards, place.index, place.group);
  return level >= min && level <= max ? { ...place, level } : null;
}
function placeOfGap(cards, place) {
  const next = cards[place.index] && cards[place.index].group === place.group ? cards[place.index] : void 0;
  const before = next && next.level === place.level ? next.key : null;
  if (place.level === 0) return { kind: "task", group: place.group, before };
  let parent = place.index - 1;
  while (cards[parent].level !== place.level - 1) parent--;
  return { kind: "subtask", parent: cards[parent].key, before };
}
function gapOfPlace(cards, place) {
  const at = (key) => cards.findIndex((card) => samePlace(card.key, key));
  const before = place.before ? at(place.before) : -1;
  if (before >= 0) return { kind: "gap", index: before, level: cards[before].level, group: cards[before].group };
  const parent = place.kind === "subtask" ? at(place.parent) : -1;
  if (parent >= 0) {
    let end = parent + 1;
    while (end < cards.length && cards[end].level > cards[parent].level) end++;
    return { kind: "gap", index: end, level: cards[parent].level + 1, group: cards[parent].group };
  }
  const group = place.kind === "task" ? place.group : null;
  let last = cards.length - 1;
  while (last >= 0 && cards[last].group !== group) last--;
  return { kind: "gap", index: last >= 0 ? last + 1 : group === null ? 0 : cards.length, level: 0, group };
}
function sameGap(a, b) {
  return a.index === b.index && a.group === b.group;
}
function gapAt(cards, index, level, passed, headers) {
  const above = index > 0 ? cards[index - 1].group : headers ? null : cards[0]?.group ?? null;
  const group = passed.length > 0 ? passed[passed.length - 1] : above;
  return fitLevel(cards, { kind: "gap", index, level: Math.round(level), group });
}
function placeOfDrop(cards, place, home, along = /* @__PURE__ */ new Set()) {
  if (home && sameGap(place, home) && place.level === home.level) return null;
  const others = amongOthers(cards, place, along);
  return placeOfGap(others.cards, others.place);
}
function amongOthers(cards, place, along) {
  const others = [];
  let { index, level } = place;
  for (let at = 0; at < cards.length; ) {
    const card = cards[at];
    if (card.id === void 0 || !along.has(card.id)) {
      others.push(card);
      at++;
      continue;
    }
    const from = at++;
    while (at < cards.length && cards[at].group === card.group && cards[at].level > card.level) at++;
    if (place.index <= from) continue;
    index -= Math.min(place.index, at) - from;
    if (place.index <= at && place.group === card.group) level = Math.min(level, card.level);
  }
  return { cards: others, place: fitLevel(others, { ...place, index, level }) };
}
function groupPlaceOf(groups, lifted2, slot) {
  if (slot === lifted2 || slot === lifted2 + 1) return null;
  return slot >= groups.length ? "end" : { before: groups[slot] };
}
function subtreeEnd(levels, at) {
  const depth = (index) => levels[index] ?? -1;
  let end = at + 1;
  while (end < levels.length && depth(end) > depth(at)) end++;
  return end;
}
function levelsBetween(above, below) {
  const cards = [...above === null ? [] : [{ level: above, group: null }], ...below === null ? [] : [{ level: below, group: null }]];
  return levelRange(cards, above === null ? 0 : 1, null);
}

// core/domain/decideLater.ts
var DECIDE_LATER_GROUP = "Decide later\uFEFF";
var LADDER = [3, 7, 14];
var SPREAD_SHARE = 5;
function drawnGroup(task) {
  return task.decideLater === null ? task.group : DECIDE_LATER_GROUP;
}
function nextInterval(last) {
  return LADDER.find((step) => step > (last ?? 0)) ?? LADDER[LADDER.length - 1];
}
function spreadDays(step, random) {
  const spread = Math.ceil(step / SPREAD_SHARE);
  return step - spread + Math.floor(random * (2 * spread + 1));
}
function firstDecideLaterDay(today) {
  return addDays(today, 1);
}
function automaticDeferral(last, today, random) {
  const interval = nextInterval(last);
  return { date: addDays(today, spreadDays(interval, random)), interval };
}
function deferralTo(date, today) {
  return date < firstDecideLaterDay(today) ? null : { date, interval: daysBetween(today, date) };
}

// core/domain/description.ts
var INDENT_RE = /^[ \t]*/;
var DESCRIPTION_TEMPLATE = "- ";
function indentOf(line) {
  return INDENT_RE.exec(line)[0];
}
function descriptionLines(entry) {
  const lines = [];
  const children = entry.task.children;
  let next = 0;
  for (let i = 0; i < children.length; i++) {
    const sub = entry.subtasks[next];
    if (sub && children[i] === sub.raw) {
      i += sub.task.children.length;
      next++;
    } else lines.push(children[i]);
  }
  return lines;
}
function descriptionIndent(entry) {
  const lines = descriptionLines(entry);
  if (lines.length === 0) return null;
  return lines.map(indentOf).reduce((a, b) => b.length < a.length ? b : a);
}
function descriptionMarkdown(entry) {
  const indent = descriptionIndent(entry);
  if (indent === null) return null;
  return descriptionLines(entry).map((line) => line.startsWith(indent) ? line.slice(indent.length) : line.trimStart()).join("\n");
}
function markdownLines(markdown) {
  if (markdown.trim() === DESCRIPTION_TEMPLATE.trim()) return [];
  return markdown.split(/\r?\n/).filter((line) => line.trim() !== "");
}
var CONTEXT_PREFIX = "Контекст: ";
function contextLine(text) {
  const joined2 = text.trim().replace(/\s+/g, " ");
  return joined2 === "" ? null : `- ${CONTEXT_PREFIX}${joined2}`;
}
var TRACE_ITEMS = ["dialogs", "results", "stopped"];
var DIALOGS_LINE = "- Диалоги:";
var RESULTS_LINE = "- Результаты:";
var STOPPED_PREFIX = "- Остановился:";
var SUB_INDENT = "	";
function kindOf(head) {
  if (head.trimEnd() === DIALOGS_LINE) return "dialogs";
  if (head.trimEnd() === RESULTS_LINE) return "results";
  if (head.startsWith(STOPPED_PREFIX)) return "stopped";
  if (head.startsWith(`- ${CONTEXT_PREFIX}`)) return "context";
  return "own";
}
function blocksOf(markdown) {
  const blocks = [];
  for (const line of markdown === null ? [] : markdown.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    const top = indentOf(line) === "";
    if (!top && blocks.length > 0) blocks[blocks.length - 1].lines.push(line);
    else blocks.push({ lines: [line], kind: top ? kindOf(line) : "own" });
  }
  return blocks;
}
function joined(blocks) {
  const lines = blocks.flatMap((block) => block.lines);
  return lines.length === 0 ? null : lines.join("\n");
}
function oneLine(text) {
  return text.trim().replace(/\s+/g, " ");
}
function editedDescription(markdown, edit) {
  const blocks = blocksOf(markdown);
  const same3 = () => markdown;
  switch (edit.kind) {
    case "own": {
      const own = blocksOf(markdownLines(edit.markdown).join("\n")).map((b) => ({ ...b, kind: "own" }));
      const first = blocks.findIndex((b) => b.kind === "own");
      const others = blocks.filter((b) => b.kind !== "own");
      const at = first < 0 ? 0 : blocks.slice(0, first).filter((b) => b.kind !== "own").length;
      return changed2(markdown, joined([...others.slice(0, at), ...own, ...others.slice(at)]));
    }
    case "point": {
      const point = pointLines(edit.text);
      if (point.length === 0) return same3();
      const last = blocks.map((b) => b.kind).lastIndexOf("own");
      const at = last < 0 ? 0 : last + 1;
      return joined([...blocks.slice(0, at), { lines: point, kind: "own" }, ...blocks.slice(at)]);
    }
    case "context": {
      const line = contextLine(edit.text);
      return line === null ? same3() : joined([...blocks, { lines: [line], kind: "context" }]);
    }
    case "trace": {
      let next = blocks;
      if (edit.dialog !== void 0 && oneLine(edit.dialog) !== "") next = withTraceLine(next, "dialogs", oneLine(edit.dialog));
      if (edit.result !== void 0 && oneLine(edit.result) !== "") next = withTraceLine(next, "results", wrapped(oneLine(edit.result)));
      if (edit.stopped !== void 0 && oneLine(edit.stopped) !== "") next = withStopped(next, oneLine(edit.stopped));
      return changed2(markdown, joined(next));
    }
  }
}
function pointLines(text) {
  const [first, ...rest] = text.trim().split(/\r?\n/).filter((line) => line.trim() !== "");
  return first === void 0 ? [] : [`- ${oneLine(first)}`, ...rest.map((line) => `  ${line.trimEnd()}`)];
}
function changed2(markdown, edited2) {
  return joined(blocksOf(markdown)) === edited2 ? markdown : edited2;
}
function wrapped(note) {
  return /^\[\[.*\]\]$/.test(note) ? note : `[[${note}]]`;
}
function withTraceLine(blocks, item2, value) {
  const line = `${SUB_INDENT}- ${value}`;
  const at = blocks.findIndex((b) => b.kind === item2);
  if (at >= 0) {
    const block = blocks[at];
    if (block.lines.slice(1).some((l) => l.trim() === `- ${value}`)) return [...blocks];
    return [...blocks.slice(0, at), { ...block, lines: [...block.lines, line] }, ...blocks.slice(at + 1)];
  }
  return withTraceBlock(blocks, { kind: item2, lines: [item2 === "dialogs" ? DIALOGS_LINE : RESULTS_LINE, line] });
}
function withStopped(blocks, text) {
  const block = { kind: "stopped", lines: [`${STOPPED_PREFIX} ${text}`] };
  const at = blocks.findIndex((b) => b.kind === "stopped");
  if (at >= 0) return [...blocks.slice(0, at), block, ...blocks.slice(at + 1)];
  return withTraceBlock(blocks, block);
}
function withTraceBlock(blocks, block) {
  const later = TRACE_ITEMS.slice(TRACE_ITEMS.indexOf(block.kind) + 1);
  const before = blocks.findIndex((b) => later.includes(b.kind));
  const lastTrace = blocks.map((b) => TRACE_ITEMS.includes(b.kind)).lastIndexOf(true);
  const context = blocks.findIndex((b) => b.kind === "context");
  const at = before >= 0 ? before : lastTrace >= 0 ? lastTrace + 1 : context >= 0 ? context : blocks.length;
  return [...blocks.slice(0, at), block, ...blocks.slice(at)];
}
function descriptionTrace(markdown) {
  const blocks = blocksOf(markdown);
  const dialogs = blocks.filter((b) => b.kind === "dialogs").some((b) => b.lines.length > 1);
  const results = blocks.filter((b) => b.kind === "results").reduce((n, b) => n + b.lines.length - 1, 0);
  const stopped = blocks.find((b) => b.kind === "stopped")?.lines[0].slice(STOPPED_PREFIX.length).trim();
  if (!blocks.some((b) => TRACE_ITEMS.includes(b.kind))) return null;
  return { ...dialogs && { dialogs: true }, ...results > 0 && { results }, ...stopped !== void 0 && stopped !== "" && { stopped } };
}

// core/domain/Days.ts
function dayColumn(day, today, soon = "soon") {
  if (day === today) return { list: "now", date: null, sections: true };
  return day > today ? { list: soon, date: day, sections: true } : { list: "now", date: day, sections: false };
}
function placementOfDay(day, today) {
  return day === today ? { kind: "now" } : { kind: "date", date: day };
}
function dayOfPlacement(placement, today) {
  if (placement.kind === "now") return today;
  return placement.kind === "date" ? placement.date : null;
}
function dayOfTask(section, task, today, boundary) {
  if (task.slot) return boundary.dayOfSlot(task.slot);
  return section === "now" ? today : task.dueDate;
}
function canPostpone(section, status) {
  return section !== "done" && isOpen(status);
}
function canRemoveDue(dueDate, today) {
  return dueDate !== null && dueDate !== today;
}
function taskScreen(section, day) {
  if (section === "done" || section === "inbox" || section === "backlog") return { kind: "list", list: section };
  if (day !== null) return { kind: "day", date: day };
  return { kind: "list", list: isSoon(section) ? section : "soon" };
}
function dayRelation(date, today) {
  if (date === today) return "today";
  if (date === addDays(today, 1)) return "tomorrow";
  return date === addDays(today, -1) ? "yesterday" : "other";
}

// core/domain/Color.ts
var PRIORITY_COLORS = ["red", "orange", "yellow", "green", "teal", "blue"];
function isPresetColor(color) {
  return PRIORITY_COLORS.includes(color);
}
function usableColor(color) {
  return isPresetColor(color) || hexColor(color) === color;
}
var HEX_RE = /^#?([0-9a-f]{6})$/i;
function hexColor(text) {
  const m = HEX_RE.exec(text.trim());
  return m ? `#${m[1].toUpperCase()}` : null;
}

// core/domain/Label.ts
var CLEAR_COLOR = "clear";
var LABEL_SWATCHES = [...PRIORITY_COLORS, CLEAR_COLOR];
function labelTitle(name) {
  return name.replace(/_/g, " ");
}
function labelNameOf(title) {
  return title.trim().replace(/\s+/g, "_");
}
function usableLabelName(name) {
  return /^[^\s#]+$/.test(name);
}
function usableLabels(labels) {
  return labels.filter((label, i) => usableLabelName(label.name) && labels.findIndex((l) => l.name === label.name) === i);
}
function sameLabels(a, b) {
  return a.length === b.length && a.every((label, i) => label.name === b[i].name && label.color === b[i].color && label.titlePrefix === b[i].titlePrefix);
}
var EMOJI_ONLY = new RegExp("^(?:\\p{Extended_Pictographic}|\\p{Regional_Indicator}|[0-9#*]\\uFE0F?\\u20E3|\\p{Emoji_Modifier}|[\\u200D\\uFE0E\\uFE0F\\u{E0020}-\\u{E007F}])+$", "u");
var HAS_EMOJI = new RegExp("\\p{Extended_Pictographic}|\\p{Regional_Indicator}|\\u20E3", "u");
function emojiOnly(text) {
  return EMOJI_ONLY.test(text) && HAS_EMOJI.test(text);
}
function labelsPrefix(labels) {
  const prefixes = labels.map((label) => label.titlePrefix.trim()).filter((prefix) => prefix !== "");
  if (prefixes.length === 0) return "";
  const joined2 = prefixes.reduce((line, prefix, i) => line + (emojiOnly(prefixes[i - 1]) && emojiOnly(prefix) ? "" : " ") + prefix);
  return `${joined2} `;
}
function prefixedTitle(labels, title) {
  return labelsPrefix(labels) + title;
}
function usableLabelTag(tag) {
  return /^[^\s#/]+$/.test(tag);
}
function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function labelsOfText(text, tag, names) {
  if (!usableLabelTag(tag) || names.length === 0) return { labels: [], text };
  const labels = [];
  const rest = text.replace(new RegExp(`(^|\\s)#${escapeRegExp(tag)}/(\\S+)(?=\\s|$)`, "g"), (whole2, space, name) => {
    if (!names.includes(name)) return whole2;
    if (!labels.includes(name)) labels.push(name);
    return space;
  });
  return labels.length === 0 ? { labels, text } : { labels, text: rest.replace(/\s{2,}/g, " ").trim() };
}
function renamedLabelTags(text, tag, from, to) {
  if (!usableLabelTag(tag)) return text;
  return text.replace(new RegExp(`(^|\\s)#${escapeRegExp(tag)}/${escapeRegExp(from)}(?=\\s|$)`, "g"), (_, space) => `${space}#${tag}/${to}`);
}
function labelTags(tag, labels) {
  return labels.map((name) => ` #${tag}/${name}`).join("");
}

// core/domain/Project.ts
var PROJECT_MARKER = "🗂️";
var PROJECT_MARK = "\\u{1F5C2}\\u{FE0F}?";
var MARK_RE = /(^|\s+)\u{1F5C2}\u{FE0F}?(?=\s|$)/gu;
var LINK_RE = /^\s+\[\[([^[\]|#]+?)(?:#[^[\]|]*)?(?:\|[^[\]]*)?\]\](?=\s|$)/u;
function stopsRe(stops) {
  const words = [PROJECT_MARK, ...stops];
  return new RegExp(`\\s+(?:(?:${words.join("|")})(?=\\s|$)|#\\S)`, "u");
}
var stopCache = /* @__PURE__ */ new Map();
function stopOf(stops) {
  const key = stops.join("\0");
  let re = stopCache.get(key);
  if (!re) stopCache.set(key, re = stopsRe(stops));
  return re;
}
function projectsOfText(text, stops = []) {
  const names = [];
  let rest = "";
  let at = 0;
  const marks = [...text.matchAll(MARK_RE)];
  if (marks.length === 0) return { projects: [], text };
  for (let i = 0; i < marks.length; i++) {
    const mark = marks[i];
    const start3 = mark.index;
    if (start3 < at) continue;
    rest += text.slice(at, start3);
    const from = start3 + mark[0].length;
    const link2 = LINK_RE.exec(text.slice(from));
    if (link2) {
      names.push(projectName(link2[1]));
      at = from + link2[0].length;
      continue;
    }
    const tail = text.slice(from);
    const stop2 = stopOf(stops).exec(tail);
    const end = stop2 ? from + stop2.index : text.length;
    names.push(text.slice(from, end).trim());
    at = end;
  }
  rest += text.slice(at);
  return { projects: uniqueNames(names), text: rest.trim() };
}
function uniqueNames(names) {
  const seen = /* @__PURE__ */ new Set();
  const unique = [];
  for (const name of names) {
    const key = projectKey(name);
    if (name === "" || seen.has(key)) continue;
    seen.add(key);
    unique.push(name);
  }
  return unique;
}
function projectFields(names) {
  return names.map((name) => ` ${PROJECT_MARKER} ${name}`).join("");
}
function projectName(link2) {
  const last = link2.split("/").pop() ?? link2;
  return last.replace(/\.md$/i, "").trim();
}
var DEFAULT_STOPS = ["📅", "⏰", "🚨", "📌", "🔕", "🔁", "📁"];
function cleanProjectName(typed2, stops = DEFAULT_STOPS) {
  const fields = new RegExp(`(^|\\s)(?:${stops.join("|")})(?=\\s|$)`, "gu");
  const name = typed2.replace(fields, "$1").replace(/[\u{1F5C2}\u{1F5C3}]\u{FE0F}?/gu, " ").replace(/[[\]]/g, "").replace(/(^|\s)#(?=\S)/g, "$1").replace(/\s+/g, " ").trim();
  if (name === "") return null;
  return name === typed2 ? name : cleanProjectName(name, stops);
}
function projectKey(name) {
  return name.normalize("NFC").toLowerCase();
}
function namesProject(names, name) {
  const key = projectKey(name);
  return names.some((n) => projectKey(n) === key);
}
function inProject(name, zone) {
  if (name === null || zone === null) return name === zone;
  return projectKey(name) === projectKey(zone);
}

// core/domain/TaskLine.ts
var ANY_DAY = "2000-01-01";
var CLOSED_MARKS = { done: "✅", cancelled: "❌" };
var CLOSED_RE = new RegExp(`(?:^|\\s+)(?:${CLOSED_MARKS.done}|${CLOSED_MARKS.cancelled})\\s+(\\d{4}-\\d{2}-\\d{2})$`, "u");
var LINE_RE = /^([ \t]*)([-*+])[ \t]+\[(.)\][ \t]+(.*)$/;
var DATE = "(\\d{4}-\\d{2}-\\d{2})";
var TIME = "(\\d{2}:\\d{2})";
var POSITIVE_WHOLE = "[1-9]\\d{0,14}";
function statusOf(char) {
  for (const status of Object.keys(STATUS_CHARS)) {
    if (STATUS_CHARS[status] === char) return status;
  }
  return "todo";
}
function escapeRegExp2(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function slotMarkers(markers) {
  const kinds = /* @__PURE__ */ new Map();
  for (const [marker, kind] of [[markers.slot, "notification"], [markers.alarmSlot, "alarm"], [markers.liveSlot, "live"], [markers.silentSlot, "none"]]) {
    if (marker && !kinds.has(marker)) kinds.set(marker, kind);
  }
  return kinds;
}
function markerOf(kind, markers) {
  const own = { notification: markers.slot, alarm: markers.alarmSlot, live: markers.liveSlot, none: markers.silentSlot }[kind];
  return own || markers.slot;
}
var FieldSlicer = class {
  constructor(markers) {
    this.kinds = slotMarkers(markers);
    const alternatives = [...this.kinds.keys()].map(escapeRegExp2).join("|");
    this.slotRe = new RegExp(`(?:^|\\s+)(${alternatives})\\s+${DATE}\\s+${TIME}(?:-${TIME})?$`);
    this.dueRe = new RegExp(`(?:^|\\s+)${escapeRegExp2(markers.dueDate)}\\s+${DATE}$`);
    this.repeatRe = markers.repeat ? new RegExp(`(?:^|\\s+)${escapeRegExp2(markers.repeat)}\\s+(.+?)$`) : null;
    this.collapsedRe = markers.collapsed ? new RegExp(`(?:^|\\s+)${escapeRegExp2(markers.collapsed)}$`) : null;
    this.decideLaterRe = markers.decideLater ? new RegExp(`(?:^|\\s+)${escapeRegExp2(markers.decideLater)}\\s+(${POSITIVE_WHOLE})$`) : null;
  }
  /**
   * The fields at the end of a line's body. A rule of every few units written without `from` counts from the line's own
   * day, its due date or its slot's, whichever stands on it; a line with neither keeps it as text. Decide later's marker
   * written more than once is one field, the last, so a write that takes it off leaves none behind.
   */
  slice(body) {
    const { unanchored, ...read } = this.fields(body, true);
    if (!unanchored || read.repeat === null) return read;
    const day = read.dueDate ?? read.slot?.date ?? null;
    return day === null ? this.fields(body, false) : { ...read, repeat: read.repeat.anchoredAt(day) };
  }
  /** The fields; `lenient`, a rule without its `from` is read anchored anywhere, and said to be (`unanchored`). */
  fields(body, lenient) {
    let unanchored = false;
    let text = body;
    let dueDate = null;
    let slot = null;
    let reminder = DEFAULT_REMINDER;
    let repeat = null;
    let collapsed = false;
    let decideLater2 = null;
    let closedOn = null;
    for (; ; ) {
      const closedMatch = closedOn === null ? CLOSED_RE.exec(text) : null;
      if (closedMatch) {
        if (!isValidLocalDate(closedMatch[1])) break;
        closedOn = closedMatch[1];
        text = text.slice(0, closedMatch.index);
        continue;
      }
      const slotMatch = slot === null ? this.slotRe.exec(text) : null;
      if (slotMatch) {
        const parsed = this.slotOf(slotMatch);
        if (!parsed) break;
        slot = parsed;
        reminder = this.kinds.get(slotMatch[1]) ?? "notification";
        text = text.slice(0, slotMatch.index);
        continue;
      }
      const dueMatch = dueDate === null ? this.dueRe.exec(text) : null;
      if (dueMatch) {
        if (!isValidLocalDate(dueMatch[1])) break;
        dueDate = dueMatch[1];
        text = text.slice(0, dueMatch.index);
        continue;
      }
      const collapsedMatch = collapsed ? null : this.collapsedRe?.exec(text) ?? null;
      if (collapsedMatch) {
        collapsed = true;
        text = text.slice(0, collapsedMatch.index);
        continue;
      }
      const decideLaterMatch = this.decideLaterRe?.exec(text) ?? null;
      if (decideLaterMatch) {
        decideLater2 ??= Number(decideLaterMatch[1]);
        text = text.slice(0, decideLaterMatch.index);
        continue;
      }
      const repeatMatch = repeat === null ? this.repeatRe?.exec(text) ?? null : null;
      if (repeatMatch) {
        const strict = Repeat.parse(repeatMatch[1]);
        const parsed = strict ?? (lenient ? Repeat.parse(repeatMatch[1], ANY_DAY) : null);
        if (!parsed) break;
        unanchored = strict === null;
        repeat = parsed;
        text = text.slice(0, repeatMatch.index);
        continue;
      }
      break;
    }
    return { text: text.trim(), dueDate, slot, reminder, repeat, collapsed, decideLater: decideLater2, closedOn, unanchored };
  }
  slotOf(m) {
    const date = m[2];
    const start3 = parseHHMM(m[3]);
    if (!isValidLocalDate(date) || start3 === null || start3 >= MINUTES_PER_DAY) return null;
    if (m[4] === void 0) return { date, start: start3, end: null };
    const end = parseHHMM(m[4]);
    if (end === null || start3 === end) return null;
    return { date, start: start3, end: end < start3 ? end + MINUTES_PER_DAY : end };
  }
};
var slicers = /* @__PURE__ */ new Map();
function fieldSlicerFor(markers) {
  const key = [markers.slot, markers.alarmSlot ?? "", markers.liveSlot ?? "", markers.silentSlot ?? "", markers.dueDate, markers.repeat ?? "", markers.collapsed ?? "", markers.decideLater ?? ""].join("\0");
  let slicer = slicers.get(key);
  if (!slicer) {
    slicer = new FieldSlicer(markers);
    slicers.set(key, slicer);
  }
  return slicer;
}
var readLines = /* @__PURE__ */ new WeakMap();
var KEPT_LINES = 2e4;
function isTaskLine(line) {
  return LINE_RE.test(line);
}
function parseTaskLine(line, markers) {
  let kept = readLines.get(markers);
  if (!kept) readLines.set(markers, kept = /* @__PURE__ */ new Map());
  const known = kept.get(line);
  if (known !== void 0) return known;
  if (kept.size >= KEPT_LINES) kept.clear();
  const parsed = readTaskLine(line, markers);
  kept.set(line, parsed);
  return parsed;
}
function readTaskLine(line, markers) {
  const m = LINE_RE.exec(line);
  if (!m) return null;
  const statusChar = m[3];
  const tagged = labelsOfText(m[4], markers.labelTag ?? "", markers.labels ?? []);
  const named = projectsOfText(tagged.text, fieldStops(markers));
  const fields = fieldSlicerFor(markers).slice(named.text);
  return {
    indent: m[1],
    bullet: m[2],
    task: { status: statusOf(statusChar), statusChar, ...fields, labels: tagged.labels, projects: named.projects, children: [] }
  };
}
var PLAIN_EMOJI = "️";
var typedMarks = /* @__PURE__ */ new WeakMap();
function titleOnLine(text, markers) {
  if (!markers.decideLater || !text.includes(markers.decideLater)) return text;
  let field = typedMarks.get(markers);
  if (!field) typedMarks.set(markers, field = new RegExp(`(?:^|\\s)${decideLaterField(markers.decideLater, plainMarks(markers))}`, "gu"));
  return text.replace(field, `$&${PLAIN_EMOJI}`);
}
var stopsOf = /* @__PURE__ */ new WeakMap();
function fieldStops(markers) {
  let stops = stopsOf.get(markers);
  if (!stops) stopsOf.set(markers, stops = stopPatterns(markers));
  return stops;
}
function stopPatterns(markers) {
  const marks = plainMarks(markers);
  return markers.decideLater ? [...marks, decideLaterField(markers.decideLater, marks)] : marks;
}
function plainMarks(markers) {
  return [markers.dueDate, markers.slot, markers.alarmSlot, markers.liveSlot, markers.silentSlot, markers.repeat, markers.collapsed, CLOSED_MARKS.done, CLOSED_MARKS.cancelled].flatMap((mark) => mark ? [escapeRegExp2(mark)] : []);
}
function decideLaterField(marker, marks) {
  const mark = escapeRegExp2(marker);
  const next = `(?:(?:${[PROJECT_MARK, ...marks, mark].join("|")})(?=\\s|$)|#\\S)`;
  return `${mark}(?=\\s+${POSITIVE_WHOLE}(?:\\s*$|\\s+${next}))`;
}
function formatTaskLine(parsed, markers) {
  const { indent, bullet, task } = parsed;
  let line = `${indent}${bullet} [${task.statusChar}] ${titleOnLine(task.text, markers)}`;
  if (task.decideLater !== null && markers.decideLater) line += ` ${markers.decideLater} ${task.decideLater}`;
  line += projectFields(task.projects);
  if (task.labels.length > 0 && markers.labelTag) line += labelTags(markers.labelTag, task.labels);
  if (task.collapsed && markers.collapsed) line += ` ${markers.collapsed}`;
  if (task.dueDate) line += ` ${markers.dueDate} ${task.dueDate}`;
  if (task.slot) {
    const { date, start: start3, end } = task.slot;
    line += ` ${markerOf(task.reminder, markers)} ${date} ${minutesToHHMM(start3)}${end === null ? "" : `-${minutesToHHMM(end > MINUTES_PER_DAY ? end - MINUTES_PER_DAY : end)}`}`;
  }
  if (task.repeat && markers.repeat) line += ` ${markers.repeat} ${task.repeat.format()}`;
  if (task.closedOn && !isOpen(task.status)) line += ` ${CLOSED_MARKS[task.status === "cancelled" ? "cancelled" : "done"]} ${task.closedOn}`;
  return line;
}

// core/domain/TextPatch.ts
var CONTEXT = 2;
var TextPatch = class _TextPatch {
  constructor(changes) {
    this.changes = changes;
  }
  /** `ids`, who the tasks are on each side: each changed block keeps its lines' (`Hunk.removedIds`, `addedIds`). */
  static between(before, after, ids) {
    const hunks = hunksOf(before.split("\n"), after.split("\n"));
    if (!ids) return new _TextPatch(hunks);
    const of = (map, from, count) => Array.from({ length: count }, (_, k) => map.get(from + k) ?? null);
    return new _TextPatch(hunks.map((h) => ({ ...h, removedIds: of(ids.before, h.before, h.removed.length), addedIds: of(ids.after, h.after, h.added.length) })));
  }
  /** The patch as plain data, for a host that keeps the steps itself; `TextPatch.of` reads it back. */
  get hunks() {
    return this.changes;
  }
  static of(hunks) {
    return new _TextPatch(hunks);
  }
  get empty() {
    return this.changes.length === 0;
  }
  /** The patch over a file whose lines `names` maps were since written as it says (a heading renamed in the settings). */
  renamed(names) {
    const now = (lines) => lines.map((line) => names.get(line) ?? line);
    return new _TextPatch(this.changes.map((h) => ({ ...h, removed: now(h.removed), added: now(h.added), above: now(h.above), below: now(h.below) })));
  }
  /** `current` with the change taken back, or null when a changed block is no longer to be found. */
  revert(current) {
    return this.reverted(current)?.text ?? null;
  }
  /** `current` with the change made again, or null when a block it changes is no longer to be found. */
  apply(current) {
    return this.applied(current)?.text ?? null;
  }
  /** `revert`, with where each line came from and who the lines it gave back were. */
  reverted(current) {
    return this.swap(current, "added", "removed");
  }
  /** `apply`, with where each line came from and who the lines it made again were. */
  applied(current) {
    return this.swap(current, "removed", "added");
  }
  swap(current, from, to) {
    const lines = current.split("\n");
    const shift = (hunk) => from === "added" ? hunk.after : hunk.before;
    const places = this.changes.map((hunk) => find(lines, hunk, hunk[from], hunk[to], shift(hunk)));
    if (places.some((place, i) => place === null || i > 0 && place <= places[i - 1] + this.changes[i - 1][from].length - 1)) return null;
    const rows = lines.map((line, origin) => ({ line, origin, id: null }));
    for (let i = this.changes.length - 1; i >= 0; i--) {
      const hunk = this.changes[i];
      const ids2 = to === "removed" ? hunk.removedIds : hunk.addedIds;
      rows.splice(places[i], hunk[from].length, ...hunk[to].map((line, k) => ({ line, origin: null, id: ids2?.[k] ?? null })));
    }
    const ids = /* @__PURE__ */ new Map();
    rows.forEach((row, i) => row.id !== null && ids.set(i, row.id));
    return { text: rows.map((row) => row.line).join("\n"), origins: rows.map((row) => row.origin), ids };
  }
};
function find(text, hunk, lines, put, near) {
  const undatedToo = (a, b) => a === b || undated(a) === undated(b);
  return nearest(placesBy(text, hunk, lines, (a, b) => a === b), near) ?? nearest(placesBy(text, hunk, lines, undatedToo), near) ?? nearest(placesUnderCame(text, hunk, lines, put, undatedToo), near);
}
var nearest = (places, near) => places.reduce((best, at) => best === null || Math.abs(at - near) < Math.abs(best - near) ? at : best, null);
var SUBTASK = /^\s+\S/;
function placesUnderCame(text, hunk, lines, put, around) {
  const told = (side) => side.some((line) => line.trim() !== "");
  if (!told(hunk.above) || !told(hunk.below) || SUBTASK.test(lines[0] ?? "") || SUBTASK.test(put[0] ?? "")) return [];
  const ends = placesBy(text, { ...hunk, below: [], atEnd: false }, [], around);
  const tidied = (at) => hunk.below.some((line, i) => text[at + lines.length + i] !== line);
  return placesBy(text, { ...hunk, above: [], atStart: false }, lines, around).filter(
    (at) => tidied(at) && ends.some((end) => end <= at && came(text.slice(end, at)))
  );
}
var DATED = /\s*\S+ \d{4}-\d{2}-\d{2}(?: \d{2}:\d{2}(?:-\d{2}:\d{2})?)?/gu;
var came = (lines) => !SUBTASK.test(lines[0] ?? "") && lines.every((line) => SUBTASK.test(line) || undated(line) !== line);
var undated = (line) => line.replace(DATED, "");
function placesBy(text, hunk, lines, around) {
  const block = [...hunk.above, ...lines, ...hunk.below];
  const own = (i) => i >= hunk.above.length && i < hunk.above.length + lines.length;
  const places = [];
  for (let start3 = 0; start3 + block.length <= text.length; start3++) {
    if (hunk.atStart && start3 !== 0) break;
    if (hunk.atEnd && start3 + block.length !== text.length) continue;
    if (block.every((line, i) => own(i) ? text[start3 + i] === line : around(text[start3 + i], line))) places.push(start3 + hunk.above.length);
  }
  return places;
}
function hunksOf(before, after) {
  const hunks = [];
  for (const [b0, b1, a0, a1] of mergedBlocks(changedBlocks(before, after))) {
    const above = Math.max(0, b0 - CONTEXT);
    const below = Math.min(before.length, b1 + CONTEXT);
    hunks.push({
      before: b0,
      after: a0,
      removed: before.slice(b0, b1),
      added: after.slice(a0, a1),
      above: before.slice(above, b0),
      below: before.slice(b1, below),
      atStart: b0 < CONTEXT,
      atEnd: before.length - b1 < CONTEXT
    });
  }
  return hunks;
}
function mergedBlocks(blocks) {
  const merged = [];
  for (const block of blocks) {
    const last = merged[merged.length - 1];
    if (last && block[0] - last[1] <= 2 * CONTEXT) {
      last[1] = block[1];
      last[3] = block[3];
    } else merged.push([...block]);
  }
  return merged;
}
function changedBlocks(before, after) {
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const b = before.slice(head, before.length - tail);
  const a = after.slice(head, after.length - tail);
  const same3 = sharedLines(b, a);
  const blocks = [];
  let i = 0;
  let j = 0;
  let open = null;
  const close = () => {
    if (open) blocks.push([head + open[0], head + i, head + open[1], head + j]);
    open = null;
  };
  for (const [x, y] of [...same3, [b.length, a.length]]) {
    if (i < x || j < y) {
      open ??= [i, j];
      i = x;
      j = y;
    }
    if (x === b.length && y === a.length) break;
    close();
    i++;
    j++;
  }
  close();
  return blocks;
}
var TABLE_CELLS = 1e6;
function sharedLines(b, a) {
  return (b.length + 1) * (a.length + 1) <= TABLE_CELLS ? tableLines(b, a) : myersLines(b, a);
}
function tableLines(b, a) {
  const width = a.length + 1;
  const common = new Uint16Array((b.length + 1) * width);
  for (let i2 = b.length - 1; i2 >= 0; i2--) {
    for (let j2 = a.length - 1; j2 >= 0; j2--) {
      common[i2 * width + j2] = b[i2] === a[j2] ? common[(i2 + 1) * width + j2 + 1] + 1 : Math.max(common[(i2 + 1) * width + j2], common[i2 * width + j2 + 1]);
    }
  }
  const pairs = [];
  let i = 0;
  let j = 0;
  while (i < b.length || j < a.length) {
    if (i < b.length && j < a.length && b[i] === a[j]) pairs.push([i++, j++]);
    else if (j < a.length && (i === b.length || common[i * width + j + 1] >= common[(i + 1) * width + j])) j++;
    else i++;
  }
  return pairs;
}
function myersLines(b, a) {
  const n = b.length;
  const m = a.length;
  const offset = n + m + 1;
  const v = new Int32Array(2 * offset + 1);
  const trace = [];
  const down = (k, d, at) => k === -d || k !== d && at(k - 1) < at(k + 1);
  let found = n === 0 && m === 0 ? 0 : -1;
  for (let d = 0; found < 0; d++) {
    trace.push(v.slice(offset - d, offset + d + 1));
    for (let k = -d; k <= d; k += 2) {
      let x2 = down(k, d, (i) => v[offset + i]) ? v[offset + k + 1] : v[offset + k - 1] + 1;
      let y2 = x2 - k;
      while (x2 < n && y2 < m && b[x2] === a[y2]) {
        x2++;
        y2++;
      }
      v[offset + k] = x2;
      if (x2 >= n && y2 >= m) {
        found = d;
        break;
      }
    }
  }
  const pairs = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d--) {
    const before = trace[d];
    const at = (k2) => before[k2 + d];
    const k = x - y;
    const prevK = down(k, d, at) ? k + 1 : k - 1;
    const prevX = at(prevK);
    const prevY = prevX - prevK;
    const startX = prevK === k + 1 ? prevX : prevX + 1;
    while (x > startX) pairs.push([--x, --y]);
    x = prevX;
    y = prevY;
  }
  while (x > 0) pairs.push([--x, --y]);
  return pairs.reverse();
}

// core/domain/LineMatch.ts
function matchLines(before, after, alike) {
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const shared = sharedLines(before.slice(head, before.length - tail), after.slice(head, after.length - tail)).map(([b2, a2]) => [b2 + head, a2 + head]);
  const anchors = [...Array.from({ length: head }, (_, i) => [i, i]), ...shared, ...Array.from({ length: tail }, (_, i) => [before.length - tail + i, after.length - tail + i])];
  const pairs = [];
  let b = 0;
  let a = 0;
  for (const anchor of [...anchors, [before.length, after.length]]) {
    pairs.push(...inPlace(b, anchor[0], a, anchor[1], alike));
    if (anchor[0] < before.length) pairs.push(anchor);
    b = anchor[0] + 1;
    a = anchor[1] + 1;
  }
  return pairs;
}
function inPlace(b0, b1, a0, a1, alike) {
  if (b1 - b0 !== a1 - a0 || b1 === b0) return [];
  const pairs = Array.from({ length: b1 - b0 }, (_, k) => [b0 + k, a0 + k]);
  return pairs.every(([x, y]) => alike(x, y)) ? pairs : [];
}

// core/domain/ProjectTree.ts
var PROJECTS_HEADING = "Projects";
var FOLDER_MARK = "🗃️";
var FOLDER_RE = /(?:^|\s)\u{1F5C3}\u{FE0F}?(?=\s|$)/u;
var LINK_RE2 = /(\[\[[^[\]]*\]\])/;
var HEADING_RE = /^##\s+(.*?)\s*$/;
var LIST_END_RE = /^#{1,2}(\s|$)/;
var ITEM_RE = /^([ \t]*)[-*+][ \t]+(.*?)\s*$/;
var NOTE_RE = /^(.*?)\s*\[\[([^[\]]+)\]\]$/;
var DEFAULT_UNIT = "	";
function widthOf(indent) {
  return indent.replace(/\t/g, "  ").length;
}
function treeSpan(lines) {
  const sections = [];
  lines.forEach((line, heading) => {
    if (HEADING_RE.exec(line)?.[1] !== PROJECTS_HEADING) return;
    let end = heading + 1;
    while (end < lines.length && !LIST_END_RE.test(lines[end])) end++;
    const items2 = [];
    let bare2 = true;
    for (let i = heading + 1; i < end; i++) {
      if (ITEM_RE.test(lines[i]) && !isTaskLine(lines[i])) items2.push(i);
      else if (lines[i].trim() !== "") bare2 = false;
    }
    sections.push({ heading, end, items: items2, bare: bare2 });
  });
  if (sections.length === 0) return { heading: null, end: lines.length, items: [], own: [], extra: [], unit: DEFAULT_UNIT };
  const [first, ...extra] = sections;
  const items = sections.flatMap((s) => s.items);
  return { heading: first.heading, end: first.end, items, own: first.items, extra: extra.map(({ heading, end, bare: bare2 }) => ({ heading, end, bare: bare2 })), unit: unitOf(items.map((i) => ITEM_RE.exec(lines[i])[1])) };
}
function unitOf(indents) {
  for (let i = 1; i < indents.length; i++) {
    if (indents[i].length > indents[i - 1].length && indents[i].startsWith(indents[i - 1])) return indents[i].slice(indents[i - 1].length);
  }
  return DEFAULT_UNIT;
}
function readTree(lines) {
  const span = treeSpan(lines);
  const roots = [];
  const known = /* @__PURE__ */ new Map();
  const stack = [];
  for (const i of span.items) {
    const [, indent, body] = ITEM_RE.exec(lines[i]);
    const width = widthOf(indent);
    while (stack.length > 0 && stack[stack.length - 1].width >= width) stack.pop();
    const read = itemOf(body);
    if (read === null) continue;
    const parent = stack[stack.length - 1]?.node ?? null;
    let node = known.get(projectKey(read.name));
    if (!node) {
      node = { name: read.name, note: read.note, folder: read.folder, children: [] };
      known.set(projectKey(read.name), node);
      (parent ? parent.children : roots).push(node);
    } else {
      node.note ??= read.note;
      node.folder ||= read.folder;
    }
    stack.push({ width, node });
  }
  return new ProjectTree(roots.map(frozen));
}
function frozen(node) {
  return { name: node.name, note: node.note, folder: node.folder, children: node.children.map(frozen) };
}
function itemOf(line) {
  const parts = line.split(LINK_RE2);
  const folder = parts.some((part2, i) => i % 2 === 0 && FOLDER_RE.test(part2));
  const body = folder ? parts.map((part2, i) => i % 2 === 0 ? part2.replace(new RegExp(FOLDER_RE.source, "gu"), "") : part2).join("").trim() : line;
  const linked = NOTE_RE.exec(body);
  const name = (linked ? linked[1] : body).trim() || (linked ? projectName(linked[2].split("|")[0]) : "");
  return name === "" ? null : { name, note: linked ? linked[2] : null, folder };
}
function treeLines(tree, unit) {
  const lines = [];
  const write = (nodes, depth) => {
    for (const node of nodes) {
      lines.push(`${unit.repeat(depth)}- ${node.name}${node.folder ? ` ${FOLDER_MARK}` : ""}${node.note === null ? "" : ` [[${node.note}]]`}`);
      write(node.children, depth + 1);
    }
  };
  write(tree.roots, 0);
  return lines;
}
var ProjectTree = class _ProjectTree {
  constructor(roots) {
    this.roots = roots;
  }
  static {
    this.EMPTY = new _ProjectTree([]);
  }
  /** Every project, each before its subprojects, with its path. */
  all() {
    const out = [];
    const walk = (nodes, path) => {
      for (const node of nodes) {
        const own = [...path, node.name];
        out.push({ node, path: own });
        walk(node.children, own);
      }
    };
    walk(this.roots, []);
    return out;
  }
  /** The project of that name (case aside), with its path; null when the tree has none. */
  find(name) {
    const key = projectKey(name);
    return this.all().find((p) => projectKey(p.node.name) === key) ?? null;
  }
  has(name) {
    return this.find(name) !== null;
  }
  /** The tree with each of `names` it lacks as a project of its own, last at the top level. */
  withMissing(names) {
    let tree = this;
    for (const name of names) if (!tree.has(name)) tree = tree.added(name, { parent: null, before: null });
    return tree;
  }
  /** A new project at `place`; a name the tree has, a parent or a `before` it lacks: the tree as it is. */
  added(name, place, note = null) {
    if (this.has(name) || !this.fits(place)) return this;
    return new _ProjectTree(inserted(this.roots, { name, note, folder: false, children: [] }, place));
  }
  /** The project with its subprojects moved to `place`; never into itself or below it. */
  moved(name, place) {
    const found = this.find(name);
    if (!found || !this.fits(place)) return this;
    const into2 = place.parent === null ? null : this.find(place.parent);
    if (into2 && into2.path.some((n) => projectKey(n) === projectKey(found.node.name))) return this;
    if (place.before !== null && projectKey(place.before) === projectKey(found.node.name)) return this;
    const without = removed(this.roots, found.node.name);
    const tree = new _ProjectTree(inserted(without, found.node, place));
    return tree.same(this) ? this : tree;
  }
  /** The project renamed; a blank name, or one another project has, leaves the tree as it is. */
  renamed(from, to) {
    const found = this.find(from);
    const taken2 = this.find(to);
    if (!found || taken2 && taken2.node !== found.node) return this;
    return new _ProjectTree(mapped(this.roots, found.node.name, (node) => ({ ...node, name: to })));
  }
  /** The note attached to a project (its link), or taken off with null. */
  withNote(name, note) {
    const found = this.find(name);
    if (!found || found.node.note === note) return this;
    return new _ProjectTree(mapped(this.roots, found.node.name, (node) => ({ ...node, note })));
  }
  /** The project made a folder, or a project again. */
  withFolder(name, folder) {
    const found = this.find(name);
    if (!found || found.node.folder === folder) return this;
    return new _ProjectTree(mapped(this.roots, found.node.name, (node) => ({ ...node, folder })));
  }
  /** The project gone from the tree, its subprojects lifted a level into its place, in their order. */
  deleted(name) {
    const found = this.find(name);
    if (!found) return this;
    return new _ProjectTree(lifted(this.roots, found.node.name));
  }
  same(other) {
    return treeLines(this, "	").join("\n") === treeLines(other, "	").join("\n");
  }
  /** The place names a parent the tree has and a `before` among that parent's subprojects. */
  fits(place) {
    const siblings = place.parent === null ? this.roots : this.find(place.parent)?.node.children;
    if (!siblings) return false;
    return place.before === null || siblings.some((n) => projectKey(n.name) === projectKey(place.before));
  }
};
function removed(nodes, name) {
  return nodes.filter((n) => n.name !== name).map((n) => ({ ...n, children: removed(n.children, name) }));
}
function lifted(nodes, name) {
  return nodes.flatMap((n) => n.name === name ? n.children : [{ ...n, children: lifted(n.children, name) }]);
}
function inserted(nodes, node, place) {
  if (place.parent === null) return into(nodes, node, place.before);
  return nodes.map((n) => projectKey(n.name) === projectKey(place.parent) ? { ...n, children: into(n.children, node, place.before) } : { ...n, children: inserted(n.children, node, place) });
}
function into(siblings, node, before) {
  const at = before === null ? -1 : siblings.findIndex((n) => projectKey(n.name) === projectKey(before));
  return at < 0 ? [...siblings, node] : [...siblings.slice(0, at), node, ...siblings.slice(at)];
}
function mapped(nodes, name, change2) {
  return nodes.map((n) => n.name === name ? change2(n) : { ...n, children: mapped(n.children, name, change2) });
}

// core/domain/TaskDocument.ts
function ungroupedIndex(groups) {
  for (let i = groups.length - 1; i > 0; i--) if (groups[i].name === null) return i;
  return 0;
}
function linesOfText(text) {
  return text === "" ? [] : text.replace(/\r?\n$/, "").split(/\r?\n/);
}
function eolOf(text) {
  return text.includes("\r\n") && !/(?:^|[^\r])\n/.test(text) ? "\r\n" : "\n";
}
var Mint = class {
  constructor(next) {
    this.next = next;
  }
  rows(lines) {
    return lines.map((line) => ({ line, tag: `t${this.next++}` }));
  }
};
function linesOfRows(rows) {
  return rows.map((row) => row.line);
}
var SECTION_KEYS = ["inbox", "backlog", "now", "soon", "soonNear", "soonFar", "done"];
var LIST_KEYS = ["inbox", "backlog", "now", "soon", "done"];
var PART_KEYS = ["soonNear", "soonFar"];
var LIST_END_RE2 = /^#{1,2}(\s|$)/;
var GROUP_HEADING_RE = /^####\s+(.*?)\s*$/;
var SECTION_HEADING_RE = /^##\s+(.*?)\s*$/;
var PART_HEADING_RE = /^###\s+(.*?)\s*$/;
var INDENT_RE2 = /^[ \t]*/;
var DEFAULT_INDENT_UNIT = "	";
function indentWidth(line) {
  return INDENT_RE2.exec(line)[0].length;
}
function sameTask(a, b) {
  return sameOwnLine(a, b) && sameLines(a.children, b.children);
}
function sameOwnLine(a, b) {
  return a.status === b.status && a.statusChar === b.statusChar && a.text === b.text && a.dueDate === b.dueDate && a.labels.length === b.labels.length && a.labels.every((label, i) => label === b.labels[i]) && (a.repeat?.format() ?? null) === (b.repeat?.format() ?? null) && a.slot?.date === b.slot?.date && a.slot?.start === b.slot?.start && a.slot?.end === b.slot?.end && a.reminder === b.reminder && a.collapsed === b.collapsed && a.decideLater === b.decideLater && sameLines(a.projects, b.projects);
}
function tagNumber(tag) {
  return Number(tag.slice(1));
}
function flatten(entries) {
  return entries.flatMap((entry) => [entry, ...flatten(entry.subtasks)]);
}
function sameLines(a, b) {
  return a.length === b.length && a.every((line, i) => line === b[i]);
}
function contains(entry, other) {
  return entry.section === other.section && entry.index === other.index && entry.path.every((i, k) => other.path[k] === i) && other.path.length >= entry.path.length;
}
function reindented(rows, from, to) {
  if (from === to) return [...rows];
  return rows.map((row) => ({ line: to + row.line.slice(from.length), tag: row.tag }));
}
function holds(moved4, below) {
  const last = moved4.reduce((at, { line }, i) => line.trim() === "" || GROUP_HEADING_RE.test(line) ? i : at, -1);
  const tasks = moved4.slice(last + 1).filter((row) => isTaskLine(row.line));
  return below !== void 0 && below.line.trim() !== "" && tasks.some((row) => indentWidth(row.line) < indentWidth(below.line));
}
var TaskDocument = class _TaskDocument {
  constructor(rows, eol, trailingEol, names, markers, next) {
    this.rows = rows;
    this.eol = eol;
    this.trailingEol = trailingEol;
    this.names = names;
    this.markers = markers;
    this.next = next;
    this.lines = linesOfRows(rows);
    this.sections = this.findSections();
    const entries = /* @__PURE__ */ new Map();
    const spans = /* @__PURE__ */ new Map();
    const groups = /* @__PURE__ */ new Map();
    const blocks = /* @__PURE__ */ new Map();
    for (const [key, section] of this.sections) {
      const listBlocks = this.findBlocks(section);
      const listEntries = [];
      groups.set(key, listBlocks.map((block, index) => this.readGroup(key, block, index, listEntries, spans)));
      entries.set(key, listEntries);
      blocks.set(key, listBlocks);
    }
    this.entries = entries;
    this.spans = spans;
    this.groupLists = groups;
    this.blockLists = blocks;
  }
  /** Each line tagged by its line, `t0` on. */
  static parse(text, sections, markers) {
    const eol = eolOf(text);
    const trailingEol = text.endsWith("\n");
    const lines = linesOfText(text);
    const rows = lines.map((line, i) => ({ line, tag: `t${i}` }));
    return new _TaskDocument(rows, eol, trailingEol, sections, markers, lines.length);
  }
  /** The document with every tag renamed by `ids`; the tags its changes make go on past every new one. */
  retagged(ids) {
    const rows = this.rows.map((row) => {
      const n = tagNumber(row.tag);
      return { line: row.line, tag: ids.known.get(n) ?? `t${ids.next + n}` };
    });
    return new _TaskDocument(rows, this.eol, this.trailingEol, this.names, this.markers, ids.next + this.next);
  }
  /** The headings and the task lines, in file order, each with its tag's number. */
  outline() {
    return this.rows.flatMap((row, line) => {
      const task = isTaskLine(row.line);
      return task || SECTION_HEADING_RE.test(row.line) || PART_HEADING_RE.test(row.line) || GROUP_HEADING_RE.test(row.line) ? [{ line, raw: row.line, task, tag: tagNumber(row.tag) }] : [];
    });
  }
  static empty(all2) {
    return _TaskDocument.parse("", { inbox: "", now: "", soon: "", done: "" }, { dueDate: "", slot: "" }).ensureSections(all2).serialize();
  }
  serialize() {
    return this.lines.join(this.eol) + (this.trailingEol ? this.eol : "");
  }
  /** The projects of `## Projects`, as the file has them: none without the heading. */
  projectTree() {
    return readTree(this.lines);
  }
  /** The file has `## Projects`. */
  hasProjectTree() {
    return treeSpan(this.lines).heading !== null;
  }
  /**
   * The file with `tree` as its `## Projects`: the list's lines in place of the ones it had (where the first stood, else
   * under the heading), every other line where it was; without the heading, the section made right after Inbox (at the
   * file's end without Inbox). The same tree changes nothing.
   */
  withProjectTree(tree) {
    const span = treeSpan(this.lines);
    if (span.heading !== null && span.extra.length === 0 && tree.same(readTree(this.lines))) return this;
    const mint = this.mint();
    const lines = mint.rows(treeLines(tree, span.unit));
    if (span.heading === null) return this.withRows(this.newTreeRows(lines, mint), mint);
    const gone2 = new Set(span.items);
    for (const extra of span.extra) {
      if (!extra.bare) continue;
      for (let i = extra.heading; i < extra.end; i++) gone2.add(i);
    }
    const kept = this.rows.map((row, i) => ({ row, i })).filter(({ i }) => !gone2.has(i));
    const rows = kept.map(({ row }) => row);
    const firstOwn = span.own.length > 0 ? kept.findIndex(({ i }) => i > span.own[0]) : -1;
    let at = span.own.length > 0 ? firstOwn < 0 ? rows.length : firstOwn : kept.findIndex(({ i }) => i === span.heading) + 1;
    if (span.own.length === 0) {
      if (at < rows.length && rows[at].line.trim() === "") at++;
      else rows.splice(at++, 0, ...mint.rows([""]));
    }
    rows.splice(at, 0, ...lines);
    const after = at + lines.length;
    if (span.own.length === 0 && after < rows.length && rows[after].line.trim() !== "") rows.splice(after, 0, ...mint.rows([""]));
    return this.withRows(rows, mint);
  }
  /** The rows with a new `## Projects` holding `lines`, right after Inbox, apart from what is around it by blank lines. */
  newTreeRows(lines, mint) {
    const inbox = this.sections.get("inbox");
    const rows = [...this.rows];
    let at = inbox ? inbox.endLine : rows.length;
    while (at > (inbox?.firstLine ?? 0) && rows[at - 1].line.trim() === "") at--;
    const block = [...at > 0 ? mint.rows([""]) : [], ...mint.rows([`## ${PROJECTS_HEADING}`, ""]), ...lines];
    const rest = rows.slice(at);
    const blankAfter = rest.findIndex((row) => row.line.trim() !== "");
    const tail = blankAfter < 0 ? [] : rest.slice(blankAfter);
    return [...rows.slice(0, at), ...block, ...tail.length > 0 ? mint.rows([""]) : [], ...tail];
  }
  /** Each entry's own line written anew from its task, as the file's format has it now, even where its task reads the same. */
  rewrittenLines(entries, change2 = (task) => task) {
    const rows = [...this.rows];
    let changed4 = false;
    for (const entry of entries) {
      const line = this.spanOf(entry).line;
      const written = formatTaskLine({ indent: entry.indent, bullet: entry.bullet, task: change2(entry.task) }, this.markers);
      if (written === rows[line].line) continue;
      rows[line] = { line: written, tag: rows[line].tag };
      changed4 = true;
    }
    return changed4 ? this.withRows(rows) : this;
  }
  /**
   * The first `### from` under `## Soon` (Soon split or whole) written `### to`, keeping who the line is: a part renamed in
   * the settings, its tasks staying under it. This very document without such a heading or for the same name.
   */
  renamedSoonPart(from, to) {
    const soon = this.sections.get("soon");
    if (!soon || from === to) return this;
    const end = this.sectionEnd(soon.firstLine);
    for (let i = soon.firstLine; i < end; i++) {
      if (PART_HEADING_RE.exec(this.lines[i])?.[1] !== from) continue;
      return this.withRows(this.splice(i, 1, [{ line: `### ${to}`, tag: this.rows[i].tag }]));
    }
    return this;
  }
  /**
   * The first `## from` written `## to`, keeping who the line is: a list renamed in the settings, its tasks staying under
   * it. This very document without such a heading, for the same name, or when the file has a `## to` already.
   */
  renamedList(from, to) {
    const named = (name) => this.lines.findIndex((line2) => SECTION_HEADING_RE.exec(line2)?.[1] === name);
    const line = named(from);
    if (line < 0 || named(to) >= 0) return this;
    return this.withRows(this.splice(line, 1, [{ line: `## ${to}`, tag: this.rows[line].tag }]));
  }
  /** Every heading over the tasks outside any section written `#### to`: its name changed in the settings. */
  renamedUngrouped(to) {
    if (to === this.ungroupedName()) return this;
    const headings = new Set([...this.blockLists.values()].flat().flatMap((block) => block.name === null && block.headingLine !== null ? [block.headingLine] : []));
    if (headings.size === 0) return this;
    return this.withRows(this.rows.map((row, i) => headings.has(i) ? { line: `#### ${to}`, tag: row.tag } : row));
  }
  /**
   * Whether two groups of a list lie in the same part of it: always, but in a whole Soon that keeps the part headings as
   * text, where a heading between the two parts them.
   */
  samePart(section, a, b) {
    const parts = section === "soon" ? this.names.partText ?? [] : [];
    if (parts.length === 0 || a === b) return true;
    const start3 = (index) => this.blockOf(section, index).start;
    return !this.lines.slice(Math.min(start3(a), start3(b)), Math.max(start3(a), start3(b))).some((line) => parts.includes(PART_HEADING_RE.exec(line)?.[1] ?? ""));
  }
  /** Every tag of the label `from` written as `to`, in task lines and their notes alike. */
  renamedLabel(from, to) {
    const tag = this.markers.labelTag ?? "";
    if (from === to) return this;
    const rows = this.rows.map((row) => ({ ...row, line: renamedLabelTags(row.line, tag, from, to) }));
    return rows.some((row, i) => row.line !== this.rows[i].line) ? this.withRows(rows) : this;
  }
  /** Soon is read in its two parts: the names give both. */
  soonSplit() {
    return this.names.soonFar !== void 0 && this.names.soonNear !== void 0;
  }
  /**
   * The lists Soon's tasks lie in: Soon, or with Soon split the tasks above both parts' headings (which belong to the near
   * part, and which the rules move there) and the two parts.
   */
  soonKeys() {
    return this.soonSplit() ? ["soon", "soonNear", "soonFar"] : ["soon"];
  }
  /** Where a task the rules date into Soon goes from `from`: Soon; split, the near part, unless it is in the far one. */
  datedSoon(from = null) {
    return from === "soonFar" && this.soonSplit() ? "soonFar" : this.daySoon();
  }
  /** Where a later day's new tasks lie, and whose sections its column shows: Soon; split, the near part. */
  daySoon() {
    return this.soonSplit() ? "soonNear" : "soon";
  }
  hasSection(section) {
    return this.sections.has(section);
  }
  tasks(section) {
    return this.entries.get(section) ?? [];
  }
  /** The list's groups in file order, the top block first even when empty. Before normalization names may repeat. */
  groups(section) {
    return this.groupLists.get(section) ?? [];
  }
  /** The task or subtask whose tag is `id`, wherever it stands; undefined when none has it. */
  byId(id) {
    return flatten(this.allTasks()).find((entry) => entry.id === id);
  }
  /** The task or subtask at that place, if there is one. */
  find(section, index, path) {
    let entry = this.tasks(section)[index];
    for (const i of path) entry = entry?.subtasks[i];
    return entry;
  }
  /** The line the entry's task stands on, from 0. */
  lineOf(entry) {
    return this.spanOf(entry).line;
  }
  allTasks() {
    return SECTION_KEYS.flatMap((key) => this.tasks(key));
  }
  /** Where the tags of the lines a change makes after this document begin: past every tag it has. */
  nextTag() {
    return this.next;
  }
  /** The tag of each heading and task line, by its line, from 0. */
  outlineTags() {
    return new Map(this.outline().map((o) => [o.line, this.rows[o.line].tag]));
  }
  /**
   * The task a change made since `before`, wherever the rules then moved it: the first one it made, as its tag tells; the
   * rules may make others after it (a repeating task's next copy).
   */
  insertedSince(before) {
    const old = new Set(flatten(before.allTasks()).map((entry) => entry.id));
    const made = flatten(this.allTasks()).filter((entry) => !old.has(entry.id));
    return made.sort((a, b) => tagNumber(a.id) - tagNumber(b.id))[0];
  }
  /** Where each of `moved`, tasks of `before`, stands after a change moved them, by its tag; undefined when it is gone. */
  movedSince(_before, moved4) {
    const all2 = new Map(flatten(this.allTasks()).map((entry) => [entry.id, entry]));
    return moved4.map((entry) => all2.get(entry.id));
  }
  insert(section, position, task) {
    const line = this.insertionLine(section, position);
    const mint = this.mint();
    return this.withRows(this.putAt(this.rows, line, mint.rows(this.linesOf("", "-", task)), mint), mint);
  }
  replace(entry, task) {
    const span = this.spanOf(entry);
    if (sameTask(entry.task, task)) return this;
    const mint = this.mint();
    return this.withRows(this.splice(span.line, span.lineCount, this.rewritten(span, this.linesOf(entry.indent, entry.bullet, task), mint)), mint);
  }
  /**
   * Each entry of this document becomes its task, as `replace` one after another would, in one rewrite. Only the task's
   * own line changes unless its description and subtasks do; those rewritten lines may not hold another change. With
   * `asRead`, the entry as it was read before: a task whose own line says what it said then gets that line back as it was.
   */
  replaceAll(changes) {
    const edits = [];
    const mint = this.mint();
    for (const [entry, task, asRead] of changes) {
      const span = this.spanOf(entry);
      if (sameTask(entry.task, task)) continue;
      const line = asRead && sameOwnLine(asRead.task, task) && asRead.indent === entry.indent && asRead.bullet === entry.bullet ? asRead.raw : formatTaskLine({ indent: entry.indent, bullet: entry.bullet, task }, this.markers);
      const own = sameLines(entry.task.children, task.children);
      edits.push(
        own ? { line: span.line, count: 1, rows: this.rewritten({ line: span.line, lineCount: 1 }, [line], mint) } : { line: span.line, count: span.lineCount, rows: this.rewritten(span, [line, ...task.children], mint) }
      );
    }
    if (edits.length === 0) return this;
    edits.sort((a, b) => b.line - a.line);
    const rows = [...this.rows];
    let below = rows.length;
    for (const edit of edits) {
      if (edit.line + edit.count > below) throw new Error(`Changes overlap at line ${edit.line + 1}`);
      rows.splice(edit.line, edit.count, ...edit.rows);
      below = edit.line;
    }
    return this.withRows(rows, mint);
  }
  /** The last task taken out of a section takes the section away, unless something but blank lines is left under it. */
  removeEntry(entry) {
    const span = this.spanOf(entry);
    return this.leftBy(entry, this.withRows(this.splice(span.line, span.lineCount, [])));
  }
  /**
   * A subtask moved here leaves its task and becomes a task of `section`, with the projects it had through it; `projects`
   * gives it others. The section it leaves empty goes, as with `removeEntry`.
   */
  moveEntry(entry, section, position, projects) {
    const span = this.spanOf(entry);
    const moved4 = this.ownRows(entry, span, "", projects ?? (entry.path.length > 0 ? entry.projects : entry.task.projects));
    const without = this.withRows(this.splice(span.line, span.lineCount, []));
    const target = without.insertionLine(section, this.positionAfterRemoval(entry, section, position));
    const mint = this.mint();
    return this.leftBy(entry, without.withRows(this.putAt(without.rows, target, moved4, mint), mint));
  }
  /** An empty `#### name` before group `before`; `before` equal to the number of groups puts it last. */
  addGroup(section, name, before) {
    if (before < 1) throw new Error("No group goes above the tasks outside any section");
    const mint = this.mint();
    return this.withRows(this.splice(this.groupStartLine(section, before), 0, mint.rows([`#### ${name}`])), mint);
  }
  /**
   * The `moved` tasks of group `index`, with their subtasks and in their order, go under a new `#### name` right after the
   * group's last line that stays; the rest of the group stays as it is, even when nothing is left in it. Nothing to move is `addGroup` after the group.
   */
  splitGroup(section, index, name, moved4) {
    if (moved4.length === 0) return this.addGroup(section, name, index + 1);
    const block = this.blockOf(section, index);
    const spans = moved4.map((entry) => this.spanOf(entry));
    const inMoved = (line) => spans.some((span) => line >= span.line && line < span.line + span.lineCount);
    let at = block.end;
    while (at > block.start && (this.lines[at - 1].trim() === "" || inMoved(at - 1))) at--;
    if (at === block.start) at = Math.min(...spans.map((span) => span.line));
    const rows = moved4.flatMap((entry, i) => reindented(this.rows.slice(spans[i].line, spans[i].line + spans[i].lineCount), entry.indent, ""));
    const kept = this.rows.filter((_, line) => !inMoved(line));
    const mint = this.mint();
    kept.splice(at - spans.filter((span) => span.line < at).reduce((sum, span) => sum + span.lineCount, 0), 0, ...mint.rows([`#### ${name}`]), ...rows);
    return this.withRows(kept, mint);
  }
  /** Group `from` goes before group `before`. The top block moved down gets the heading of the tasks outside any section. */
  moveGroup(section, from, before) {
    if (before < 1) throw new Error("No group goes above the tasks outside any section");
    if (before === from || before === from + 1) return this;
    const block = this.blockOf(section, from);
    const content = this.contentOf(block);
    const mint = this.mint();
    const core = this.rows.slice(block.headingLine ?? content.first, content.last);
    if (block.headingLine === null) core.unshift(...mint.rows([`#### ${this.ungroupedName()}`]));
    const cut = this.cutOf(section, from);
    const apart2 = mint.rows(Array(cut.to - cut.from - (content.last - (block.headingLine ?? content.first))).fill(""));
    const last = before === this.blockLists.get(section).length;
    const moved4 = last ? [...apart2, ...core] : [...core, ...apart2];
    return this.withRows(this.cutAndInsert(cut, this.groupStartLine(section, before), moved4, mint), mint);
  }
  renameGroup(section, index, name) {
    const line = this.blockOf(section, index).headingLine;
    if (line === null) throw new Error("The tasks outside any section have no heading");
    return this.withRows(this.splice(line, 1, [{ line: `#### ${name}`, tag: this.rows[line].tag }]));
  }
  /** What group `from` holds goes to the start or the end of the tasks of group `into`; the heading of `from` goes. */
  mergeGroup(section, from, into2, at) {
    if (from === into2) throw new Error("A group merges into another one");
    const content = this.contentOf(this.blockOf(section, from));
    const moved4 = this.rows.slice(content.first, content.last);
    const mint = this.mint();
    return this.withRows(this.cutAndInsert(this.cutOf(section, from), this.groupInsertionLine(section, into2, at), moved4, mint), mint);
  }
  /** A group with nothing but blank lines goes, its blank lines with it unless they part the list from the next one. */
  deleteGroup(section, index) {
    const group = this.groups(section)[index];
    const block = this.blockOf(section, index);
    if (!group?.blank || block.headingLine === null) throw new Error("Only an empty section is deleted");
    const cut = this.cutOf(section, index);
    return this.withRows(this.splice(cut.from, cut.to - cut.from, []));
  }
  /** Puts the entry with its subtasks among `parent`'s subtasks, right before `before` (one of them) or last. */
  nestEntry(entry, parent, before) {
    if (contains(entry, parent)) throw new Error(`A task cannot go under itself: ${entry.raw}`);
    const span = this.spanOf(entry);
    const target = before ? this.spanOf(before).line : this.endOf(parent);
    const moved4 = this.ownRows(entry, span, this.childIndent(parent, before, entry), []);
    const without = this.splice(span.line, span.lineCount, []);
    without.splice(target > span.line ? target - span.lineCount : target, 0, ...moved4);
    return this.leftBy(entry, this.withRows(without));
  }
  /**
   * The task's description from Markdown, as one block right under its line and before its subtasks, at the indent its
   * description has, else its subtasks'. The same text changes nothing; an empty one, or a lone empty point, takes the description away.
   */
  setDescription(entry, markdown) {
    const lines = markdownLines(markdown);
    if (lines.join("\n") === (descriptionMarkdown(entry) ?? "")) return this;
    const indent = descriptionIndent(entry) ?? this.childIndent(entry);
    const subtasks = entry.subtasks.flatMap((sub) => [sub.raw, ...sub.task.children]);
    return this.replace(entry, { ...entry.task, children: [...lines.map((line) => indent + line), ...subtasks] });
  }
  /**
   * The entry's child lines with every subtask `[ ]` and without its due date, slot (with its reminder kind) and repeat;
   * description lines as they are. Indented as a task of its own's, even for a subtask.
   */
  freshChildren(entry) {
    const first = this.spanOf(entry).line + 1;
    const children = [...entry.task.children];
    const open = (sub) => {
      const task = { ...sub.task, status: "todo", statusChar: STATUS_CHARS.todo, closedOn: null, dueDate: null, slot: null, reminder: DEFAULT_REMINDER, repeat: null };
      children[this.spanOf(sub).line - first] = formatTaskLine({ indent: sub.indent, bullet: sub.bullet, task }, this.markers);
      sub.subtasks.forEach(open);
    };
    entry.subtasks.forEach(open);
    return children.map((line) => line.slice(entry.indent.length));
  }
  /** A new subtask of `parent`, right before its subtask `before` or last. */
  insertUnder(parent, task, before = null) {
    const line = before ? this.spanOf(before).line : this.endOf(parent);
    const mint = this.mint();
    return this.withRows(this.splice(line, 0, mint.rows(this.linesOf(this.childIndent(parent, before), parent.bullet, task))), mint);
  }
  ensureSections(all2) {
    const present2 = new Set(this.headingNames());
    const missing = all2.filter((name) => !present2.has(name));
    if (missing.length === 0) return this.withSoonParts();
    const rows = [...this.rows];
    const mint = this.mint();
    for (const name of missing) {
      if (rows.length > 0 && rows[rows.length - 1].line !== "") rows.push(...mint.rows([""]));
      rows.push(...mint.rows([`## ${name}`]));
    }
    return new _TaskDocument(rows, this.eol, true, this.names, this.markers, mint.next).withSoonParts();
  }
  /** Split, the part headings Soon lacks written at its end, after its last line that is not blank: the near part first. */
  withSoonParts() {
    const soon = this.sections.get("soon");
    if (!this.soonSplit() || !soon) return this;
    const missing = PART_KEYS.filter((key) => !this.sections.has(key)).map((key) => `### ${this.names[key]}`);
    if (missing.length === 0) return this;
    let at = this.sectionEnd(soon.firstLine);
    while (at > soon.firstLine && this.lines[at - 1].trim() === "") at--;
    const mint = this.mint();
    return this.withRows(this.splice(at, 0, mint.rows(missing)), mint);
  }
  /** Under each list's heading one blank line, then what is under it; a heading with nothing below it stays as it is. */
  spacedHeadings() {
    const headings = LIST_KEYS.flatMap((key) => this.sections.get(key)?.headingLine ?? []).sort((a, b) => b - a);
    let rows = null;
    const mint = this.mint();
    for (const heading of headings) {
      const current = rows ?? this.rows;
      let filled = heading + 1;
      while (filled < current.length && current[filled].line.trim() === "") filled++;
      if (filled === current.length || filled === heading + 2 && current[heading + 1].line === "") continue;
      rows ??= [...this.rows];
      rows.splice(heading + 1, filled - heading - 1, ...mint.rows([""]));
    }
    return rows ? this.withRows(rows, mint) : this;
  }
  /**
   * `after`, this document once `entry` was taken from its place (and put elsewhere): without the section it was the
   * last task of, when only blank lines are left under its heading. No section's heading is left to the rules.
   */
  leftBy(entry, after) {
    if (entry.path.length > 0 || entry.group === null) return after;
    const group = this.groups(entry.section).find((g) => g.entries.some((e) => e.index === entry.index));
    const left = group && after.groups(entry.section)[group.index];
    if (!group || !left?.heading || left.name !== group.name || !left.blank) return after;
    return after.deleteGroup(entry.section, left.index);
  }
  /**
   * The entry's lines under another indent, its own line written with `projects` as its projects: a subtask that becomes
   * a task takes the ones it had through its parent, a task put under another one needs none.
   */
  ownRows(entry, span, indent, projects) {
    const rows = reindented(this.rows.slice(span.line, span.line + span.lineCount), entry.indent, indent);
    if (!sameLines(entry.task.projects, projects)) rows[0] = { line: formatTaskLine({ indent, bullet: entry.bullet, task: { ...entry.task, projects } }, this.markers), tag: rows[0].tag };
    return rows;
  }
  /**
   * `lines` in place of the span's: its first line keeps the tag of the span's first, as a rewritten task keeps who it
   * is; the lines under it keep theirs where they stay or are edited in place, a task line for a task line.
   */
  rewritten(span, lines, mint) {
    const old = this.rows.slice(span.line + 1, span.line + span.lineCount);
    const fresh = lines.slice(1);
    const isTask = (line) => parseTaskLine(line, this.markers) !== null;
    const kept = new Map(matchLines(linesOfRows(old), fresh, (b, a) => isTask(old[b].line) === isTask(fresh[a])).map(([b, a]) => [a, old[b].tag]));
    const rows = fresh.map((line, i) => ({ line, tag: kept.get(i) ?? mint.rows([line])[0].tag }));
    return [{ line: lines[0], tag: this.rows[span.line].tag }, ...rows];
  }
  mint() {
    return new Mint(this.next);
  }
  withRows(rows, mint = null) {
    return new _TaskDocument(rows, this.eol, this.trailingEol, this.names, this.markers, mint?.next ?? this.next);
  }
  splice(start3, deleteCount, insert) {
    const rows = [...this.rows];
    rows.splice(start3, deleteCount, ...insert);
    return rows;
  }
  linesOf(indent, bullet, task) {
    return [formatTaskLine({ indent, bullet, task }, this.markers), ...task.children];
  }
  spanOf(entry) {
    const own = this.find(entry.section, entry.index, entry.path);
    const span = own && own.raw === entry.raw ? this.spans.get(own) : void 0;
    if (!span) throw new Error(`Task not found in the document: ${entry.section}[${entry.index}]${entry.path.map((i) => `[${i}]`).join("")} ${entry.raw}`);
    return span;
  }
  endOf(entry) {
    const span = this.spanOf(entry);
    return span.line + span.lineCount;
  }
  /**
   * The indent of a subtask put under `parent` right before its subtask `before`, or last: that one's, or the last one's
   * (`moved`, the one being moved, aside), else one level deeper by the file's own step. Of subtasks indented unevenly
   * the ones lower down are never deeper, so an upper one's indent would put it under the last.
   */
  childIndent(parent, before = null, moved4 = null) {
    const others = parent.subtasks.filter((sub) => sub.id !== moved4?.id);
    return (before ?? others[others.length - 1] ?? parent.subtasks[0])?.indent ?? parent.indent + this.indentUnit();
  }
  indentUnit() {
    const step = (entry) => {
      for (const sub of entry.subtasks) {
        if (sub.indent.startsWith(entry.indent) && sub.indent.length > entry.indent.length) return sub.indent.slice(entry.indent.length);
        const deeper = step(sub);
        if (deeper) return deeper;
      }
      return null;
    };
    for (const entry of this.allTasks()) {
      const unit = step(entry);
      if (unit) return unit;
    }
    return DEFAULT_INDENT_UNIT;
  }
  positionAfterRemoval(entry, section, position) {
    if (typeof position !== "number" || entry.path.length > 0 || section !== entry.section || position <= entry.index) return position;
    return position - 1;
  }
  insertionLine(section, position) {
    const s = this.sections.get(section);
    if (!s) throw new Error(`Section missing: ${this.names[section]}`);
    if (typeof position === "number") {
      const tasks = this.tasks(section);
      if (tasks.length === 0) return s.firstLine;
      if (position >= tasks.length) return this.lineAfter(tasks[tasks.length - 1]);
      return this.spans.get(tasks[Math.max(0, position)]).line;
    }
    const groups = this.groups(section);
    const index = typeof position === "object" ? position.endOf : ungroupedIndex(groups);
    const group = groups[index];
    if (!group) throw new Error(`Group missing: ${this.names[section]}[${index}]`);
    if (group.entries.length === 0) return this.emptyBlockLine(section, index);
    if (position === "start") return this.spans.get(group.entries[0]).line;
    return this.lineAfter(group.entries[group.entries.length - 1]);
  }
  groupInsertionLine(section, index, at) {
    const group = this.groups(section)[index];
    if (!group) throw new Error(`Group missing: ${this.names[section]}[${index}]`);
    if (group.entries.length === 0) return this.emptyBlockLine(section, index);
    return at === "start" ? this.spans.get(group.entries[0]).line : this.lineAfter(group.entries[group.entries.length - 1]);
  }
  /**
   * Where a task goes in a block without tasks: right under its heading. The top block's blank lines stay under the
   * list's heading when a `####` follows, and part the list from the next one when it is the last.
   */
  emptyBlockLine(section, index) {
    const block = this.blockOf(section, index);
    const last = index === this.blockLists.get(section).length - 1;
    return block.headingLine === null && !last ? this.firstFilled(block) : block.start;
  }
  /** Where group `index` begins; the number of groups: after the list's last filled line. */
  groupStartLine(section, index) {
    const blocks = this.blockLists.get(section);
    if (!blocks) throw new Error(`Section missing: ${this.names[section]}`);
    if (index < blocks.length) return blocks[index].headingLine ?? blocks[index].start;
    const list = this.sections.get(section);
    let line = list.endLine;
    while (line > list.firstLine && this.lines[line - 1].trim() === "") line--;
    return line;
  }
  blockOf(section, index) {
    const block = this.blockLists.get(section)?.[index];
    if (!block) throw new Error(`Group missing: ${this.names[section]}[${index}]`);
    return block;
  }
  /** A block's filled lines under its heading, from the first to past the last; empty, at its start, when all are blank. */
  contentOf(block) {
    const first = this.firstFilled(block);
    if (first === block.end) return { first: block.start, last: block.start };
    return { first, last: this.lastFilled(block) };
  }
  /**
   * The lines a block takes with it when it leaves: its heading, its lines and the blank lines under them. The last
   * block of a list leaves its blank lines to part the list from the next one and takes those above it instead, so
   * a block cut anywhere leaves the blank lines around it as they were.
   */
  cutOf(section, index) {
    const block = this.blockOf(section, index);
    const content = this.contentOf(block);
    const start3 = block.headingLine ?? content.first;
    if (index < this.blockLists.get(section).length - 1) return { from: start3, to: block.end };
    let from = start3;
    const top = this.sections.get(section).firstLine;
    while (from > top && this.lines[from - 1].trim() === "") from--;
    return { from, to: Math.max(start3, content.last) };
  }
  /** Removes the cut and puts `moved` in at `target`, a line of the document before the cut. */
  cutAndInsert(cut, target, moved4, mint) {
    const size = cut.to - cut.from;
    return this.putAt(this.splice(cut.from, size, []), target >= cut.to ? target - size : Math.min(target, cut.from), moved4, mint);
  }
  /**
   * `rows` with `moved`, whole tasks of a list, put in at `at`. A task left indented with no task above it (its own was
   * erased by hand) is a task of the list: a blank line keeps it from becoming a subtask of the one put above it, and one
   * put under another task from becoming that one's.
   */
  putAt(rows, at, moved4, mint) {
    let block = 0;
    for (let i = 0; i < at; i++) if (rows[i].line.trim() === "" || LIST_END_RE2.test(rows[i].line)) block = i + 1;
    const above = holds(rows.slice(block, at), moved4[0]) ? mint.rows([""]) : [];
    const below = holds(moved4, rows[at]) ? mint.rows([""]) : [];
    return [...rows.slice(0, at), ...above, ...moved4, ...below, ...rows.slice(at)];
  }
  /** The first line under the block's heading that is not blank; its end when there is none. */
  firstFilled(block) {
    let line = block.start;
    while (line < block.end && this.lines[line].trim() === "") line++;
    return line;
  }
  /** Past the block's last line that is not blank: the blank lines after it stay where they are. */
  lastFilled(block) {
    let line = block.end;
    while (line > block.start && this.lines[line - 1].trim() === "") line--;
    return line;
  }
  ungroupedName() {
    if (this.names.ungrouped === void 0) throw new Error("No name for the tasks outside any section");
    return this.names.ungrouped;
  }
  lineAfter(entry) {
    const span = this.spans.get(entry);
    return span.line + span.lineCount;
  }
  headingNames() {
    const names = [];
    for (const line of this.lines) {
      const m = SECTION_HEADING_RE.exec(line);
      if (m) names.push(m[1]);
    }
    return names;
  }
  findSections() {
    const found = /* @__PURE__ */ new Map();
    this.lines.forEach((line, i) => {
      const m = SECTION_HEADING_RE.exec(line);
      if (!m) return;
      const key = LIST_KEYS.find((k) => this.names[k] === m[1] && !found.has(k));
      if (key) found.set(key, { headingLine: i, firstLine: i + 1, endLine: this.sectionEnd(i + 1) });
    });
    const soon = found.get("soon");
    if (soon && this.soonSplit()) this.findParts(soon, found);
    return found;
  }
  /**
   * Soon's parts: the first `###` of each part's name under Soon, up to the other one's or Soon's end. Soon itself keeps
   * the lines above both. Any other `###` is a line of text in the part above it.
   */
  findParts(soon, found) {
    const parts = [];
    for (let i = soon.firstLine; i < soon.endLine; i++) {
      const m = PART_HEADING_RE.exec(this.lines[i]);
      const key = m && PART_KEYS.find((k) => this.names[k] === m[1] && !parts.some((p) => p.key === k));
      if (key) parts.push({ key, line: i });
    }
    if (parts.length === 0) return;
    parts.forEach((part2, i) => found.set(part2.key, { headingLine: part2.line, firstLine: part2.line + 1, endLine: parts[i + 1]?.line ?? soon.endLine }));
    found.set("soon", { ...soon, endLine: parts[0].line });
  }
  sectionEnd(from) {
    for (let i = from; i < this.lines.length; i++) {
      if (LIST_END_RE2.test(this.lines[i])) return i;
    }
    return this.lines.length;
  }
  findBlocks(section) {
    const blocks = [];
    let name = null;
    let headingLine = null;
    let start3 = section.firstLine;
    for (let i = section.firstLine; i <= section.endLine; i++) {
      const m = i < section.endLine ? GROUP_HEADING_RE.exec(this.lines[i]) : null;
      if (!m && i < section.endLine) continue;
      blocks.push({ name, headingLine, start: start3, end: i });
      if (!m) break;
      name = m[1] === this.names.ungrouped ? null : m[1];
      headingLine = i;
      start3 = i + 1;
    }
    return blocks;
  }
  /** A block's tasks, numbered on from the tasks of the blocks above it in `entries`. */
  readGroup(key, block, index, entries, spans) {
    const blank = this.lines.slice(block.start, block.end).every((line) => line.trim() === "");
    const own = this.readLevel(key, block.start, block.end, null, block.name, entries.length, spans, null);
    entries.push(...own);
    return { index, name: block.name, heading: block.headingLine !== null, id: block.headingLine === null ? null : this.rows[block.headingLine].tag, entries: own, blank };
  }
  /** The task lines from `from` to `end` that no task line above them in that range holds, each with its own subtasks. */
  readLevel(section, from, end, parent, group, firstIndex, spans, parentProjects) {
    const entries = [];
    let i = from;
    while (i < end) {
      const raw = this.lines[i];
      const parsed = parseTaskLine(raw, this.markers);
      if (!parsed) {
        i++;
        continue;
      }
      const children = this.childrenOf(i, end, parsed.indent.length);
      const place = parent ? { index: parent.index, path: [...parent.path, entries.length] } : { index: firstIndex + entries.length, path: [] };
      const projects = parent ? parentProjects ?? [] : parsed.task.projects;
      const subtasks = this.readLevel(section, i + 1, i + 1 + children.length, place, group, 0, spans, projects);
      const entry = { id: this.rows[i].tag, section, ...place, raw, indent: parsed.indent, bullet: parsed.bullet, task: { ...parsed.task, children }, group, projects, subtasks };
      entries.push(entry);
      spans.set(entry, { line: i, lineCount: 1 + children.length });
      i += 1 + children.length;
    }
    return entries;
  }
  childrenOf(taskLine, endLine, indent) {
    const children = [];
    for (let i = taskLine + 1; i < endLine; i++) {
      const line = this.lines[i];
      if (line.trim() === "" || indentWidth(line) <= indent) break;
      children.push(line);
    }
    return children;
  }
};

// core/domain/wholeTask.ts
function wholeTaskOf(doc, entry) {
  return entry.path.length === 0 ? entry : doc.find(entry.section, entry.index, []);
}
function keepsRepeat(entry) {
  return entry.path.length === 0;
}
function keepsDecideLater(entry) {
  const { task, path, group } = entry;
  return path.length === 0 && group === null && isOpen(task.status) && task.dueDate !== null && task.slot === null && task.repeat === null;
}
function canDecideLater(whole2) {
  return isOpen(whole2.task.status) && whole2.task.repeat === null;
}
function taken(entry) {
  const repeat = entry.task.repeat !== null && !keepsRepeat(entry);
  const decideLater2 = entry.task.decideLater !== null && !keepsDecideLater(entry);
  return repeat || decideLater2 ? { ...repeat && { repeat: null }, ...decideLater2 && { decideLater: null } } : null;
}
function wholeTaskFieldsOnly(doc) {
  const changes = flatten(doc.allTasks()).flatMap((entry) => {
    const fields = taken(entry);
    return fields ? [[entry, { ...entry.task, ...fields }]] : [];
  });
  return changes.length === 0 ? doc : doc.replaceAll(changes);
}

// core/domain/queries.ts
function slottedOnDate(entry, date, boundary) {
  return entry.task.slot !== null && boundary.dayOfSlot(entry.task.slot) === date;
}
function listed(doc) {
  return [...doc.tasks("now"), ...doc.soonKeys().flatMap((key) => doc.tasks(key))];
}
function dayList(doc, date, today, boundary = DayBoundary.MIDNIGHT) {
  const shown3 = (e) => date === today ? e.section === "now" || e.task.dueDate === date : e.task.dueDate === date;
  return listed(doc).filter((e) => shown3(e) && !slottedOnDate(e, date, boundary));
}
function slottedOn(doc, date, boundary = DayBoundary.MIDNIGHT) {
  const start3 = (e) => boundary.spanOf(e.task.slot, date).start;
  return listed(doc).filter((e) => slottedOnDate(e, date, boundary)).sort((a, b) => start3(a) - start3(b));
}
function openSlotted(doc) {
  return listed(doc).filter((e) => e.task.slot !== null && isOpen(e.task.status));
}
function soonWithoutDate(doc, list = "soon") {
  const own = doc.tasks(list);
  const above = list === "soonNear" ? doc.tasks("soon") : [];
  return [...above, ...own].filter((e) => e.task.dueDate === null && e.task.slot === null);
}
function inboxList(doc) {
  return doc.tasks("inbox");
}
function backlogList(doc) {
  return doc.tasks("backlog");
}
function repeatable(entry) {
  return isOpen(entry.task.status) && keepsRepeat(entry);
}
function columnList(column, today, soon = "soon") {
  if (column.kind !== "day") return column.kind;
  const day = dayColumn(column.date, today, soon);
  return day.sections ? day.list : null;
}
function columnGroups(doc, column, today, boundary = DayBoundary.MIDNIGHT) {
  const list = columnList(column, today, doc.daySoon());
  if (list === null) return [];
  const all2 = column.kind === "day" ? dayList(doc, column.date, today, boundary) : column.kind === "soon" || column.kind === "soonFar" || column.kind === "soonNear" ? soonWithoutDate(doc, column.kind) : doc.tasks(list);
  const shown3 = all2.filter((e) => e.task.decideLater === null);
  const groups = doc.groups(list);
  const ungrouped = ungroupedIndex(groups);
  const others = shown3.filter((e) => e.section !== list);
  const own = groups.map((g) => ({ list, index: g.index, name: g.name, entries: [...others.filter((e) => g.index === ungrouped ? e.group === null : e.group === g.name), ...shown3.filter((e) => e.section === list && g.entries.includes(e))] })).filter((g, i) => g.entries.length > 0 || groups[i].heading && g.name !== null && groups[i].entries.length === 0);
  const lacked = [...new Set(others.map((e) => e.group))].filter((name) => name !== null && !groups.some((g) => g.name === name));
  return [...own, ...lacked.map((name) => ({ list, index: -1, name, entries: others.filter((e) => e.group === name) }))];
}

// core/domain/NextStep.ts
function nextStep(entry) {
  let step = null;
  for (let at = entry; ; ) {
    const open = at.subtasks.find((sub) => isOpen(sub.task.status));
    if (!open) return step;
    step = at = open;
  }
}

// core/domain/ProjectWrites.ts
var LEGACY_RESULT_MARK = "🎯";
function taskProjects(doc) {
  return uniqueNames(doc.allTasks().flatMap((entry) => entry.task.projects));
}
function withTasksInTree(doc) {
  const named = taskProjects(doc);
  if (named.length === 0) return doc;
  const tree = doc.projectTree();
  const full = tree.withMissing(named);
  return doc.hasProjectTree() && full === tree ? doc : doc.withProjectTree(full);
}
function notesOfOldFields(doc, notes, resultMark) {
  const named = new Set(oldLines(doc, resultMark).flatMap((entry) => [...entry.raw.matchAll(OLD_LINK_RE)].map((m) => projectKey(projectName(m[1])))));
  const linked = new Set(doc.projectTree().all().flatMap((p) => p.node.note === null ? [] : [projectKey(projectName(p.node.note.split("|")[0].split("#")[0]))]));
  return notes.filter((note) => named.has(projectKey(note.name)) && !linked.has(projectKey(projectName(note.link))));
}
function attachedAny(doc) {
  return doc.hasProjectTree() && doc.projectTree().all().some((p) => p.node.note !== null);
}
var OLD_LINK_RE = /(?:^|\s)\u{1F5C2}\u{FE0F}?\s+\[\[([^[\]|#]+)/gu;
var OLD_FIELD_RE = /(?:^|\s)\u{1F5C2}\u{FE0F}?\s+\[\[/u;
function oldLines(doc, resultMark) {
  return flatten(doc.allTasks()).filter((entry) => OLD_FIELD_RE.test(entry.raw) || startsWithMark(entry.task.text, resultMark));
}
function awaitsMove(doc, notes, resultMark = LEGACY_RESULT_MARK) {
  if (oldLines(doc, resultMark).length > 0) return true;
  return !doc.hasProjectTree() && (notes.length > 0 || taskProjects(doc).length > 0);
}
function movedToProjects(doc, given, resultMark = LEGACY_RESULT_MARK) {
  const notes = attachedAny(doc) ? notesOfOldFields(doc, given, resultMark) : given;
  const byName2 = [...notes].sort((a, b) => projectKey(a.name) < projectKey(b.name) ? -1 : projectKey(a.name) > projectKey(b.name) ? 1 : 0);
  let tree = doc.projectTree();
  for (const note of byName2) {
    const found = tree.find(note.name);
    tree = found ? found.node.note === null ? tree.withNote(found.node.name, note.link) : tree : tree.added(note.name, { parent: null, before: null }, note.link);
  }
  tree = tree.withMissing(taskProjects(doc));
  const rewritten2 = doc.rewrittenLines(oldLines(doc, resultMark), (task) => {
    if (!startsWithMark(task.text, resultMark)) return task;
    return { ...task, text: task.text.slice(resultMark.length).trimStart() };
  });
  return rewritten2.withProjectTree(tree);
}
function startsWithMark(text, mark) {
  return mark !== "" && text.startsWith(`${mark} `) && text.slice(mark.length).trim() !== "";
}
function renameProject(doc, from, to) {
  const tree = doc.projectTree().withMissing(taskProjects(doc));
  const renamed2 = tree.renamed(from, to);
  if (renamed2 === tree) return doc;
  const key = projectKey(from);
  const named = flatten(doc.allTasks()).filter((entry) => entry.task.projects.some((p) => projectKey(p) === key));
  const rewritten2 = doc.replaceAll(named.map((entry) => [entry, { ...entry.task, projects: uniqueNames(entry.task.projects.map((p) => projectKey(p) === key ? to : p)) }]));
  return rewritten2.withProjectTree(renamed2);
}
function deleteProject(doc, name) {
  const tree = doc.projectTree().withMissing(taskProjects(doc));
  const deleted = tree.deleted(name);
  if (deleted === tree) return doc;
  const key = projectKey(name);
  const named = flatten(doc.allTasks()).filter((entry) => entry.task.projects.some((p) => projectKey(p) === key));
  const rewritten2 = doc.replaceAll(named.map((entry) => [entry, { ...entry.task, projects: entry.task.projects.filter((p) => projectKey(p) !== key) }]));
  return rewritten2.withProjectTree(deleted);
}
function addProject(doc, name, place) {
  const tree = doc.projectTree().withMissing(taskProjects(doc));
  const added = tree.added(name, place);
  return added === tree ? doc : doc.withProjectTree(added);
}
function moveProject(doc, name, place) {
  const tree = doc.projectTree().withMissing(taskProjects(doc));
  const moved4 = tree.moved(name, place);
  return moved4 === tree ? doc : doc.withProjectTree(moved4);
}
function hasOwnTasks(doc, name) {
  const key = projectKey(name);
  return doc.allTasks().some((entry) => entry.task.projects.some((p) => projectKey(p) === key));
}
function isFolder(doc, name) {
  return name !== null && (doc.projectTree().find(name)?.node.folder ?? false);
}
function setProjectFolder(doc, name, folder) {
  if (folder && hasOwnTasks(doc, name)) return doc;
  const tree = doc.projectTree().withMissing(taskProjects(doc));
  const changed4 = tree.withFolder(name, folder);
  return changed4 === tree ? doc : doc.withProjectTree(changed4);
}
function setProjectNote(doc, name, note) {
  const tree = doc.projectTree().withMissing(taskProjects(doc));
  const changed4 = tree.withNote(name, note);
  return changed4 === tree ? doc : doc.withProjectTree(changed4);
}
function swappedProjects(projects, from, to) {
  if (from !== null && to !== null && projectKey(from) === projectKey(to)) return projects;
  const at = from === null ? -1 : projects.findIndex((p) => projectKey(p) === projectKey(from));
  const has2 = to !== null && projects.some((p) => projectKey(p) === projectKey(to));
  if (at < 0) return uniqueNames(to === null || has2 ? projects : [...projects, to]);
  const swapped = projects.flatMap((p, i) => i !== at ? [p] : to === null || has2 ? [] : [to]);
  return uniqueNames(swapped);
}

// core/domain/TaskTitle.ts
var LINE_BREAK = /\s*(?:\r\n|[\n\r\u2028\u2029])\s*/gu;
function oneLine2(text) {
  return text.replace(LINE_BREAK, " ");
}
var LINE_MARKERS = /^(?:(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?|\[.\]\s+|#{1,6}\s+|>\s*)+/u;
function taskTitle(text) {
  return oneLine2(text).trim().replace(LINE_MARKERS, "").trim();
}

// core/domain/operations.ts
var HOUR_MINUTES3 = 60;
var MINUTE_MS = 6e4;
function newTask(text, patch2 = {}) {
  return { status: "todo", statusChar: STATUS_CHARS.todo, text: taskTitle(text), dueDate: null, slot: null, reminder: DEFAULT_REMINDER, repeat: null, labels: [], projects: [], collapsed: false, decideLater: null, closedOn: null, children: [], ...patch2 };
}
function dayOf(task, boundary) {
  return task.dueDate ?? (task.slot ? boundary.dayOfSlot(task.slot) : null);
}
function isUndated(section) {
  return section === "inbox" || section === "backlog";
}
function listSection(doc, date, today) {
  return date === today ? "now" : doc.datedSoon();
}
function patch(doc, entry, changes) {
  return doc.replace(entry, { ...entry.task, ...changes });
}
function sameEntryIn(doc, entry) {
  return doc.find(entry.section, entry.index, entry.path);
}
function samePlace2(a, b) {
  return a.section === b.section && a.index === b.index && a.path.length === b.path.length && a.path.every((i, k) => b.path[k] === i);
}
function leavingItsTask(operation) {
  return (doc, entry, ...rest) => {
    if (entry.path.length === 0) return operation(doc, entry, ...rest);
    if (!isOpen(entry.task.status)) return doc;
    const moved4 = doc.moveEntry(entry, entry.section, "end");
    const ungrouped = moved4.groups(entry.section)[ungroupedIndex(moved4.groups(entry.section))].entries;
    return operation(moved4, ungrouped[ungrouped.length - 1], ...rest);
  };
}
function placing(operation) {
  return (doc, entry, ...rest) => {
    if (entry.task.decideLater === null) return operation(doc, entry, ...rest);
    const plain2 = patch(doc, entry, { decideLater: null });
    return operation(plain2, sameEntryIn(plain2, entry), ...rest);
  };
}
function moveInto(doc, entry, section, index, today) {
  if (section !== "now" || entry.task.dueDate === today) return doc.moveEntry(entry, section, index);
  const dated = patch(doc, entry, { dueDate: today });
  return dated.moveEntry(sameEntryIn(dated, entry), section, index);
}
function createInList(doc, date, today, text) {
  return doc.insert(listSection(doc, date, today), "end", newTask(text, { dueDate: date }));
}
function createInSoon(doc, text) {
  return doc.insert(doc.datedSoon(), "end", newTask(text));
}
function createInSlot(doc, slot, text, marks, today, boundary) {
  const clamped = boundary.clamp(slot, MIN_SLOT_MINUTES);
  return doc.insert(listSection(doc, boundary.dayOfSlot(clamped), today), "end", newTask(text, { slot: clamped, ...marks }));
}
function createAtTime(doc, date, today, start3, text, boundary = DayBoundary.MIDNIGHT) {
  return createInSlot(doc, { date, start: start3, end: null }, text, { labels: [] }, today, boundary);
}
function setStatus(doc, entry, status, today) {
  const written = withStatus(doc, entry, status, today);
  const leaves = entry.section === "done" && entry.path.length === 0 && isOpen(status);
  return leaves ? written.moveEntry(sameEntryIn(written, entry), "inbox", "end") : written;
}
function withStatus(doc, entry, status, today) {
  return patch(doc, entry, { status, statusChar: STATUS_CHARS[status], closedOn: closedOnFor(entry.task, status, today) });
}
function pickStatus(doc, entry, status, today) {
  return setStatus(doc, entry, !isOpen(status) && entry.task.status === status ? "todo" : status, today);
}
function anchoredRepeat(rule, date) {
  return Repeat.of(Repeat.anchored(rule, date));
}
function setRepeat(doc, entry, rule, today, boundary = DayBoundary.MIDNIGHT) {
  const whole2 = wholeTaskOf(doc, entry);
  return rule === null ? patch(doc, whole2, { repeat: null }) : repeatBy(doc, whole2, rule, today, boundary);
}
var repeatBy = placing((doc, entry, rule, today, boundary) => doc.replace(entry, repeated(entry.task, rule, today, boundary)));
function repeated(task, rule, today, boundary) {
  if (rule === null) return { ...task, repeat: null };
  const day = dayOf(task, boundary);
  if (day !== null) return { ...task, repeat: anchoredRepeat(rule, day) };
  const first = rule.kind === "schedule" ? Repeat.of({ ...rule, every: 1, from: null }).first(today) : null;
  if (first === null) return { ...task, repeat: Repeat.of(rule) };
  return { ...task, repeat: anchoredRepeat(rule, first), dueDate: first };
}
function withRepeat(task, rule, today, boundary) {
  return rule ? repeated(task, rule, today, boundary) : task;
}
function withDraftRepeat(task, draft, today, boundary) {
  return draft.repeat === void 0 ? task : repeated(task, draft.repeat, today, boundary);
}
function stop(doc, entry, today) {
  return patch(doc, entry, { repeat: null, status: "done", statusChar: STATUS_CHARS.done, closedOn: closedOnFor(entry.task, "done", today) });
}
function decideLater(doc, entry, { date, interval }) {
  const deferred = patch(doc, entry, { dueDate: date, slot: null, reminder: DEFAULT_REMINDER, decideLater: interval });
  return deferred.moveEntry(sameEntryIn(deferred, entry), deferred.datedSoon(), "end");
}
function dueOn(doc, entry, date) {
  return patch(doc, entry, { dueDate: date });
}
function setLabels(doc, entry, labels) {
  return patch(doc, entry, { labels });
}
function setProjects(doc, entry, projects) {
  if (entry.path.length > 0) return doc;
  return patch(doc, entry, { projects: uniqueNames(projects) });
}
function withProject(projects, name, on) {
  const others = projects.filter((p) => projectKey(p) !== projectKey(name));
  return on ? [...others, ...namesProject(projects, name) ? [projects.find((p) => projectKey(p) === projectKey(name))] : [name]] : others;
}
function setReminder(doc, entry, reminder) {
  return patch(doc, entry, { reminder });
}
function rename(doc, entry, text) {
  return patch(doc, entry, typed(text, entry.task.labels));
}
function toggleDone(doc, entry, today) {
  return setStatus(doc, entry, isOpen(entry.task.status) ? "done" : "todo", today);
}
function setDescription(doc, entry, markdown) {
  return doc.setDescription(entry, markdown);
}
function editDescription(doc, entry, edit) {
  const markdown = descriptionMarkdown(entry);
  const edited2 = editedDescription(markdown, edit);
  return edited2 === markdown ? doc : doc.setDescription(entry, edited2 ?? "");
}
function remove(doc, entry) {
  return doc.removeEntry(entry);
}
function putBefore(doc, entry, before, date, today) {
  if (before === null) return moveInto(doc, entry, listSection(doc, date, today), "end", today);
  if (samePlace2(before, entry)) return doc;
  return moveInto(doc, entry, before.section, before.index, today);
}
function hasOpenSubtask(entry) {
  return entry.subtasks.some((sub) => isOpen(sub.task.status));
}
function setCollapsed(doc, entry, collapsed) {
  if (collapsed && !hasOpenSubtask(entry)) return doc;
  return patch(doc, entry, { collapsed });
}
function unfoldAbove(doc, entry) {
  const folded2 = entry.path.map((_, depth) => doc.find(entry.section, entry.index, entry.path.slice(0, depth))).filter((above) => above.task.collapsed);
  return doc.replaceAll(folded2.map((above) => [above, { ...above.task, collapsed: false }]));
}
function intoUnfolded(doc, parent, operation) {
  if (!parent.task.collapsed) return operation(doc, (entry) => entry);
  const opened = patch(doc, parent, { collapsed: false });
  return operation(opened, (entry) => sameEntryIn(opened, entry));
}
function putUnder(doc, entry, parent, before) {
  if (before && samePlace2(before, entry)) return doc;
  const once = patch(doc, entry, { repeat: null });
  const now = (e) => sameEntryIn(once, e);
  return intoUnfolded(once, now(parent), (d, same3) => d.nestEntry(same3(now(entry)), same3(now(parent)), before && same3(now(before))));
}
function subtaskDueDate(placement, inherited, today) {
  if (samePlacement(placement, inherited)) return null;
  if (placement.kind === "now") return today;
  return placement.kind === "date" ? placement.date : null;
}
function createSubtask(doc, parent, draft, today, boundary = DayBoundary.MIDNIGHT) {
  const dueDate = subtaskDueDate(draft.placement, placementOfEntry(parent, today, boundary), today);
  const { text, ...marks } = typed(draft.text, draft.labels ?? []);
  const task = newTask(text, { dueDate, ...marks });
  return intoUnfolded(doc, parent, (d, same3) => d.insertUnder(same3(parent), task));
}
function firstStep(doc, entry, typedText) {
  const { text, ...marks } = typed(typedText, []);
  const inserted2 = doc.insertUnder(entry, newTask(text, marks), entry.subtasks[0] ?? null);
  const task = sameEntryIn(inserted2, entry);
  return patch(inserted2, task, { collapsed: true });
}
function addSubtasks(doc, entry, texts, today) {
  let d = doc;
  for (const text of texts) d = createSubtask(d, sameEntryIn(d, entry), { text, placement: { kind: "inbox" } }, today);
  return entry.task.collapsed && d !== doc ? setCollapsed(d, sameEntryIn(d, entry), true) : d;
}
function stepSubtask(doc, entry, typedText) {
  const step = entry.task.collapsed ? nextStep(entry) : null;
  if (!step) return doc;
  const { text, ...marks } = typed(typedText, []);
  return doc.insertUnder(step, newTask(text, marks));
}
function placeOnTimeline(doc, entry, slot, today, boundary = DayBoundary.MIDNIGHT) {
  const clamped = boundary.clamp(slot, MIN_SLOT_MINUTES);
  if (boundary.dayOfSlot(clamped) === today || entry.section !== "now") return patch(doc, entry, { slot: clamped });
  const slotted2 = patch(doc, entry, { slot: clamped, dueDate: entry.task.dueDate === today ? null : entry.task.dueDate });
  return slotted2.moveEntry(sameEntryIn(slotted2, entry), doc.datedSoon(), "end");
}
function clearSlot(doc, entry) {
  return patch(doc, entry, { slot: null });
}
function snoozedSlot(slot, now, minutes) {
  const at = new Date(now.getTime() + minutes * MINUTE_MS);
  const start3 = at.getHours() * HOUR_MINUTES3 + at.getMinutes();
  return { date: localDateOf(at), start: start3, end: slot.end === null ? null : start3 + (slot.end - slot.start) };
}
function toList(doc, entry, date, today) {
  return date === today ? moveInto(doc, entry, "now", "end", today) : dueOn(doc, entry, date);
}
function placementOfTask(section, task, today, boundary) {
  const day = task.slot ? boundary.dayOfSlot(task.slot) : task.dueDate;
  if (day !== null) return placementOfDay(day, today);
  return section === "inbox" || section === "backlog" || isSoon(section) ? { kind: section } : { kind: "now" };
}
function placementOfEntry(entry, today, boundary = DayBoundary.MIDNIGHT) {
  return placementOfTask(entry.section, entry.task, today, boundary);
}
function samePlacement(a, b) {
  return a.kind === b.kind && (a.kind !== "date" || b.kind !== "date" || a.date === b.date);
}
function placementTarget(doc, placement, today, from) {
  switch (placement.kind) {
    case "inbox":
    case "backlog":
      return { section: placement.kind, dueDate: null };
    case "soon":
      return { section: doc.datedSoon(), dueDate: null };
    case "soonFar":
    case "soonNear":
      return { section: doc.soonSplit() ? placement.kind : "soon", dueDate: null };
    case "now":
      return { section: "now", dueDate: today };
    case "date":
      return { section: placement.date <= today ? "now" : doc.datedSoon(from), dueDate: placement.date };
  }
}
function placeTask(doc, entry, draft, today, slot, boundary = DayBoundary.MIDNIGHT) {
  const { section, dueDate } = placementTarget(doc, draft.placement, today, entry?.section ?? null);
  const unsorted = isUndated(section);
  if (entry === null) {
    const { text, ...marks } = typed(draft.text, draft.labels ?? []);
    return doc.insert(section, "end", withDraftRepeat(newTask(text, { dueDate, slot: unsorted ? null : slot ?? null, ...marks, projects: draftProjects(doc, draft, []) ?? [] }), draft, today, boundary));
  }
  if (entry.path.length > 0) return placeSubtask(doc, entry, draft, today, boundary);
  const same3 = samePlacement(placementOfEntry(entry, today, boundary), draft.placement);
  return (same3 && !draft.repeat ? draftedTask : placing(draftedTask))(doc, entry, draft, today, boundary);
}
function draftedTask(doc, entry, draft, today, boundary) {
  const { section, dueDate } = placementTarget(doc, draft.placement, today, entry.section);
  const same3 = samePlacement(placementOfEntry(entry, today, boundary), draft.placement);
  const changed4 = { ...entry.task, ...draftMarks(entry.task, draft), ...same3 ? {} : { dueDate, slot: null }, ...draftProjects(doc, draft, entry.task.projects) !== void 0 && { projects: draftProjects(doc, draft, entry.task.projects) } };
  const edited2 = doc.replace(entry, withDraftRepeat(changed4, draft, today, boundary));
  if (same3 || entry.section === section) return edited2;
  return edited2.moveEntry(sameEntryIn(edited2, entry), section, "end");
}
function toPlacement(doc, entry, placement, today, boundary = DayBoundary.MIDNIGHT) {
  if (entry.path.length > 0 || samePlacement(placementOfEntry(entry, today, boundary), placement)) return doc;
  const { section, dueDate } = placementTarget(doc, placement, today, entry.section);
  const edited2 = doc.replace(entry, { ...entry.task, dueDate, slot: null });
  return entry.section === section ? edited2 : edited2.moveEntry(sameEntryIn(edited2, entry), section, "end");
}
function placeSubtask(doc, entry, draft, today, boundary) {
  const current = placementOfEntry(entry, today, boundary);
  const placed2 = samePlacement(current, draft.placement) ? {} : { dueDate: subtaskDueDate(draft.placement, current, today), slot: null };
  return doc.replace(entry, { ...entry.task, ...draftMarks(entry.task, draft), ...placed2 });
}
function typed(text, labels) {
  return { text: taskTitle(text), labels };
}
function draftMarks(task, draft) {
  return typed(draft.text, draft.labels ?? task.labels);
}
function draftProjects(doc, draft, had) {
  const named = draft.projects !== void 0 ? draft.projects : draft.project === void 0 ? void 0 : draft.project === null ? [] : [draft.project];
  return named === void 0 ? void 0 : uniqueNames(named.filter((name) => namesProject(had, name) || !isFolder(doc, name)));
}
function toEnd(doc, entry, section) {
  const prepared = patch(doc, entry, { slot: null, ...isUndated(section) && { dueDate: null } });
  return prepared.moveEntry(sameEntryIn(prepared, entry), section, "end");
}
function toSoon(doc, entry, date, today) {
  const undated2 = patch(doc, entry, { dueDate: null, slot: null });
  return date === today ? undated2.moveEntry(sameEntryIn(undated2, entry), doc.datedSoon(), "end") : undated2;
}
function putOff(doc, entry, date, today) {
  const postponed2 = patch(doc, entry, { dueDate: date, slot: null });
  const section = date <= today ? "now" : doc.datedSoon(entry.section);
  return entry.section === section ? postponed2 : postponed2.moveEntry(sameEntryIn(postponed2, entry), section, "end");
}
function groupIndex(doc, list, name) {
  const groups = doc.groups(list);
  return name === null ? ungroupedIndex(groups) : groups.findIndex((g) => g.index > 0 && g.name === name);
}
function usablePresets(presets) {
  const trimmed = presets.map((p) => p.trim());
  return trimmed.filter((p, i) => p !== "" && trimmed.indexOf(p) === i);
}
function presetPlace(groups, name, presets) {
  const rank = (g) => g.index > 0 && g.name !== null ? presets.indexOf(g.name) : -1;
  const own = presets.indexOf(name);
  const earlier = groups.filter((g) => rank(g) >= 0 && rank(g) < own);
  if (earlier.length > 0) return earlier[earlier.length - 1].index + 1;
  const later = groups.find((g) => rank(g) > own);
  return later ? later.index : groups.length;
}
function enteringList(list, today, date) {
  if (list === "now") return { dueDate: today, slot: null };
  return { dueDate: isSoon(list) && date !== null && date > today ? date : null, slot: null };
}
function staysFar(doc, entry, list, today, date) {
  return entry.path.length === 0 && entry.section === "soonFar" && list === "soonNear" && doc.soonSplit() && date !== null && date > today;
}
function intoGroup(doc, entry, list, group, before, today, date = null) {
  if (before !== null && entry.path.length === 0 && before.section === entry.section && before.index === entry.index) return doc;
  if (staysFar(doc, entry, list, today, date)) return patch(doc, entry, { dueDate: date, slot: null });
  const entered = patch(withGroup(doc, list, group), entry, enteringList(list, today, date));
  return entered.moveEntry(sameEntryIn(entered, entry), list, positionIn(entered, list, group, before));
}
function reorder(doc, entry, group, before) {
  if (before !== null && samePlace2(before, entry)) return doc;
  const list = entry.section;
  if (list === "done") return doc;
  return doc.moveEntry(entry, list, positionIn(doc, list, group, before));
}
function withGroup(doc, list, group) {
  return group === null || groupIndex(doc, list, group) >= 0 ? doc : doc.addGroup(list, group, doc.groups(list).length);
}
function positionIn(doc, list, group, before) {
  if (before !== null && before.section === list) return before.index;
  return group === null ? "end" : { endOf: groupIndex(doc, list, group) };
}
function createInPlace(doc, typedText, place, today, boundary, repeat, labels = [], own) {
  const { text, ...marks } = typed(typedText, labels);
  const projects = uniqueNames(own ?? []);
  switch (place.kind) {
    case "subtask":
      return intoUnfolded(
        doc,
        place.parent,
        (d, same3) => d.insertUnder(same3(place.parent), newTask(text, marks), place.before && same3(place.before))
      );
    case "slot": {
      const made = createInSlot(doc, place.slot, text, { ...marks, projects }, today, boundary);
      const inserted2 = repeat ? made.insertedSince(doc) : void 0;
      return repeat && inserted2 ? setRepeat(made, inserted2, repeat, today, boundary) : made;
    }
    case "list": {
      const { list, before } = place;
      const dueDate = list === "now" ? place.date ?? today : enteringList(list, today, place.date).dueDate;
      const task = withRepeat(newTask(text, { dueDate, ...marks, projects }), repeat, today, boundary);
      const opened = withGroup(doc, list, place.group);
      return opened.insert(list, positionIn(opened, list, place.group, before), task);
    }
  }
}
function intoNewGroup(doc, entry, list, name, groups, today, date = null) {
  const trimmed = name.trim();
  if (trimmed === "") return doc;
  if (staysFar(doc, entry, list, today, date)) return patch(doc, entry, { dueDate: date, slot: null });
  if (trimmed === groups.ungrouped) return moveToGroup(doc, entry, list, null, null, today, date);
  if (groupIndex(doc, list, trimmed) >= 0) return moveToGroup(doc, entry, list, trimmed, null, today, date);
  const presets = usablePresets(groups.presets);
  const at = presets.includes(trimmed) ? presetPlace(doc.groups(list), trimmed, presets) : doc.groups(list).length;
  const added = doc.addGroup(list, trimmed, at);
  return moveToGroup(added, sameEntryIn(added, entry), list, trimmed, null, today, date);
}
function createSection(doc, column, group, before, name, groups, today, boundary = DayBoundary.MIDNIGHT) {
  const list = columnList(column, today, doc.daySoon());
  const trimmed = name.trim();
  if (list === null || trimmed === "" || trimmed === groups.ungrouped || trimmed === group) return doc;
  const shown3 = columnGroups(doc, column, today, boundary).find((g) => g.name === group)?.entries ?? [];
  const at = before === null ? shown3.length : shown3.findIndex((e) => samePlace2(e, before));
  if (at < 0) throw new Error(`Not a task the column shows in its group: ${before.raw}`);
  const below = shown3.slice(at);
  const own = below.filter((e) => e.section === list);
  const found = groupIndex(doc, list, group);
  const index = found >= 0 ? found : doc.groups(list).length - 1;
  const twin = groupIndex(doc, list, trimmed) >= 0;
  if (twin && below.length === 0) return doc;
  let split3 = doc.splitGroup(list, index, trimmed, own);
  if (twin) split3 = split3.mergeGroup(list, index + 1, split3.groups(list).findIndex((g) => g.index > 0 && g.index !== index + 1 && g.name === trimmed), "end");
  const date = column.kind === "day" ? column.date : null;
  return below.filter((e) => e.section !== list && e.task.slot === null && !staysFar(doc, e, list, today, date)).reduce((current, entry) => {
    const target = current.groups(list)[groupIndex(current, list, trimmed)].entries;
    const first = own.length > 0 ? target[target.length - own.length] : null;
    return moveToGroup(current, current.byId(entry.id), list, trimmed, first, today, date);
  }, split3);
}
function moveGroupTo(doc, list, group, place) {
  const from = groupIndex(doc, list, group);
  const before = place === "end" ? doc.groups(list).length : groupIndex(doc, list, place.before);
  if (before === from) return doc;
  if (before > 0) return doc.moveGroup(list, from, before);
  const moved4 = doc.moveGroup(list, from, 1);
  return doc.groups(list)[0].entries.length === 0 ? moved4 : moved4.moveGroup(list, 0, 2);
}
function renameGroup(doc, list, from, to, ungrouped) {
  const name = to.trim();
  if (name === "" || name === from) return doc;
  if (name === ungrouped) return removeGroup(doc, list, from);
  return doc.renameGroup(list, groupIndex(doc, list, from), name);
}
function removeGroup(doc, list, name) {
  return doc.mergeGroup(list, groupIndex(doc, list, name), ungroupedIndex(doc.groups(list)), "end");
}
var setDueDate = placing(dueOn);
var moveBefore = placing(putBefore);
var nest = placing(putUnder);
var sendTo = placing(toPlacement);
var moveToGroup = placing(intoGroup);
var createGroup = placing(intoNewGroup);
var setSlot = placing(leavingItsTask(placeOnTimeline));
var moveToList = placing(leavingItsTask(toList));
var moveToSoon = placing(leavingItsTask(toSoon));
var postpone = placing(leavingItsTask(putOff));
var moveToEnd = placing(leavingItsTask(toEnd));

// core/application/repeatWords.ts
function capital(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
function onTheDay(rule) {
  return capital(repeatParts(rule).on ?? "");
}
function repeatValue(rule) {
  const { every, on, days, afterDone } = repeatParts(rule);
  if (afterDone) return `${capital(every)} after done`;
  if (days) return null;
  if (on) return rule.every === 1 ? capital(on) : `${capital(every)} ${on}`;
  return capital(every);
}
function repeatSentence(rule) {
  const { every, on } = repeatParts(rule);
  return repeatValue(rule) ?? `${capital(every)} ${on}`;
}
var REPEAT_WORDS = {
  kinds: { schedule: "Schedule", afterDone: "After done" },
  every: "Every",
  units: { day: "days", week: "weeks", month: "months" },
  weekdays: [
    { short: "Mon", name: "Monday", letter: "M" },
    { short: "Tue", name: "Tuesday", letter: "T" },
    { short: "Wed", name: "Wednesday", letter: "W" },
    { short: "Thu", name: "Thursday", letter: "T" },
    { short: "Fri", name: "Friday", letter: "F" },
    { short: "Sat", name: "Saturday", letter: "S" },
    { short: "Sun", name: "Sunday", letter: "S" }
  ],
  remove: "Remove repeat"
};
function repeatRow(rule) {
  if (rule === null) return { value: "", days: null };
  return { value: repeatValue(rule) ?? "", days: repeatParts(rule).days };
}
var UNIT_WORDS = { day: "day", days: "day", week: "week", weeks: "week", month: "month", months: "month" };
var ALONE = { daily: "every day", weekly: "every week", monthly: "every month" };
var WEEKDAY_NAMES2 = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
function weekdayNamed(word) {
  const day = word.length >= 3 ? WEEKDAY_NAMES2.findIndex((name) => name.startsWith(word)) : -1;
  return day < 0 ? null : day;
}
function repeatNamed(text, day) {
  let words = text.trim().toLowerCase().replace(/\s+/g, " ");
  words = ALONE[words] ?? words;
  if (/^on the /.test(words)) words = `every month ${words}`;
  const m = /^every(?: (\d+))? (days?|weeks?|months?)(?: on (.+?))?(?: (?:when|after) (done))?$/.exec(words);
  if (!m) return null;
  const [, count, unitWord, on, done] = m;
  const every = count === void 0 ? 1 : Number(count);
  const unit = UNIT_WORDS[unitWord];
  const kind = done === void 0 ? "schedule" : "afterDone";
  let days = [];
  let dayOfMonth = null;
  if (kind === "schedule" && unit === "week") {
    if (on === void 0) days = [weekdayOf(day)];
    else {
      const named = on.split(/\s*(?:,|&|\band\b|\s)\s*/).filter((w) => w !== "").map(weekdayNamed);
      if (named.length === 0 || named.some((d) => d === null)) return null;
      days = [...new Set(named)].sort((a, b) => a - b);
    }
  } else if (kind === "schedule" && unit === "month") {
    if (on === void 0) dayOfMonth = partsOf(day).day;
    else {
      const n = /^(?:the )?(\d{1,2})(?:st|nd|rd|th)?$/.exec(on);
      if (!n) return null;
      dayOfMonth = Number(n[1]);
    }
  } else if (on !== void 0) return null;
  const rule = { kind, every, unit, days, dayOfMonth, from: null };
  return Repeat.problemWith(Repeat.anchored(rule, day)) === null ? rule : null;
}

// core/domain/NoteTags.ts
function noteTags(text) {
  const { properties, body } = split(text);
  return [...properties === null ? [] : propertyTags(properties), ...bodyTags(body)];
}
var FENCE = /^\s*(```|~~~)/;
var INLINE_CODE = /`[^`]*`/g;
var BODY_TAG = /(?<=^|\s)#([^\s!"#$%&'()*+,.:;<=>?@^`{|}~[\]\\]+)/gm;
function split(text) {
  const lines = text.split("\n").map((line) => line.replace(/\r$/, ""));
  if (lines[0]?.trim() !== "---") return { properties: null, body: text };
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === "---");
  if (end < 0) return { properties: null, body: text };
  return { properties: lines.slice(1, end).join("\n"), body: lines.slice(end + 1).join("\n") };
}
function propertyTags(yaml) {
  const lines = yaml.split("\n");
  const found = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const colon = line.indexOf(":");
    if (colon < 0 || /^\s/.test(line)) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    if (key !== "tags" && key !== "tag") continue;
    const value = line.slice(colon + 1).trim();
    if (value === "") {
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith("-")) found.push(lines[++i].trim().slice(1));
    } else {
      const inner = value.startsWith("[") && value.endsWith("]") ? value.slice(1, -1) : value;
      found.push(...inner.split(/[,\s]+/));
    }
  }
  return found.map(cleanTag).filter((tag) => tag !== "").map((tag) => `#${tag}`);
}
function cleanTag(raw) {
  return raw.trim().replace(/^["']+|["']+$/g, "").trim().replace(/^#/, "");
}
function bodyTags(body) {
  let fenced = false;
  const kept = [];
  for (const line of body.split("\n")) {
    if (FENCE.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (!fenced) kept.push(line.replace(/\r$/, "").replace(INLINE_CODE, " "));
  }
  return [...kept.join("\n").matchAll(BODY_TAG)].map((m) => m[1]).filter((tag) => !/^\d+$/.test(tag)).map((tag) => `#${tag}`);
}

// core/application/projects.ts
var NO_PROJECT = "No project";
var treesOf = /* @__PURE__ */ new WeakMap();
function projectTreeOf(doc) {
  const known = treesOf.get(doc);
  if (known) return known;
  const tree = doc.projectTree().withMissing(taskProjects(doc));
  treesOf.set(doc, tree);
  return tree;
}
var ProjectIndex = class {
  constructor(tree) {
    this.tree = tree;
    this.byKey = new Map(tree.all().map((placed2) => [projectKey(placed2.node.name), placed2]));
  }
  /** The project named `name` as a card shows it (`mark`); a name the tree lacks stands at its top; null for none. */
  refOf(name, mark = true) {
    if (name === null) return null;
    const placed2 = this.byKey.get(projectKey(name));
    if (!placed2) return { name, path: [name], note: null, canOpenNote: false, mark, folder: false };
    return refOfPlaced(placed2, mark);
  }
  /** Every project of the tree, in its order. */
  known() {
    return this.tree.all().map((placed2) => refOfPlaced(placed2, true));
  }
  placed() {
    return this.tree.all();
  }
};
function refOfPlaced(placed2, mark = true) {
  const { name, note, folder } = placed2.node;
  return { name, path: placed2.path, note, canOpenNote: note !== null, mark, folder };
}
function bareTag(tag) {
  return tag.trim().replace(/^#/, "").toLowerCase();
}
function hasProjectTag(tags, tag) {
  const wanted = bareTag(tag);
  return wanted !== "" && tags.some((t) => bareTag(t) === wanted);
}
function projectNotesOf(notes, tag) {
  return byName(notes.filter((note) => hasProjectTag(note.tags, tag)).map(({ name, path, link: link2 }) => ({ name, path, link: link2 })));
}
function projectNotesOfTexts(notes, tag) {
  const names = /* @__PURE__ */ new Map();
  for (const note of notes) names.set(projectKey(nameOfPath(note.path)), (names.get(projectKey(nameOfPath(note.path))) ?? 0) + 1);
  const read = [...notes].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0).map((note) => {
    const name = nameOfPath(note.path);
    const link2 = (names.get(projectKey(name)) ?? 0) > 1 ? note.path.replace(/\.md$/i, "") : name;
    return { name, path: note.path, link: link2, tags: note.tags ?? noteTags(note.text ?? "") };
  });
  return projectNotesOf(read, tag);
}
function nameOfPath(path) {
  return (path.split("/").pop() ?? path).replace(/\.md$/i, "");
}
function byName(list) {
  return [...list].sort((a, b) => {
    const x = projectKey(a.name);
    const y = projectKey(b.name);
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

// core/application/placeChoices.ts
var ENTRY_PLACES = ["inbox", "backlog", "soon", "now"];
var SPLIT_ENTRY_PLACES = ["inbox", "backlog", "soonFar", "soonNear", "now"];
function entryPlaces(split3) {
  return split3 ? SPLIT_ENTRY_PLACES : ENTRY_PLACES;
}
function listChoices(places, lists = ENTRY_PLACES) {
  return lists.map((kind) => ({ kind, on: places.length > 0 && places.every((place) => place.kind === kind) }));
}
function placeChoices(place, lists = ENTRY_PLACES) {
  const date = place?.kind === "date" ? place.date : null;
  return [...listChoices(place ? [place] : [], lists), { kind: "date", on: date !== null, date }];
}
function placeable(tasks) {
  return tasks.length > 0 && tasks.every((task) => !task.isSubtask);
}

// core/application/taskActions.ts
var shown = (offered2) => offered2 ? "shown" : "hidden";
var one = (ctx) => ctx.of.kind === "task";
var asksToGiveUp = (ctx) => one(ctx) && !ctx.statusTasks.every((item2) => item2.status === "cancelled");
var always = () => "shown";
var COLUMNS = /* @__PURE__ */ new Set(["day", "soon", "soonFar", "soonNear", "inbox", "backlog"]);
var FIRST_STEP_FROM = /* @__PURE__ */ new Set([...COLUMNS, "timeline"]);
var fromOf = (ctx) => ctx.of.kind === "task" ? ctx.of.from : null;
var offersFirstStep = (ctx) => ctx.items.every((item2) => item2.can.firstStep) && FIRST_STEP_FROM.has(fromOf(ctx) ?? "full");
function offersDay(ctx, days) {
  const date = addDays(ctx.today, days);
  return ctx.items.some((item2) => item2.can.postpone && item2.day !== date);
}
var ONE_TASK = "It is about one task: each picked task has its own.";
var NOT_WRITTEN = "The task isn't written yet, or a rename edits only its title and marks; Escape cancels a new task.";
var IN_THE_MENU = "In the task's menu (⋯) on the full screen.";
var IN_THE_PLACE = "The field's place button sends the task to a list or a day.";
var TASK_ACTIONS = {
  done: {
    name: "Done",
    writes: "shown",
    places: {
      taskMenu: { group: "statuses", order: 0, offer: always },
      bulkMenu: { group: "statuses", order: 0, offer: always },
      field: { absent: NOT_WRITTEN },
      fullScreen: { group: "title", order: 0, offer: always }
    }
  },
  progress: {
    name: "In progress",
    writes: "shown",
    places: {
      taskMenu: { group: "statuses", order: 1, offer: always },
      bulkMenu: { group: "statuses", order: 1, offer: always },
      field: { absent: NOT_WRITTEN },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  wontDo: {
    name: "Won't do",
    writes: "shown",
    places: {
      taskMenu: { group: "statuses", order: 2, offer: always, asks: asksToGiveUp },
      bulkMenu: { group: "statuses", order: 2, offer: always },
      field: { absent: NOT_WRITTEN },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  stop: {
    name: "Stop",
    writes: "shown",
    places: {
      taskMenu: { group: "statuses", order: 3, offer: (ctx) => shown(ctx.statusTasks.every((item2) => item2.can.stop)), asks: one },
      bulkMenu: { absent: "Stopping a repeat ends one task's series; it is asked for one task at a time." },
      field: { absent: NOT_WRITTEN },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  label: {
    name: "Labels",
    writes: "whole",
    places: {
      taskMenu: { group: "labels", order: 0, offer: (ctx) => shown(ctx.labels > 0) },
      bulkMenu: { group: "labels", order: 0, offer: (ctx) => shown(ctx.labels > 0) },
      field: { group: "flag", order: 0, offer: (ctx) => shown(ctx.task && ctx.labels > 0) },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  today: {
    name: "Today",
    writes: "whole",
    places: {
      taskMenu: { group: "when", order: 0, offer: (ctx) => shown(offersDay(ctx, 0)) },
      bulkMenu: { group: "when", order: 0, offer: (ctx) => shown(offersDay(ctx, 0)) },
      field: { absent: IN_THE_PLACE },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  tomorrow: {
    name: "Tomorrow",
    writes: "whole",
    places: {
      taskMenu: { group: "when", order: 1, offer: (ctx) => shown(offersDay(ctx, 1)) },
      bulkMenu: { group: "when", order: 1, offer: (ctx) => shown(offersDay(ctx, 1)) },
      field: { absent: IN_THE_PLACE },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  pickDate: {
    name: "Pick a date",
    writes: "whole",
    places: {
      taskMenu: { group: "when", order: 2, offer: (ctx) => shown(ctx.items.some((item2) => item2.can.postpone)) },
      bulkMenu: { group: "when", order: 2, offer: (ctx) => shown(ctx.items.some((item2) => item2.can.postpone)) },
      field: { group: "place", order: 0, offer: (ctx) => shown(ctx.task && ctx.place) },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  repeat: {
    name: "Repeat",
    writes: "whole",
    places: {
      taskMenu: { group: "when", order: 3, offer: (ctx) => shown(ctx.items.every((item2) => item2.whole.repeatable)) },
      bulkMenu: { group: "when", order: 3, offer: (ctx) => shown(ctx.items.some((item2) => item2.whole.repeatable)) },
      field: { group: "marks", order: 1, offer: (ctx) => shown(ctx.task && ctx.topLevel && (ctx.renaming?.repeatable ?? true)) },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  decideLater: {
    name: "Decide later",
    writes: "whole",
    places: {
      taskMenu: { group: "when", order: 4, offer: (ctx) => shown(ctx.items.every((item2) => item2.can.decideLater)) },
      bulkMenu: { group: "when", order: 4, offer: (ctx) => shown(ctx.items.some((item2) => item2.can.decideLater)) },
      field: { absent: "A decision is put off on a task already written; the field gives a new task its place." },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  reminder: {
    name: "Reminder",
    writes: "whole",
    places: {
      taskMenu: { group: "when", order: 5, offer: (ctx) => shown(ctx.items.every((item2) => item2.can.remind)) },
      bulkMenu: { absent: "A reminder belongs to one task on a time; each is set in its own menu." },
      field: { absent: "A reminder belongs to a task on a time; it is set in the task's menu once the task is written." },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  rename: {
    name: "Rename",
    writes: "shown",
    places: {
      taskMenu: { group: "edit", order: 0, offer: always },
      bulkMenu: { absent: ONE_TASK },
      field: { absent: "The field is the title itself: typing in it is the rename." },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  description: {
    name: "Notes",
    writes: "shown",
    places: {
      taskMenu: { group: "edit", order: 1, offer: (ctx) => shown(ctx.statusTasks.every((item2) => item2.can.addDescription)) },
      bulkMenu: { absent: ONE_TASK },
      field: { group: "marks", order: 2, offer: (ctx) => shown(ctx.task) },
      fullScreen: { group: "description", order: 0, offer: always }
    }
  },
  project: {
    name: "Project",
    writes: "whole",
    places: {
      taskMenu: { group: "edit", order: 2, offer: (ctx) => ctx.project.disabled ? "disabled" : "shown" },
      bulkMenu: { group: "edit", order: 2, offer: (ctx) => ctx.project.disabled ? "disabled" : "shown" },
      field: { group: "marks", order: 0, offer: (ctx) => shown(ctx.task && ctx.topLevel) },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  section: {
    name: "Section",
    writes: "whole",
    places: {
      taskMenu: { group: "edit", order: 3, offer: (ctx) => shown(ctx.sections !== null) },
      bulkMenu: { group: "edit", order: 3, offer: (ctx) => shown(ctx.sections !== null) },
      field: { absent: "The field stands in the section it is typed in; a drag or the task's menu moves the task to another." },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  subtask: {
    name: "Subtask",
    writes: "whole",
    places: {
      taskMenu: { group: "rows", order: 2, offer: (ctx) => shown(fromOf(ctx) !== "stack") },
      bulkMenu: { absent: ONE_TASK },
      field: { absent: "Enter, then Tab, types a subtask under the task just typed." },
      fullScreen: { group: "subtasks", order: 0, offer: always }
    }
  },
  newSection: {
    name: "New section",
    writes: "whole",
    places: {
      taskMenu: { absent: "The Section page offers «New section…» for the task." },
      bulkMenu: { absent: "A new section is named for one task, from its Section page or the field." },
      field: { group: "mode", order: 0, offer: (ctx) => shown(ctx.maySection) },
      fullScreen: { absent: "The full screen shows one task's subtasks, which have no sections." }
    }
  },
  indent: {
    name: "Move in",
    writes: "whole",
    places: {
      taskMenu: { absent: "A written task is moved in by dragging it onto another." },
      bulkMenu: { absent: "Picked tasks are moved by dragging them." },
      field: { group: "shifts", order: 1, offer: (ctx) => !ctx.indents ? "hidden" : ctx.canIndent ? "shown" : "disabled" },
      fullScreen: { absent: "Subtasks on the full screen are moved by dragging them." }
    }
  },
  outdent: {
    name: "Move out",
    writes: "whole",
    places: {
      taskMenu: { absent: "A written task is moved out by dragging it." },
      bulkMenu: { absent: "Picked tasks are moved by dragging them." },
      field: { group: "shifts", order: 0, offer: (ctx) => !ctx.indents ? "hidden" : ctx.canOutdent ? "shown" : "disabled" },
      fullScreen: { absent: "Subtasks on the full screen are moved by dragging them." }
    }
  },
  firstStep: {
    name: "First step",
    writes: "whole",
    places: {
      taskMenu: { group: "rows", order: 0, offer: (ctx) => shown(offersFirstStep(ctx)) },
      bulkMenu: { absent: ONE_TASK },
      field: { absent: NOT_WRITTEN },
      fullScreen: { absent: "The full screen's plus types the task's subtasks, its first step among them." }
    }
  },
  aiFirstStep: {
    name: "AI first step",
    writes: "whole",
    places: {
      taskMenu: { group: "rows", order: 1, offer: (ctx) => shown(ctx.assistant && offersFirstStep(ctx)) },
      bulkMenu: { absent: ONE_TASK },
      field: { absent: NOT_WRITTEN },
      fullScreen: { absent: "It is in the menu of a card in a list or on the timeline, as First step is." }
    }
  },
  openFull: {
    name: "Open full screen",
    writes: "shown",
    places: {
      taskMenu: { group: "rows", order: 3, offer: (ctx) => shown(fromOf(ctx) !== "full") },
      bulkMenu: { absent: ONE_TASK },
      field: { absent: NOT_WRITTEN },
      fullScreen: { absent: "The full screen already shows the task." }
    }
  },
  openInObsidian: {
    name: "Open in Obsidian",
    writes: "shown",
    places: {
      taskMenu: { group: "rows", order: 4, offer: always },
      bulkMenu: { absent: ONE_TASK },
      field: { absent: NOT_WRITTEN },
      fullScreen: { absent: IN_THE_MENU }
    }
  },
  delete: {
    name: "Delete",
    writes: "shown",
    places: {
      taskMenu: { group: "remove", order: 0, offer: always, asks: one },
      bulkMenu: { group: "remove", order: 0, offer: always },
      field: { absent: NOT_WRITTEN },
      fullScreen: { absent: IN_THE_MENU }
    }
  }
};
var TASK_ACTION_IDS = Object.keys(TASK_ACTIONS);
var TASK_MENU_GROUPS = ["statuses", "labels", "copy", "when", "edit", "rows", "remove"];
var FIELD_GROUPS = ["mode", "shifts", "flag", "marks", "place"];
function placementOf(id, surface) {
  return TASK_ACTIONS[id].places[surface];
}
function writesOf(id) {
  return TASK_ACTIONS[id].writes;
}
function arrange(surface, order, ctx) {
  const offered2 = TASK_ACTION_IDS.flatMap((id) => {
    const cell = placementOf(id, surface);
    if ("absent" in cell) return [];
    const offer = cell.offer(ctx);
    if (offer === "hidden") return [];
    return [{ id, group: cell.group, order: cell.order, disabled: offer === "disabled", asks: cell.asks?.(ctx) ?? false }];
  });
  return order.flatMap((group) => {
    const actions = offered2.filter((action) => action.group === group).sort((a, b) => a.order - b.order).map(({ id, disabled, asks }) => ({ id, disabled, asks }));
    return actions.length > 0 ? [{ group, actions }] : [];
  });
}
function menuActions(ctx) {
  return arrange(ctx.of.kind === "task" ? "taskMenu" : "bulkMenu", TASK_MENU_GROUPS, ctx);
}
function fieldActions(ctx) {
  return arrange("field", FIELD_GROUPS, ctx);
}
function statusOf2(id, progress) {
  const statuses = { done: "done", progress, wontDo: "wontDo", stop: "stop" };
  return statuses[id] ?? null;
}

// core/settings.ts
var DEFAULT_RESULT_MARK = "🎯";
var LABEL_PAINTS = ["stripes", "blend"];
var CARD_HEIGHTS = { min: 28, max: 40 };
var CARD_GAPS = { min: 0, max: 10 };
var DEFAULT_CARD_SIZE = { height: 35, gap: 2 };
var DEFAULT_ZOOM_LEVELS = [{ hourPx: 28 }, { hourPx: 56 }, { hourPx: 112 }, { hourPx: 224 }];
var ASSISTANT_TIMEOUTS = { min: 10, max: 600 };
var DEFAULT_SETTINGS = {
  tasksFile: "TODOs Tasks.md",
  sections: { inbox: "Inbox", now: "Now", soon: "Soon", backlog: "Backlog", done: "Done", soonFar: "This month", soonNear: "This week" },
  soonSplit: false,
  dueDateMarker: "📅",
  slotMarker: "⏰",
  alarmSlotMarker: "🚨",
  liveSlotMarker: "📌",
  silentSlotMarker: "🔕",
  repeatMarker: "🔁",
  collapsedMarker: "📁",
  decideLaterMarker: "🤔",
  workCalendarFile: "calendar/work.json",
  workCalendarTitles: [],
  hiddenCalendars: [],
  calendarsMigrated: false,
  google: { clientId: "", clientSecret: "", refreshToken: "", calendarIds: [], refreshSeconds: 60 },
  longPressMs: 250,
  scrollToHour: 9,
  dayStartHour: 5,
  staleAfterMinutes: 180,
  resultMark: DEFAULT_RESULT_MARK,
  labelTag: "label",
  labels: [],
  labelPaint: LABEL_PAINTS[0],
  cardHeight: DEFAULT_CARD_SIZE.height,
  cardGap: DEFAULT_CARD_SIZE.gap,
  zoomLevels: DEFAULT_ZOOM_LEVELS,
  projectTag: "#project",
  groups: { presets: ["Morning", "Afternoon", "Evening"], ungrouped: "No section" },
  assistant: { model: "claude", timeoutSeconds: 120, prompts: {}, models: {}, options: {} }
};
function settingsFrom(saved) {
  const { priorities: _dropped, ...s } = saved ?? {};
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    sections: sectionsOf(s.sections),
    google: { ...DEFAULT_SETTINGS.google, ...s.google ?? {} },
    groups: { ...DEFAULT_SETTINGS.groups, ...s.groups ?? {} },
    soonSplit: s.soonSplit === true,
    labels: labelsOf(s.labels),
    labelPaint: labelPaintOf(s.labelPaint),
    resultMark: typeof s.resultMark === "string" ? s.resultMark : DEFAULT_SETTINGS.resultMark,
    cardHeight: sizeOf(s.cardHeight, CARD_HEIGHTS, DEFAULT_SETTINGS.cardHeight),
    cardGap: sizeOf(s.cardGap, CARD_GAPS, DEFAULT_SETTINGS.cardGap),
    zoomLevels: zoomLevelsOf(saved),
    assistant: assistantOf(s.assistant)
  };
}
function sectionsOf(saved) {
  const names = Object.entries({ ...DEFAULT_SETTINGS.sections, ...saved ?? {} });
  return Object.fromEntries(names.map(([key, name]) => [key, typeof name === "string" ? name.trim() : name]));
}
function assistantOf(saved) {
  const fallback = DEFAULT_SETTINGS.assistant;
  if (!isRecord(saved)) return fallback;
  return {
    model: typeof saved.model === "string" ? saved.model : fallback.model,
    timeoutSeconds: sizeOf(saved.timeoutSeconds, ASSISTANT_TIMEOUTS, fallback.timeoutSeconds),
    prompts: stringsOf(saved.prompts),
    models: mapsOf(saved.models),
    options: mapsOf(saved.options)
  };
}
function mapsOf(saved) {
  if (!isRecord(saved)) return {};
  return Object.fromEntries(Object.entries(saved).filter(([, inner]) => isRecord(inner)).map(([key, inner]) => [key, stringsOf(inner)]));
}
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function stringsOf(saved) {
  if (!isRecord(saved)) return {};
  return Object.fromEntries(Object.entries(saved).filter((entry) => typeof entry[1] === "string"));
}
function sizeOf(saved, bounds, fallback) {
  if (typeof saved !== "number" || !Number.isFinite(saved)) return fallback;
  return Math.min(bounds.max, Math.max(bounds.min, Math.round(saved)));
}
function labelsOf(saved) {
  if (!Array.isArray(saved)) return DEFAULT_SETTINGS.labels;
  return saved.map((label) => ({ ...label, titlePrefix: typeof label.titlePrefix === "string" ? label.titlePrefix : "" }));
}
function labelPaintOf(saved) {
  return LABEL_PAINTS.find((paint) => paint === saved) ?? DEFAULT_SETTINGS.labelPaint;
}
function zoomLevelsOf(saved) {
  const kept = saved !== null && typeof saved === "object" ? saved.zoomLevels : void 0;
  if (!Array.isArray(kept) || kept.length === 0) return [...DEFAULT_ZOOM_LEVELS];
  const levels = kept.map((level) => level !== null && typeof level === "object" ? level.hourPx : void 0);
  if (!levels.every((hourPx) => typeof hourPx === "number" && Number.isFinite(hourPx) && hourPx > 0)) return [...DEFAULT_ZOOM_LEVELS];
  return levels.map((hourPx) => ({ hourPx }));
}

// core/application/sections.ts
function rowsOf(items, level = 0) {
  return items.flatMap((item2) => [{ item: item2, level }, ...item2.collapsed ? [] : rowsOf(item2.subtasks, level + 1)]);
}
var NO_SECTION_ID = "none";
function sectionId(name, sections) {
  if (name === null) return NO_SECTION_ID;
  return sections.find((s) => s.name === name)?.id ?? `section:${name}`;
}
var DECIDE_LATER_ID = "decideLater";
var DECIDE_LATER_TITLE = "Decide later";
function groupOf(name, items, header = true, id = sectionId(name, []), ungrouped = DEFAULT_SETTINGS.groups.ungrouped) {
  const section = name !== null;
  return { id, kind: section ? "section" : "none", title: name ?? ungrouped, name, items, rows: rowsOf(items), empty: section && items.length === 0, menu: section ? { section: name, rename: true, remove: true } : null, header, reorder: header };
}
function decideLaterGroup(items) {
  return { id: DECIDE_LATER_ID, kind: "decideLater", title: DECIDE_LATER_TITLE, name: DECIDE_LATER_GROUP, items, rows: rowsOf(items), empty: false, menu: null, header: true, reorder: false };
}
function listView(items, sections, listSections = [], ungrouped) {
  if (!sections) return { showsHeaders: false, groups: [groupOf(null, items, false, NO_SECTION_ID, ungrouped)] };
  const putOff2 = items.filter((item2) => item2.decideLater !== null);
  const groups = withEmptySections(byGroup(items.filter((item2) => item2.decideLater === null), listSections, ungrouped), listSections);
  const headers = groups.some((g) => g.name !== null);
  const own = groups.map((g) => ({ ...g, header: headers, reorder: headers }));
  return putOff2.length === 0 ? { showsHeaders: headers, groups: own } : { showsHeaders: true, groups: [...own, decideLaterGroup(putOff2)] };
}
function byGroup(items, sections, ungrouped) {
  const groups = [];
  for (const item2 of items) {
    const group = groups.find((g) => g.name === item2.group);
    if (group) group.items.push(item2);
    else groups.push({ name: item2.group, items: [item2] });
  }
  return groups.map((g) => groupOf(g.name, g.items, true, sectionId(g.name, sections), ungrouped));
}
function withEmptySections(groups, sections) {
  const drawn = [...groups];
  sections.forEach((section, i) => {
    if (!section.empty || drawn.some((g) => g.name === section.name)) return;
    const above = new Set(sections.slice(0, i).map((s) => s.name));
    let at = 0;
    drawn.forEach((g, j) => {
      if (above.has(g.name)) at = j + 1;
    });
    drawn.splice(at, 0, groupOf(section.name, [], true, section.id));
  });
  return drawn;
}
function shownSections(groups, sections) {
  const shown3 = groups.reduce((all2, name) => all2.some((g) => g.name === name) ? all2 : [...all2, groupOf(name, [])], []);
  return withEmptySections(shown3, sections).map((g) => g.name);
}
function offeredNames(groups, presets, ungrouped) {
  const names = [...groups.flatMap((group) => group === null ? [] : [group]), ...presets.map((preset) => preset.trim())];
  return [...new Set(names)].filter((name) => name !== "" && name !== ungrouped);
}
function sectionChoice(tasks, offer) {
  const first = tasks[0];
  const list = first?.list;
  if (!first || list === "done" || tasks.some((task) => task.isSubtask || task.list !== list)) return null;
  return { names: offer.lists[list] ?? [], current: drawnGroup(first), ungrouped: offer.ungrouped };
}

// core/application/menus.ts
function wears(item2, name) {
  return [...item2.labels, ...item2.card.step?.labels ?? []].some((label) => label.name === name);
}
function labelOn(items, name) {
  return items.length > 0 && items.every((item2) => wears(item2, name));
}
function toggledLabels(items, name) {
  const on = labelOn(items, name);
  const names = (item2) => item2.labels.map((label) => label.name);
  const own = items.map((item2) => ({ key: item2.key, labels: on ? names(item2).filter((n) => n !== name) : wears(item2, name) ? names(item2) : [...names(item2), name] }));
  const steps = on ? items.flatMap((item2) => item2.card.step && names(item2.card.step).includes(name) ? [{ key: item2.card.step.key, labels: names(item2.card.step).filter((n) => n !== name) }] : []) : [];
  return [...own, ...steps].filter((step, i, all2) => i < own.length || !all2.slice(0, i).some((other) => samePlace(other.key, step.key)));
}
var MOVE_ORDER = ["today", "tomorrow", "pick"];
function quickMoves(item2, today) {
  if (!item2.can.postpone) return [];
  const moves = [
    { id: "today", date: today },
    { id: "tomorrow", date: addDays(today, 1) },
    { id: "pick", date: null }
  ];
  return moves.filter((move) => move.date === null || move.date !== item2.day);
}
function sharedMoves(items, today) {
  const offered2 = items.flatMap((item2) => quickMoves(item2, today));
  return MOVE_ORDER.flatMap((id) => offered2.find((move) => move.id === id) ?? []);
}
function sharedDueDate(items) {
  const first = items[0]?.dueDate ?? null;
  return items.every((item2) => item2.dueDate === first) ? first : null;
}
var A_LIST_CARD = { kind: "task", from: "day" };
var COLUMNS2 = /* @__PURE__ */ new Set(["day", "soon", "soonFar", "soonNear", "inbox", "backlog"]);
var LIST_CARD_MENU = { now: "day", soon: "soon", soonFar: "soonFar", soonNear: "soonNear", inbox: "inbox", backlog: "backlog", done: "done" };
function listCardMenuFrom(item2) {
  return LIST_CARD_MENU[item2.list];
}
function canPick(from) {
  return COLUMNS2.has(from);
}
function menuOffer(froms, screen, columnSections) {
  const shown3 = froms.every((from) => COLUMNS2.has(from) && columnSections(from, screen.day) !== null);
  return shown3 ? screen.offer : null;
}
function tileStatus(id) {
  const statuses = { done: "done", inProgress: "inProgress", stopProgress: "todo", wontDo: "cancelled", stop: null };
  return statuses[id];
}
function statusTask(item2, from) {
  if (from === "timeline") return item2.block.step ?? item2;
  return COLUMNS2.has(from) ? item2.card.step ?? item2 : item2;
}
function statusTasks(items, of, froms) {
  return items.map((item2, i) => statusTask(item2, of.kind === "task" ? of.from : froms[i] ?? "full"));
}
var OLD_EDITS = ["rename", "reminder", "description", "repeat", "section", "project", "subtask", "firstStep"];
var OLD_OPENS = ["openFull", "openInObsidian"];
function progressOf(items) {
  return nextProgress(items.map((item2) => item2.status)) === "todo" ? "stopProgress" : "inProgress";
}
function menuLayout(ctx, statusFor, moves) {
  const progress = progressOf(statusFor);
  const dayOf2 = (id) => moves.find((move) => move.id === id)?.date ?? (id === "today" ? ctx.today : id === "tomorrow" ? addDays(ctx.today, 1) : null);
  const groups = menuActions(ctx).map(({ group, actions }) => ({ group, actions: actions.map((action) => ({ ...action, status: statusOf2(action.id, progress), date: dayOf2(action.id), writes: writesOf(action.id) })) }));
  if (ctx.of.kind === "bulk") return groups;
  const copyAt = TASK_MENU_GROUPS.indexOf("copy");
  const before = groups.filter((g) => TASK_MENU_GROUPS.indexOf(g.group) < copyAt);
  return [...before, { group: "copy", actions: [] }, ...groups.slice(before.length)];
}
function offeredIds(layout) {
  return new Set(layout.flatMap((group) => group.actions.map((action) => action.id)));
}
function menuStatuses(layout) {
  return layout.flatMap((group) => group.actions.flatMap((action) => action.status ? [{ id: action.status, confirm: action.asks }] : []));
}
function menuSections(items, offer, of) {
  const choice = offer ? sectionChoice(items, offer) : null;
  if (!choice) return null;
  const shared = items.every((item2) => drawnGroup(item2) === choice.current);
  const names = [...choice.names, null];
  return { choice, options: names.map((name) => ({ name, checked: shared && name === choice.current })), create: of.kind === "task" };
}
function menuProject(items, known) {
  return projectPage(
    items.map((item2) => item2.projects),
    known,
    items.every((item2) => !item2.can.setProject)
  );
}
var NEW_PROJECT = "New project…";
function projectPage(chosen, known, disabled = false) {
  const key = (ref) => projectKey(ref.name);
  const options = [...known];
  for (const refs of chosen) for (const ref of refs) if (!options.some((option) => key(option.project) === key(ref))) options.push({ project: { ...ref, mark: true }, depth: 0 });
  const all2 = (ref) => chosen.length > 0 && chosen.every((refs) => refs.some((r) => key(r) === key(ref)));
  const first = chosen[0] ?? [];
  const same3 = chosen.every((refs) => refs.length === first.length && refs.every((ref, i) => key(ref) === key(first[i])));
  const none2 = chosen.every((refs) => refs.length === 0);
  const shared = first.find(all2) ?? null;
  return {
    value: none2 ? NO_PROJECT : same3 ? first.length === 1 ? first[0].name : `${first[0].name} +${first.length - 1}` : "",
    current: shared,
    options: options.map(({ project, depth }) => {
      const checked = all2(project);
      return { project, depth, checked, disabled: project.folder && !checked };
    }),
    none: none2,
    noneLabel: NO_PROJECT,
    disabled,
    newLabel: NEW_PROJECT
  };
}
var MENU_GROUPS = ["statuses", "labels", "moves", "edits", "opens", "remove"];
function sharedRule(items) {
  const first = items[0]?.whole.repeat ?? null;
  return items.every((item2) => sameRule(item2.whole.repeat, first)) ? first : null;
}
function repeatOf(items, today) {
  const holder = items.find((item2) => item2.whole.repeatable) ?? items[0];
  return { repeat: sharedRule(items), repeatDay: holder?.whole.repeatDay ?? today };
}
var AUTOMATICALLY = "Automatically";
function taskMenu(items, today, labels, offer, of = A_LIST_CARD, projects = [], froms = [], placements = [], places = ENTRY_PLACES, assistant = false, handoffs = []) {
  const sections = menuSections(items, offer, of);
  const statusFor = statusTasks(items, of, froms);
  const project = menuProject(items, projects);
  const moves = sharedMoves(items, today);
  const ctx = { items, statusTasks: statusFor, of, today, sections, project, labels: labels.length, assistant };
  const layout = menuLayout(ctx, statusFor, moves);
  const offered2 = offeredIds(layout);
  const edits = OLD_EDITS.filter((id) => offered2.has(id) && (id !== "repeat" || items.every((item2) => !item2.isSubtask)));
  return {
    layout,
    groups: MENU_GROUPS,
    opens: OLD_OPENS.filter((id) => offered2.has(id)),
    places: placeable(items) && offered2.has("pickDate") ? listChoices(placements, places) : [],
    repeatOf: repeatOf(items, today),
    decideLater: offered2.has("decideLater") ? { automatic: AUTOMATICALLY, firstDay: firstDecideLaterDay(today) } : null,
    statuses: menuStatuses(layout),
    statusTasks: statusFor,
    peek: of.kind === "task" && of.from !== "full" && statusFor[0]?.description != null ? statusFor[0] : null,
    parents: [],
    parentNotes: [],
    labels: { tiles: labels.map((label) => ({ label, on: labelOn(items, label.name) })) },
    moves,
    removeDue: items.some((item2) => item2.can.removeDue),
    dueDate: sharedDueDate(items),
    sections,
    project,
    edits,
    subtaskOnStep: of.kind === "task" && COLUMNS2.has(of.from) && statusFor[0] !== items[0],
    reminders: edits.includes("reminder") ? REMINDER_KINDS.map((kind) => ({ kind, checked: kind === items[0].reminder })) : [],
    repeat: repeatRow(sharedRule(items)),
    remove: offered2.has("delete") ? { confirm: layout.some((g) => g.actions.some((a) => a.id === "delete" && a.asks)) } : null,
    handoffs
  };
}
function oneTaskMenu(item2, today, labels, offer, from, projects = [], placement, places = ENTRY_PLACES, assistant = false, handoffs = []) {
  return taskMenu([item2], today, labels, offer, { kind: "task", from }, projects, [], placement ? [placement] : [], places, assistant, handoffs);
}
function bulkMenuOf(items, today, labels, offer, projects = [], froms = [], placements = [], places = ENTRY_PLACES, handoffs = []) {
  return taskMenu(items, today, labels, offer, { kind: "bulk" }, projects, froms, placements, places, false, handoffs);
}
function carriedWith(lifted2, picked2) {
  const id = keyId(lifted2);
  if (!picked2.some((key) => keyId(key) === id)) return [];
  return picked2.filter((key) => keyId(key) !== id && !picked2.some((other) => other !== key && isUnder(key, other)));
}

// core/application/marks.ts
var MOST_CARD_COLORS = 4;
function markColors(labels) {
  return labels.flatMap((label) => usableColor(label.color) ? [label.color] : []).slice(0, MOST_CARD_COLORS);
}
function draftMarksOf(names, labels) {
  const chosen = labels.filter((l) => names.includes(l.name));
  const colors = markColors(chosen);
  return {
    labels: chosen,
    tint: colors[0] ?? null,
    colors,
    tiles: { labels: labels.map((mark) => ({ mark, on: chosen.includes(mark) })) }
  };
}

// core/application/taskItems.ts
function progressOf2(entry) {
  if (entry.subtasks.length === 0) return null;
  const counted = entry.subtasks.filter((s) => s.task.status !== "cancelled");
  return { done: counted.filter((s) => s.task.status === "done").length, total: counted.length };
}
var NO_LEVELS = { labelsOf: () => [], projectsOf: () => [] };
function itemLevels(labels, projectOf = (name) => ({ name, path: [name], note: null, canOpenNote: false, mark: true, folder: false }), prefixes = true) {
  const shown3 = prefixes ? labels : labels.map((label) => ({ ...label, titlePrefix: "" }));
  return {
    labelsOf: (names) => shown3.filter((l) => names.includes(l.name)),
    projectsOf: (names) => names.map(projectOf)
  };
}
function itemWithId(items, id) {
  for (const item2 of items) {
    if (item2.id === id) return item2;
    const inner = itemWithId(item2.allSubtasks, id);
    if (inner) return inner;
  }
  return null;
}
function withPrefixes(item2) {
  return { text: prefixedTitle(item2.labels, item2.text), title: prefixedTitle(item2.labels, item2.title) };
}
function marksOf(item2) {
  return { inProgress: item2.status === "inProgress", hasDescription: item2.description !== null };
}
function ownCard(item2) {
  return { ...withPrefixes(item2), over: null, step: null, ...marksOf(item2), colors: item2.colors };
}
function cardOf(item2, step, colors, worn, over, chainNotes) {
  return step ? { ...withPrefixes({ ...step, labels: worn }), over, step, ...marksOf(step), hasDescription: step.description !== null || chainNotes, colors } : ownCard(item2);
}
function chainHasNotes(at, step) {
  const chain = [];
  for (let parent = parentOf(at, step); parent && parent !== at; parent = parentOf(at, parent)) chain.push(parent);
  return [at, ...chain].some((entry) => descriptionLines(entry).length > 0);
}
function overOf(own, steps, step) {
  const parent = parentOf(steps, step);
  return parent === null || parent === steps ? own : `${own} › ${plainText(parent.task.text)}`;
}
function parentOf(at, step) {
  for (const sub of at.subtasks) {
    if (sub === step || sub.id === step.id) return at;
    const inner = parentOf(sub, step);
    if (inner) return inner;
  }
  return null;
}
function blockOf(item2, step, worn) {
  return { ...withPrefixes(step ? { ...step, labels: worn } : item2), step };
}
function firstIn(title) {
  return `first in „${title}“`;
}
function fieldCard(over, own, colors) {
  return { text: "", title: "", over, step: null, ...marksOf(own), colors };
}
function toItem(entry, today, levels = NO_LEVELS, parent = null, boundary = DayBoundary.MIDNIGHT, drawn = null, whole2 = parent ?? entry) {
  const labels = levels.labelsOf(entry.task.labels);
  const open = isOpen(entry.task.status);
  const collapsed = entry.task.collapsed && hasOpenSubtask(entry);
  const shown3 = collapsed && open ? nextStep(entry) : null;
  const drawnBelow = shown3 ? { id: shown3.id, on: entry } : drawn;
  const allSubtasks = entry.subtasks.map((sub) => toItem(sub, today, levels, entry, boundary, drawnBelow, whole2));
  const description = descriptionMarkdown(entry);
  const step = shown3 && itemWithId(allSubtasks, shown3.id);
  const colors = markColors(labels);
  const own = { text: entry.task.text, title: plainText(entry.task.text), labels, status: entry.task.status, description, colors };
  const worn = step ? levels.labelsOf([...labels, ...step.labels].map((label) => label.name)) : labels;
  const cardColors = step ? markColors(worn) : colors;
  const projects = levels.projectsOf(entry.projects);
  return {
    id: entry.id,
    key: keyOf(entry),
    text: entry.task.text,
    title: own.title,
    shownTitle: withPrefixes(own).title,
    status: entry.task.status,
    dueDate: entry.task.dueDate,
    slot: entry.task.slot,
    durationMin: entry.task.slot && entry.task.slot.end !== null ? entry.task.slot.end - entry.task.slot.start : null,
    reminder: entry.task.reminder,
    repeat: entry.task.repeat?.rule ?? null,
    open,
    closedOn: open ? null : entry.task.closedOn,
    repeatable: repeatable(entry),
    decideLater: entry.task.decideLater,
    whole: { repeat: whole2.task.repeat?.rule ?? null, repeatDay: repeatDay(dayOf(whole2.task, boundary), today), repeatable: repeatable(whole2) },
    labels,
    colors,
    group: entry.group,
    project: projects[0] ?? null,
    projects,
    list: entry.section,
    isSubtask: entry.path.length > 0,
    day: dayOfTask(entry.section, entry.task, today, boundary),
    repeatDay: repeatDay(dayOf(entry.task, boundary), today),
    can: {
      postpone: canPostpone(entry.section, entry.task.status),
      removeDue: canRemoveDue(entry.task.dueDate, today),
      remind: canRemind(entry.task.slot),
      stop: entry.task.repeat !== null && repeatable(entry),
      addDescription: description === null,
      fold: hasOpenSubtask(entry),
      resize: entry.task.slot !== null,
      setProject: entry.path.length === 0,
      firstStep: open,
      move: entry.path.length === 0 && entry.section !== "done",
      toList: entry.path.length === 0 && entry.section !== "done" && entry.task.slot === null,
      annotate: open,
      decideLater: canDecideLater(whole2)
    },
    card: cardOf(own, step, cardColors, worn, shown3 && overOf(own.title, entry, shown3), shown3 !== null && chainHasNotes(entry, shown3)),
    block: blockOf(own, step, worn),
    firstStepCard: fieldCard(firstIn(withPrefixes(own).title), own, colors),
    stepSubtaskCard: step && fieldCard(firstIn(step.shownTitle), own, colors),
    drawnOn: drawn?.id === entry.id ? { key: keyOf(drawn.on), slot: drawn.on.task.slot, title: plainText(drawn.on.task.text) } : null,
    subtasks: allSubtasks.filter((sub) => sub.open),
    allSubtasks,
    progress: progressOf2(entry),
    collapsed,
    description,
    parentText: parent?.task.text ?? null,
    parentKey: parent ? keyOf(parent) : null
  };
}

// core/application/fullTree.ts
function unfolded(items) {
  return items.map((item2) => ({ ...item2, collapsed: false, card: ownCard(item2), subtasks: unfolded(item2.allSubtasks) }));
}
function rowsOf2(items, level, rows) {
  for (const item2 of items) {
    const at = rows.length;
    rows.push({ item: item2, level, newSubtask: { index: at + 1, level: level + 1 } });
    rowsOf2(item2.subtasks, level + 1, rows);
    rows[at] = { ...rows[at], newSubtask: { index: rows.length, level: level + 1 } };
  }
}
function fullTree(task) {
  const subtasks = unfolded(task.allSubtasks);
  const rows = [];
  rowsOf2(subtasks, 0, rows);
  return { task, subtasks, rows, newSubtask: { index: rows.length, level: 0 }, project: task.project };
}

// core/application/screenPlaces.ts
var LIST_SET = { day: true, soon: true, inbox: true, backlog: true, projects: true, soonFar: true, soonNear: true };
var ENTRY_LISTS = Object.keys(LIST_SET);
var FUNNEL_PLACES = ["inbox", "soon", "calendar"];
var SPLIT_FUNNEL_PLACES = ["inbox", "soonFar", "soonNear", "calendar"];
function funnelPlaces(split3) {
  return split3 ? SPLIT_FUNNEL_PLACES : FUNNEL_PLACES;
}
function stepFunnel(from, shift, today, split3 = false) {
  if (from.mode === "calendar" && (shift > 0 || from.date !== today)) return { mode: "calendar", date: addDays(from.date, shift) };
  if (from.mode === "done") return shift > 0 ? { mode: "inbox", date: from.date } : null;
  const places = funnelPlaces(split3);
  const at = places.indexOf(placeOfSplit(from.mode, split3)) + shift;
  return at >= 0 && at < places.length ? { mode: places[at], date: from.date } : null;
}
function placeOfSplit(place, split3) {
  if (split3) return place === "soon" ? "soonNear" : place;
  return place === "soonFar" || place === "soonNear" ? "soon" : place;
}
function funnelPlaceShowing(column, spot, split3 = false) {
  const places = funnelPlaces(split3);
  const shown3 = (place) => shownLists(place, split3);
  const list = columnOfSplit(column, split3);
  const at = spot === "done" ? "inbox" : placeOfSplit(spot, split3);
  if (shown3(at).includes(list)) return at;
  const from = places.indexOf(at);
  const showing = places.filter((other) => shown3(other).includes(list));
  return showing.reduce((best, other) => Math.abs(places.indexOf(other) - from) < Math.abs(places.indexOf(best) - from) ? other : best);
}
function columnOfSplit(column, split3) {
  if (split3) return column === "soon" ? "soonNear" : column;
  return column === "soonFar" || column === "soonNear" ? "soon" : column;
}
var OLD_NUMBERS = { [-1]: "inbox", 0: "inbox", 1: "soon", 2: "calendar" };
function funnelPlaceOf(saved, split3 = false) {
  if (typeof saved === "number") return placeOfSplit(OLD_NUMBERS[saved] ?? "calendar", split3);
  if (saved === "projects") return "inbox";
  const known = [...FUNNEL_PLACES, ...SPLIT_FUNNEL_PLACES];
  return known.includes(saved) ? placeOfSplit(saved, split3) : "calendar";
}
var SHOWN_LISTS = { inbox: ["inbox", "backlog", "soon"], soon: ["soon", "day"], calendar: ["day"] };
var SPLIT_SHOWN_LISTS = {
  inbox: ["inbox", "backlog", "soonFar"],
  soonFar: ["soonFar", "soonNear"],
  soonNear: ["soonNear", "day"],
  calendar: ["day"]
};
function shownLists(place, split3) {
  const table = split3 ? SPLIT_SHOWN_LISTS : SHOWN_LISTS;
  return table[placeOfSplit(place, split3)] ?? [];
}
var SWIPE_FLICK_SPEED = 0.3;
function swipeLanding(moved4, distance, speed) {
  if (moved4 === 0) return 0;
  const shift = moved4 > 0 ? 1 : -1;
  if (Math.abs(speed) >= SWIPE_FLICK_SPEED) return Math.sign(speed) === shift ? shift : 0;
  return Math.abs(moved4) * 2 >= distance ? shift : 0;
}

// core/application/newTaskPlaces.ts
function sameKey(a, b) {
  return a === null || b === null ? a === b : keyId(a) === keyId(b);
}
function samePlacement2(a, b) {
  if (a === void 0 || b === void 0) return a === b;
  return a.kind === b.kind && (a.kind !== "date" || b.kind === "date" && a.date === b.date);
}
function sameNewPlace(a, b) {
  switch (a.kind) {
    case "list":
      return b.kind === "list" && a.list === b.list && a.group === b.group && a.date === b.date && sameKey(a.before, b.before);
    case "day":
      return b.kind === "day" && a.date === b.date && a.group === b.group && sameKey(a.before, b.before);
    case "subtask":
      return b.kind === "subtask" && sameKey(a.parent, b.parent) && sameKey(a.before, b.before);
    case "slot":
      return b.kind === "slot" && sameSlot(a.slot, b.slot);
    case "projects":
      return b.kind === "projects" && a.group === b.group && a.node === b.node && sameKey(a.before, b.before) && samePlacement2(a.placement, b.placement);
  }
}

// core/application/projectsEntry.ts
function projectsEntryLook(view) {
  if (!view) return { cards: [], sections: [], parts: [] };
  const cards = view.sections.flatMap((section) => section.rows.map((row) => ({ key: row.item.key, id: row.item.id, level: row.level, group: section.group })));
  const own = view.newTask;
  const first = own === null ? -1 : Math.max(0, view.sections.findIndex((s) => s.newTask !== null && sameNewTask(s.newTask, own)));
  const plusPart = first < 0 ? -1 : view.sections.findIndex((s, i) => i >= first && s.newTask !== null);
  return {
    cards,
    sections: view.sections.map((section) => section.group),
    parts: view.sections.map((section, i) => ({ group: section.group, newTask: section.newTask, plus: i === plusPart, end: endOf(section) }))
  };
}
function sameNewTask(a, b) {
  const project = a.project === null || b.project === null ? a.project === b.project : projectKey(a.project) === projectKey(b.project);
  return project && sameNewPlace(a.place, b.place);
}
var STAGE_RANK = { inbox: 0, backlog: 1, soonFar: 2, soon: 3, soonNear: 3, date: 3, today: 4, done: 5 };
var LIST_RANK = { inbox: 0, backlog: 1, soonFar: 2, soon: 3, soonNear: 3, now: 4 };
function endOf(section) {
  const place = section.newTask?.place;
  if (!place || place.kind !== "list") return null;
  const rank = place.date !== void 0 ? STAGE_RANK.date : LIST_RANK[place.list];
  return section.cards.find((card) => card.stage !== null && STAGE_RANK[card.stage.kind] > rank)?.item.key ?? null;
}
function placementOfNewTask(newTask2) {
  const place = newTask2?.place;
  if (!place || place.kind !== "list") return null;
  return place.date ? { kind: "date", date: place.date } : { kind: place.list };
}
function targetOf(section, placement, today, doc) {
  if (placement) {
    if (placement.kind === "soon") return { list: doc.daySoon(), date: null };
    if (placement.kind !== "date") return { list: placement.kind, date: null };
    const { list, date } = dayColumn(placement.date, today, doc.daySoon());
    return { list, date };
  }
  const place = section.newTask?.place;
  if (!place || place.kind !== "list") throw new StaleTaskError();
  return { list: place.list, date: place.date ?? null };
}
function listOf(item2) {
  return item2.list === "done" ? null : item2.list;
}
function projectsNewPlace(view, doc, entryOf, place, today) {
  const section = view.sections.find((s) => s.group === place.group);
  if (!section || !section.newTask && !place.placement) throw new StaleTaskError();
  const { list, date } = targetOf(section, place.placement, today, doc);
  const at = place.before === null ? section.cards.length : section.cards.findIndex((card) => samePlace(card.item.key, place.before));
  if (at < 0) throw new StaleTaskError();
  const dated = date === null ? {} : { date };
  const above = section.cards.slice(0, at).filter((card) => listOf(card.item) === list).pop();
  if (above) {
    const entry = entryOf(above.item.key);
    const next = doc.tasks(list).find((other) => other.index > entry.index && other.group === entry.group);
    return { kind: "list", list, group: entry.group, before: next ? keyOf(next) : null, ...dated };
  }
  const below = section.cards.slice(at).find((card) => listOf(card.item) === list);
  if (below) {
    const entry = entryOf(below.item.key);
    return { kind: "list", list, group: entry.group, before: keyOf(entry), ...dated };
  }
  return { kind: "list", list, group: null, before: null, ...dated };
}

// core/application/QuickEntry.ts
function zoneIndex(sections, zone) {
  return sections.indexOf(zone.group);
}
function endAbove(cards) {
  const first = cards.findIndex((card) => card.group === DECIDE_LATER_GROUP);
  return first < 0 ? cards.length : first;
}
function entryAt(drawing, place, section) {
  const { cards, sections } = drawing;
  if (sections.includes(DECIDE_LATER_GROUP) && place.group !== DECIDE_LATER_GROUP) {
    const above = { cards: cards.slice(0, endAbove(cards)), sections: sections.filter((name) => name !== DECIDE_LATER_GROUP) };
    return above.cards.length === 0 && above.sections.length === 0 ? { kind: "top" } : entryAt(above, { ...place, index: Math.min(place.index, above.cards.length) }, section);
  }
  if (!sections.some((name) => name !== null)) return place.index <= cards.length ? { kind: "in", section: 0, card: place.index, keepsPlate: true } : { kind: "end" };
  const at = zoneIndex(sections, place);
  if (at < 0) return place.group === null ? { kind: "top" } : { kind: "end" };
  const start3 = cards.findIndex((card2) => zoneIndex(sections, card2) >= at);
  const from = start3 < 0 ? cards.length : start3;
  let end = from;
  while (end < cards.length && cards[end].group === place.group) end++;
  const card = place.index >= from && place.index <= end ? place.index : end;
  return { kind: "in", section: at, card, keepsPlate: section };
}
function stackEntry(state, task) {
  if (!state || state.spot.kind !== "stack") return null;
  const { rows, newSubtask } = fullTree(task);
  const renaming = state.renaming;
  if (renaming) {
    if (samePlace(renaming.key, task.key)) return { at: { kind: "title" }, pending: [] };
    const index = rows.findIndex((row) => samePlace(row.item.key, renaming.key));
    return index < 0 ? null : { at: { kind: "row", index, level: rows[index].level }, pending: [] };
  }
  const parent = state.spot.parent;
  const place = samePlace(parent, task.key) ? newSubtask : rows.find((row) => samePlace(row.item.key, parent))?.newSubtask;
  if (!place) return null;
  return { at: { kind: "new", index: place.index, level: place.level }, pending: state.pending.map(({ text }) => ({ text, level: place.level })) };
}
function keptLabels(item2, draft) {
  const names = draft.labels;
  return names === void 0 ? item2.labels : item2.labels.filter((label) => names.includes(label.name));
}
function emptySession() {
  return { field: null, runs: {}, jobs: [], next: 0 };
}
function cardId(card) {
  return card?.id ?? card?.key.id ?? null;
}
function besideOf({ column, place }, cards, pending = []) {
  const under = pending.some((line) => line.level < place.level) ? void 0 : cards.slice(0, place.index).reverse().find((card) => card.level < place.level);
  return { column, index: place.index, above: cardId(cards[place.index - 1]), below: cardId(cards[place.index]), parent: cardId(under) };
}
function indexAmong(place, beside, onCard, cards, fromBelow) {
  const at = (id) => id === null ? -1 : cards.findIndex((card) => cardId(card) === id && card.group === place.group);
  const below = at(beside.below);
  if (onCard) return below < 0 ? place.index : below;
  if (beside.above !== null && cardId(cards[place.index - 1]) === beside.above) return place.index;
  const above = at(beside.above);
  if (above >= 0) {
    let index = above + 1;
    while (index < cards.length && cards[index].group === place.group && cards[index].level > place.level) index++;
    return index;
  }
  return below >= 0 && fromBelow ? below : place.index;
}
function topLevelAfter(cards, place) {
  let index = place.index;
  while (index < cards.length && cards[index].group === place.group && cards[index].level > 0) index++;
  return { ...place, index, level: 0 };
}
function listSpot(spot) {
  return spot.kind === "list" ? spot : null;
}
function keepsField(column) {
  return column === "projects";
}
var QuickEntry = class {
  constructor(tasks, look, session = emptySession(), emit = () => void 0, queued = () => void 0) {
    this.tasks = tasks;
    this.look = look;
    this.session = session;
    this.emit = emit;
    this.queued = queued;
    /** What the field may do, kept while it only changes its text or marks, which do not change where it may go. Not state: worked out again. */
    this.shifts = null;
  }
  get state() {
    const field = this.session.field;
    if (!field) return null;
    this.settle();
    const task = !field.section;
    const typed2 = this.tasks.draftMarks(field.labels);
    const marks = task ? typed2 : { ...typed2, tint: null, colors: [] };
    const shownPlace = task ? this.shownPlace(field) : null;
    const run2 = this.run(field.run);
    const shifts = this.mayShift(field);
    const ctx = {
      task,
      renaming: field.rename?.item ?? null,
      topLevel: this.topLevel(field),
      place: shownPlace !== null,
      labels: marks.tiles.labels.length,
      indents: task && listSpot(run2.spot) !== null,
      ...shifts,
      maySection: this.maySection(field)
    };
    const bar = this.bar(fieldActions(ctx), field, marks);
    const offered2 = new Set(bar.flatMap((group) => group.actions.map((action) => action.id)));
    const place = offered2.has("pickDate") ? shownPlace : null;
    return {
      bar,
      description: field.description ?? null,
      spot: run2.spot,
      text: field.text,
      labels: field.labels,
      repeat: field.repeat,
      pending: run2.pending.map(({ text, level }) => ({ text, level })),
      renaming: field.rename ? faced(field.rename) : null,
      indents: offered2.has("indent") || offered2.has("outdent"),
      ...shifts,
      section: offered2.has("newSection") ? field.section : null,
      marks,
      markable: offered2.has("label"),
      place,
      places: placeChoices(place, entryPlaces(this.tasks.funnel?.().split === true)),
      repeatable: offered2.has("repeat"),
      repeatDay: repeatDay(place && this.tasks.dayOfPlacement(place), this.look.today()),
      renamed: this.renamed,
      over: field.over ? { prefix: field.over.prefix, text: field.over.text, line: [field.over.prefix, plainText(field.over.text)].filter((part2) => part2 !== null).join(" ") } : null,
      project: offered2.has("project") ? this.projectButton(field.projects ?? []) : null,
      locksPanel: true
    };
  }
  /** The table's bar for the field, each button lit while what it sets is set. */
  bar(groups, field, marks) {
    const lit = {
      newSection: field.section,
      outdent: false,
      indent: false,
      label: marks.labels.length > 0,
      project: (field.projects ?? []).length > 0,
      repeat: field.repeat !== null,
      description: field.description != null,
      pickDate: false
    };
    return groups.map(({ group, actions }) => ({ group, actions: actions.map(({ id, disabled }) => ({ id, disabled, lit: lit[id] })) }));
  }
  /** The field writes a task of the top level: in a list at its first level, in a slot, or a rename of one. */
  topLevel(field) {
    const { spot } = this.run(field.run);
    if (field.rename) return !field.rename.item.isSubtask;
    if (spot.kind === "stack") return false;
    return spot.kind === "slot" || spot.place.level === 0;
  }
  projectButton(links) {
    return entryProjects(links, this.tasks.projects?.() ?? []);
  }
  /** Every rename entered and not yet written, in the order entered, whether the field is still open or not. */
  get renamed() {
    return this.session.jobs.flatMap((job) => job.kind === "rename" ? [{ id: job.item.id, key: job.item.key, text: job.draft.text, title: prefixedTitle(keptLabels(job.item, job.draft), plainText(job.draft.text)) }] : []);
  }
  /** The renamed task, whose card every list hides while the rename is open, wherever the field stands (§4.8). */
  get renaming() {
    const rename3 = this.session.field?.rename;
    return rename3 ? rename3.face ?? rename3.item.key : null;
  }
  /** What `column`'s list draws for the field: its gap, the texts waiting before it, and whether it is a section's name; null when it stands elsewhere. */
  /**
   * What `column`'s list draws for the field: none when it stands elsewhere. `drawn` is what the list is about to draw
   * (the look's cards and sections when left out); `at` is where among them the field stands.
   */
  listEntry(column, drawn) {
    const drawing = drawn ?? { cards: this.look.cards(column), sections: this.look.sections(column) };
    const state = this.state;
    const list = state && listSpot(state.spot);
    if (!state || !list || list.column !== column) return null;
    const section = state.section === true;
    return { place: list.place, pending: state.pending, section, at: entryAt(drawing, list.place, section) };
  }
  /** Where `task`'s full screen draws the field: none unless it stands in the stack of `task` or one of its subtasks. */
  stackEntry(task) {
    return stackEntry(this.state, task);
  }
  /** Where a task's full screen types under `parent` or renames it: the stack of its subtasks there, whatever list shows it. */
  stackSpot(parent) {
    return { kind: "stack", parent };
  }
  /** A double click on a list's free room: the field after the last card, in the last section, at the top level. */
  openAtEnd(column) {
    this.open(this.endOf(column));
  }
  /**
   * The plus tapped: the end of the part a shown list's plus types in (the Projects list's), else of the day column while
   * it shows, else of the first list shown (the window's left: Inbox, or This month beside This week), else of Inbox. A shown list that writes by parts with no part taking the plus (Done) opens nothing. Whether
   * a field opened, as `plusOpens` said before the tap.
   */
  openFromPlus() {
    const at = this.plusSpot();
    if (at) this.open(at);
    return at !== null;
  }
  /** A tap on the plus opens a field: false on a screen whose list writes by parts and has none that takes the plus (Done). */
  plusOpens() {
    return this.plusSpot() !== null;
  }
  plusSpot() {
    const shown3 = this.look.shown();
    for (const column of shown3) {
      const part2 = this.parts(column).find((p) => p.plus);
      if (part2) return this.spotIn(column, { kind: "task", group: part2.group, before: null });
    }
    if (shown3.some(keepsField)) return null;
    return this.endOf(shown3.includes("day") ? "day" : shown3.find((column) => column !== "projects") ?? "inbox");
  }
  /**
   * A double click on the free room above section `group`'s header: the field at the end of the part drawn above it, at
   * the top level; above the first section, the list's tasks outside any section (written above its first header).
   */
  openAbove(column, group) {
    const sections = this.look.sections(column);
    const at = sections.indexOf(group);
    this.openAt(column, { kind: "task", group: at > 0 ? sections[at - 1] : null, before: null });
  }
  /** The No tasks plate of empty section `group` tapped: the field of a new task in it. */
  openIn(column, group) {
    this.openAt(column, { kind: "task", group, before: null });
  }
  /** The plus let go at `place` of list `column` (the Projects list's `projectsPlace` drop): the field of a new task there. */
  openAt(column, place) {
    this.open(this.spotIn(column, place));
  }
  spotIn(column, asked) {
    const part2 = asked.kind === "task" ? this.parts(column).find((p) => p.group === asked.group && p.newTask !== null) : void 0;
    const place = part2 && asked.kind === "task" ? { ...asked, before: part2.end } : asked;
    const gap = gapOfPlace(this.look.cards(column), place);
    return { kind: "list", column, place: place.kind === "task" ? { ...gap, level: 0 } : gap };
  }
  /** A long tap on the timeline's free room let go: the field of a new task in that slot. */
  openSlot(slot) {
    this.open({ kind: "slot", slot });
  }
  /** The plus came to rest on `column` (null: off the lists) with `result`: the field opens where the drop showed; false where it opens nowhere. */
  openAtDrop(column, result) {
    const place = result && column ? placeOfDrop2(result) : null;
    if (column && place) this.open({ kind: "list", column, place: gapOfPlace(this.look.cards(column), place) });
    else if (result?.kind === "time") this.openSlot(this.tasks.newSlot(this.look.day(), result.start));
    else return false;
    return true;
  }
  /** Where a new subtask of `parent` is typed: last among its subtasks in the list that shows it (under card `row` where the list shows it twice), else last in its menu's stack. */
  subtaskSpot(parent, row) {
    const found = this.find(parent, row);
    const holder = found ? null : this.holder(parent);
    if (holder) {
      const card = this.look.cards(holder.column)[holder.index];
      return { kind: "list", column: holder.column, place: gapOfPlace(this.look.cards(holder.column), { kind: "subtask", parent: card.key, before: null }), unfold: parent };
    }
    if (!found) return { kind: "stack", parent };
    const cards = this.look.cards(found.column);
    const { level, group, id } = cards[found.index];
    if (row !== void 0 && id === row) return { kind: "list", column: found.column, place: { kind: "gap", index: subtreeEnd(cards.map((card) => card.level), found.index), level: level + 1, group } };
    return { kind: "list", column: found.column, place: gapOfPlace(cards, { kind: "subtask", parent, before: null }) };
  }
  /**
   * Where `item` is renamed: right before its card in the list that shows it, in its card's section of its project's part
   * where the list is grouped by project; else, opened from a menu's stack, there; else
   * over its card on the timeline; null when it shows nowhere the field can stand. A list that shows it twice (a task of two
   * projects by project): at its card `row`.
   */
  renameSpot(item2, inStack, row) {
    const found = this.find(item2.key, row) ?? (inStack ? null : this.holder(item2.key));
    if (found) {
      const card = this.look.cards(found.column)[found.index];
      return { kind: "list", column: found.column, place: { kind: "gap", index: found.index, level: card.level, group: card.group } };
    }
    if (inStack) return { kind: "stack", parent: item2.key };
    const slot = item2.slot ?? item2.drawnOn?.slot ?? null;
    return slot ? { kind: "slot", slot } : null;
  }
  /** `item` stands in Done, which no new task is typed in and `renameSpot` knows no place of: it is renamed on its card there, in its own stack (`stackSpot`). */
  renamesInDone(item2) {
    return item2.list === "done";
  }
  /**
   * The card a list shows a task folded away in, when it has none of its own: the deepest card of a task it sits under
   * (a folded result's, whose card shows its step).
   */
  holder(key) {
    let best = null;
    for (const column of this.lookOrder()) {
      this.look.cards(column).forEach((card, index) => {
        const k = card.key;
        const holds3 = k.section === key.section && k.index === key.index && k.path.length < key.path.length && k.path.every((i, n) => key.path[n] === i);
        if (holds3 && (best === null || k.path.length > best.depth)) best = { column, index, depth: k.path.length };
      });
      if (best) return best;
    }
    return best;
  }
  /** The card the field renaming `item` at `spot` stands in place of when the task has no card of its own there. */
  faceOf(item2, spot) {
    if (spot.kind === "list") {
      if (this.find(item2.key)) return void 0;
      const card = this.look.cards(spot.column)[spot.place.index];
      return card ? { ...card.key, ...(card.id ?? card.key.id) !== void 0 && { id: card.id ?? card.key.id } } : void 0;
    }
    return spot.kind === "slot" && item2.slot === null && item2.drawnOn ? item2.drawnOn.key : void 0;
  }
  /** A field at `spot`; one already open is finished first, as by a tap elsewhere. A rename's spot is the gap right before its own card. */
  open(given, renaming) {
    this.settle();
    if (this.session.field) this.save(this.session.field);
    const unfold = given.kind === "list" && !renaming ? given.unfold : void 0;
    const asked = given.kind === "list" ? { kind: "list", column: given.column, place: given.place } : given;
    const spot = renaming ? asked : this.outOfDecideLater(asked);
    const face = renaming ? this.faceOf(renaming, spot) : void 0;
    const rename3 = renaming ? { item: renaming, home: this.newRun(spot, true), moved: false, ...face && { face } } : null;
    const projects = renaming ? renaming.projects.map((p) => p.name) : namesOf(this.partProject(spot));
    const run2 = this.newRun(spot, renaming !== void 0);
    const over = renaming && face && spot.kind === "list" ? overOf2(renaming) : null;
    this.reset({ run: run2, text: renaming?.text ?? "", labels: renaming?.labels.map((l) => l.name) ?? [], repeat: renaming?.repeat ?? null, rename: rename3, section: false, projects, ...over && { over } });
    if (unfold) this.queue(run2, { id: this.jobId(), kind: "unfold", run: run2, key: unfold });
  }
  /**
   * The field's project becomes this one alone (its name; null: No project, none at all); the field stays where it is. A
   * folder is not taken (the field keeps its projects), unless the renamed task carries it already.
   */
  setProject(name) {
    const field = this.session.field;
    if (!field || !this.mayTake(field, name)) return;
    this.reset({ ...field, projects: namesOf(name) }, true);
  }
  /**
   * A project of the Project button's page tapped, as on the menu's page: on beside the field's others, or off when the
   * field has it. A folder is not taken, unless the renamed task carries it already.
   */
  toggleProject(name) {
    const field = this.session.field;
    if (!field) return;
    const own = field.projects ?? [];
    const has2 = own.some((p) => inProject(p, name));
    if (!has2 && !this.mayTake(field, name)) return;
    this.reset({ ...field, projects: has2 ? own.filter((p) => !inProject(p, name)) : [...own, name] }, true);
  }
  /**
   * Description on the bar: the line under the title opens for the caret, holding a renamed task's own description, else
   * empty; one open stays as it is. Only where the bar offers it.
   */
  openDescription() {
    const field = this.session.field;
    if (!field || field.description != null || !this.offers("description")) return;
    this.reset({ ...field, description: field.rename?.item.description ?? "" }, true);
  }
  /** The small line's field typed (a folded card's step renamed on it): its text, written with the step's by Enter or a tap away. */
  typeOver(text) {
    const field = this.session.field;
    if (field?.over) this.reset({ ...field, over: { ...field.over, text } }, true);
  }
  /** The description's line typed: its text, written with the title by Enter or a tap away. */
  typeDescription(text) {
    const field = this.session.field;
    if (field && field.description != null) this.reset({ ...field, description: text }, true);
  }
  /** Whether the bar offers `id` now. */
  offers(id) {
    return this.state?.bar.some((group) => group.actions.some((action) => action.id === id)) ?? false;
  }
  /** A project the field may take: none, any but a folder, or a folder the renamed task carries already. */
  mayTake(field, name) {
    const held = field.rename?.item.projects.some((p) => inProject(p.name, name)) ?? false;
    return held || !isFolderRef(name, this.tasks.projects?.() ?? []);
  }
  type(text) {
    const field = this.session.field;
    if (field) this.reset({ ...field, text }, true);
  }
  setLabels(labels) {
    const field = this.session.field;
    if (field) this.reset({ ...field, labels }, true);
  }
  /** A label's tile tapped: on when the task is not written with it, else off. */
  toggleLabel(name) {
    const state = this.state;
    if (!state) return;
    const chosen = state.marks.labels.map((l) => l.name);
    this.setLabels(chosen.includes(name) ? chosen.filter((n) => n !== name) : [...chosen, name]);
  }
  /** A subtask's field takes no rule: a repeat is its whole task's. */
  setRepeat(rule) {
    const field = this.session.field;
    if (field && this.topLevel(field)) this.reset({ ...field, repeat: rule }, true);
  }
  indent(delta) {
    const place = this.shifted(delta);
    const field = this.session.field;
    const run2 = field && this.run(field.run);
    const list = run2 && listSpot(run2.spot);
    if (!place || !run2 || !list) return;
    run2.spot = { ...list, place };
    this.reset(this.topLevel(field) ? field : { ...field, repeat: null });
  }
  /**
   * The field switches between a task and a section's name. A section stands between tasks of the top level: the field
   * goes there, past the subtasks of the task above it.
   */
  toggleSection() {
    const field = this.session.field;
    const list = field && listSpot(this.run(field.run).spot);
    if (!field || !list || !this.maySection(field)) return;
    const section = !field.section;
    const run2 = section && list.place.level > 0 ? this.newRun(this.outOfDecideLater({ ...list, place: topLevelAfter(this.look.cards(list.column), list.place) })) : field.run;
    this.reset({ ...field, run: run2, section });
  }
  enter() {
    const field = this.session.field;
    if (!field) return;
    this.settle();
    if (field.rename) this.enterRename(field, field.rename);
    else if (field.section) this.enterSection(field);
    else if (this.blank(field.text)) this.enterBlank();
    else this.enterTask(field);
  }
  /** A tap elsewhere: the text is kept as by Enter, and the field closes. */
  blur() {
    const field = this.session.field;
    if (!field) return;
    this.save(field);
    this.reset(null);
  }
  /** The field's own text goes; what Enter already sent is still written. */
  escape() {
    this.reset(null);
  }
  /**
   * A place chosen in the bar: the field goes to the end of that place's column at once, a renamed task with it. What it
   * answers: the column, and the day the day column must open when the place is another day than it shows; null when
   * the place is the one the field already has, which changes nothing.
   */
  choosePlace(placement) {
    const field = this.session.field;
    if (!field) return null;
    const shown3 = this.shownPlace(field);
    if (shown3 && samePlacement(shown3, placement)) return null;
    const rename3 = field.rename && { ...field.rename, moved: true };
    const list = listSpot(this.run(field.run).spot);
    if (list && keepsField(list.column)) {
      this.reset({ ...field, rename: rename3, placement });
      return { column: list.column, day: null };
    }
    const column = placement.kind === "now" || placement.kind === "date" ? "day" : placement.kind;
    this.reset({ ...field, rename: rename3, run: this.newRun(this.endOf(column)) });
    const day = this.tasks.dayOfPlacement(placement);
    return { column, day: day === null || day === this.look.day() ? null : day };
  }
  /** The field, its text and marks, at the end of `column`; what was entered at the old spot is still written there. */
  moveToEnd(column) {
    const field = this.session.field;
    if (field) this.reset({ ...field, run: this.newRun(this.endOf(column)) });
  }
  /**
   * Where a task written in `column` goes: a list's place, the day column's on the day it shows, or a place of the
   * Projects list, which the service reads off the screen when it writes (`placement`: the one chosen in the bar there).
   */
  placeOf(column, result, placement) {
    if (result.kind === "subtask") return { kind: "subtask", parent: result.parent, before: result.before };
    const { group, before } = result;
    switch (column) {
      case "projects": {
        const node = this.look.filter?.()?.node;
        return { kind: "projects", group, before, ...placement && { placement }, ...node !== void 0 && { node } };
      }
      case "day":
        return { kind: "day", date: this.look.day(), group, before };
      default:
        return { kind: "list", list: column, group, before };
    }
  }
  /** `place`, or the end of the tasks outside any section when its section left the list since (renamed or removed elsewhere): what was typed is written all the same. */
  inShown(column, place) {
    if (column === "projects" || place.kind !== "task" || place.group === null || place.group === DECIDE_LATER_GROUP) return place;
    const { group } = place;
    const shown3 = this.look.sections(column).includes(group) || this.look.cards(column).some((card) => card.group === group);
    return shown3 ? place : { kind: "task", group: null, before: null };
  }
  /** A slot of the field. */
  slotPlace(slot) {
    return { kind: "slot", slot };
  }
  job(id) {
    const job = this.session.jobs.find((j) => j.id === id);
    if (!job) throw new Error(`Task Calendar: no entry job ${id}`);
    return job;
  }
  /**
   * The service call job `id` is, read when the lists show every write before it: a task at the level it was entered at,
   * as far as the cards then allow, with the field's project (a subtask's is its parent's: none); a rename by the key the
   * lists give the task then; a section at the top level where the field stood. Null when it is nothing to write. A slot
   * takes no rule.
   */
  call(id) {
    const job = this.job(id);
    this.settle(void 0, true);
    switch (job.kind) {
      case "create": {
        const { line } = job;
        const { spot } = this.run(job.run);
        job.landing = null;
        switch (spot.kind) {
          case "slot":
            return { method: "createInPlace", args: withDescription([line.text, this.slotPlace(spot.slot), line.repeat, line.labels, projectArg(line.projects)], line) };
          case "stack":
            return { method: "createInPlace", args: withDescription([line.text, { kind: "subtask", parent: this.keyNow(spot.parent), before: null }, null, line.labels], line) };
          case "list": {
            const cards = this.look.cards(spot.column);
            const place = fitLevel(cards, { ...spot.place, level: line.level });
            job.landing = spot.column;
            const at = this.placeOf(spot.column, this.inShown(spot.column, placeOfGap(cards, place)), line.placement);
            const filter = this.look.filter?.()?.node ?? null;
            if (at.kind === "subtask") return { method: "createInPlace", args: withDescription([line.text, at, null, line.labels], line) };
            return { method: "createInPlace", args: withDescription(filter !== null && at.kind !== "projects" ? [line.text, at, line.repeat, line.labels, projectArg(line.projects), filter] : [line.text, at, line.repeat, line.labels, projectArg(line.projects)], line) };
          }
        }
        break;
      }
      case "rename":
        return { method: "edit", args: [this.keyAt(job.home, job.item), job.draft] };
      case "retitle":
        return { method: "rename", args: [job.key, job.text] };
      case "unfold":
        return { method: "unfoldAbove", args: [job.key] };
      case "section": {
        const at = this.placeOf(job.column, this.inShown(job.column, placeOfGap(this.look.cards(job.column), { ...job.place, level: 0 })));
        return at.kind === "list" || at.kind === "day" ? { method: "createSection", args: [job.name, at] } : null;
      }
    }
  }
  /**
   * A task job's line is written and the lists are about to draw it (`coming`: the cards each column draws then). It
   * leaves the queue, and the places at or past its card move down, in the very drawing that shows its card: where the
   * lists draw the task the file holds (`created`, the key the write gave), which its rules may have put elsewhere.
   */
  /** `created`: the task the write made, its key, or with its id (`createWithId`), which finds its card whatever wrote since. */
  shown(id, created, coming) {
    const job = this.job(id);
    if (job.kind !== "create") return;
    const held = this.session.field?.run ?? null;
    const was = held === null ? null : this.run(held).spot;
    if (job.landing && created) this.landed(job.landing, created, coming(job.landing), job.run);
    this.run(job.run).pending.shift();
    job.shown = true;
    this.shifts = null;
    const now = this.session.field?.run ?? null;
    if (held !== null && (held === job.run || now !== held || this.run(held)?.spot !== was)) this.emit(this.state, true);
  }
  /** A task job ended without its line shown (its write failed): the line stops waiting under the cards. */
  unshown(id) {
    const job = this.job(id);
    if (job.kind !== "create" || job.shown) return;
    this.run(job.run).pending.shift();
    this.shifts = null;
    if (job.run === this.session.field?.run) this.changed();
  }
  /** Job `id` ended, written or not: its spot no longer follows the cards for it. */
  done(id) {
    const job = this.job(id);
    if (job.kind === "unfold") this.unfolded(job);
    this.release(job.kind === "rename" || job.kind === "retitle" ? job.home : job.run);
    this.session.jobs.splice(this.session.jobs.indexOf(job), 1);
  }
  /**
   * The lists show the task unfolded: the field typing its subtask goes last among its subtasks there. Still folded away
   * (the write failed), the field closes rather than type a subtask of the card it stood under.
   */
  unfolded(job) {
    const run2 = this.run(job.run);
    if (!run2 || this.session.field?.run !== job.run) return;
    const at = this.find(job.key);
    if (!at) return this.reset(null);
    run2.spot = { kind: "list", column: at.column, place: gapOfPlace(this.look.cards(at.column), { kind: "subtask", parent: job.key, before: null }) };
    this.shifts = null;
    this.changed();
  }
  run(id) {
    return this.session.runs[id];
  }
  newRun(spot, onCard = false) {
    const id = `r${this.session.next++}`;
    const list = listSpot(spot);
    this.session.runs[id] = { spot, pending: [], holds: 0, ...onCard && { onCard }, ...list && { beside: besideOf(list, this.look.cards(list.column)) } };
    return id;
  }
  /**
   * Every place in a list where it now stands: the list may have changed elsewhere (Sync, an agent, by hand) since the
   * place was set. `coming`: the cards one column is about to draw. A place at its section's start is found by the card
   * under it only once no typed task may stand between them unseen (`written`: the writes so far are drawn).
   */
  settle(coming, written = !this.session.jobs.some((job) => job.kind === "create" && !job.shown)) {
    for (const run2 of Object.values(this.session.runs)) {
      const list = listSpot(run2.spot);
      if (!list || coming && coming.column !== list.column) continue;
      const cards = coming?.cards ?? this.look.cards(list.column);
      const { beside } = run2;
      if (beside && beside.column === list.column && beside.index === list.place.index) {
        const index = indexAmong(list.place, beside, run2.onCard === true, cards, written);
        const orphan = !run2.onCard && typeof beside.parent === "string" && !cards.some((card) => cardId(card) === beside.parent);
        if (index === list.place.index && !orphan) continue;
        run2.spot = { ...list, place: { ...list.place, index } };
        if (orphan) this.orphaned(run2, cards);
        this.shifts = null;
      }
      run2.beside = besideOf(run2.spot, cards, run2.pending);
    }
  }
  /** The task the place is under left the list: its subtask becomes a task of the list there, never a subtask of the card that stands above now. */
  orphaned(run2, cards) {
    const { column, place } = run2.spot;
    run2.spot = { kind: "list", column, place: topLevelAfter(cards, place) };
    const up = (line) => ({ ...line, level: Math.max(0, line.level - place.level) });
    run2.pending.splice(0, run2.pending.length, ...run2.pending.map(up));
    for (const job of this.session.jobs) if (job.kind === "create" && !job.shown && this.run(job.run) === run2) job.line = up(job.line);
  }
  hold(id) {
    this.run(id).holds++;
  }
  release(id) {
    const run2 = this.run(id);
    if (!run2) return;
    run2.holds--;
    if (run2.holds <= 0) delete this.session.runs[id];
  }
  maySection(field) {
    const list = listSpot(this.run(field.run).spot);
    return !field.rename && list !== null && this.look.sectioned(list.column);
  }
  mayShift(field) {
    const list = listSpot(this.run(field.run).spot);
    if (field.rename || field.section || !list) return { canIndent: false, canOutdent: false };
    const cards = this.look.cards(list.column);
    const { spot } = this.run(field.run);
    const kept = this.shifts;
    if (kept?.cards === cards && kept.spot === spot) return { canIndent: kept.indent, canOutdent: kept.outdent };
    const shifts = { cards, spot, indent: this.shiftedRun(field.run, cards, 1) !== null, outdent: this.shiftedRun(field.run, cards, -1) !== null };
    this.shifts = shifts;
    return { canIndent: shifts.indent, canOutdent: shifts.outdent };
  }
  /** The place button: a subtask's field, new or renamed, has none, nor does one off the lists. */
  shownPlace(field) {
    const list = listSpot(this.run(field.run).spot);
    if (!list) return null;
    if (field.rename) return field.rename.item.isSubtask ? null : this.placement(field);
    if (list.place.level > 0) return null;
    return field.placement ?? this.listPlacement(list);
  }
  /** Where a renamed task goes: where it was, until a place is chosen in the bar. */
  placement(field) {
    if (field.placement) return field.placement;
    const item2 = field.rename?.item ?? null;
    const list = listSpot(this.run(field.run).spot);
    if (list && (field.rename?.moved || !item2)) return this.listPlacement(list);
    return item2 ? this.tasks.placementOf(item2) : this.columnPlacement("day");
  }
  /** Where a new task at `spot` goes: its column's place, or what its part writes where the list decides that itself. */
  listPlacement(spot) {
    if (spot.column !== "projects") return this.columnPlacement(spot.column);
    return placementOfNewTask(this.partAt(spot)?.newTask ?? null) ?? { kind: "inbox" };
  }
  columnPlacement(column) {
    return column === "day" ? this.tasks.placementOfDay(this.look.day()) : { kind: column };
  }
  parts(column) {
    return this.look.parts?.(column) ?? [];
  }
  /** The part a list spot stands in, where its list decides what a new task writes. */
  partAt(spot) {
    return this.parts(spot.column).find((part2) => part2.group === spot.place.group) ?? null;
  }
  /** The project a new task's field opened at `spot` starts with: its part's, where the list has parts; elsewhere the filter's; none without one. */
  partProject(spot) {
    const list = listSpot(spot);
    if (list && this.parts(list.column).length > 0) return this.partAt(list)?.newTask?.project ?? null;
    return this.look.filter?.()?.project ?? null;
  }
  /** The lists a task is looked for in: the shown ones first, then every other the entry knows. */
  lookOrder() {
    const shown3 = this.look.shown();
    return [...shown3, ...ENTRY_LISTS.filter((c) => !shown3.includes(c))];
  }
  /** Nothing is typed in the Decide later section: a line of its top level goes to the end of the last section above it. */
  outOfDecideLater(spot) {
    return spot.kind === "list" && spot.place.group === DECIDE_LATER_GROUP && spot.place.level === 0 ? this.endOf(spot.column) : spot;
  }
  /** After the last card, in the last section, at the top level, Decide later's aside; with `project`, of that project's part where the list draws one. */
  endOf(column) {
    const sections = this.look.sections(column).filter((name) => name !== DECIDE_LATER_GROUP);
    const group = sections.length > 0 ? sections[sections.length - 1] : null;
    return { kind: "list", column, place: { kind: "gap", index: endAbove(this.look.cards(column)), level: 0, group } };
  }
  find(key, row) {
    for (const column of this.lookOrder()) {
      const cards = this.look.cards(column);
      const own = row === void 0 ? -1 : cards.findIndex((card) => card.id === row && samePlace(card.key, key));
      const index = own >= 0 ? own : cards.findIndex((card) => samePlace(card.key, key));
      if (index >= 0) return { column, index };
    }
    return null;
  }
  /** Saved, then a new line under the task; a blank text cancels the rename. */
  enterRename(field, rename3) {
    const list = listSpot(this.run(field.run).spot);
    if (this.blank(field.text)) this.reset(null);
    else {
      this.saveRename(field, rename3);
      const under = list && !rename3.face && this.outOfDecideLater(this.under(list, rename3.item));
      this.reset(under ? { run: this.newRun(under), text: "", labels: [], repeat: null, rename: null, section: false, projects: namesOf(this.partProject(under)) } : null);
    }
  }
  /** The section goes to the queue and the field closes; a blank name writes nothing. */
  enterSection(field) {
    this.createSection(field);
    this.reset(null);
  }
  /** As in Obsidian: a level shallower, and the end of the entry where it can go no shallower. */
  enterBlank() {
    if (this.shifted(-1)) this.indent(-1);
    else this.reset(null);
  }
  /** The task goes to the queue; the next field opens at once, without labels or a repeat. A slot takes one task only. */
  enterTask(field) {
    this.create(field);
    const ends = this.run(field.run).spot.kind === "slot";
    this.reset(ends ? null : { ...field, text: "", labels: [], repeat: null, description: null });
  }
  /** The field becomes `field` (none: closed); the runs it stands on are held while it does. `sameShifts`: only its text or marks changed. */
  reset(field, sameShifts = false) {
    const old = this.session.field;
    for (const run2 of runsOf(field)) this.hold(run2);
    for (const run2 of runsOf(old)) this.release(run2);
    this.session.field = field;
    if (!sameShifts) this.shifts = null;
    this.changed();
  }
  save(field) {
    if (field.section) return this.createSection(field);
    if (this.blank(field.text)) return;
    if (field.rename) this.saveRename(field, field.rename);
    else this.create(field);
  }
  /** Edits by the key the lists give the task when the job runs: the one read at the open may have gone stale. The task's own rule and labels, the same in the field, are left as the file has them. */
  saveRename(field, { item: item2, home }) {
    const own = item2.projects.map((p) => p.name);
    const projects = field.projects === void 0 || sameProjects(own, field.projects) ? {} : { projects: field.projects };
    const description = field.description != null && field.description !== (item2.description ?? "") ? field.description : null;
    const draft = { text: field.text, placement: this.placement(field), ...!sameNames(field.labels, item2.labels.map((l) => l.name)) && { labels: field.labels }, ...!sameRule(field.repeat, item2.repeat) && { repeat: field.repeat }, ...projects, ...description !== null && { description } };
    this.queue(home, { id: this.jobId(), kind: "rename", home, item: item2, draft });
    const over = field.over;
    if (over && !this.blank(over.text) && over.text.trim() !== over.was.trim()) this.queue(home, { id: this.jobId(), kind: "retitle", home, key: over.key, text: over.text });
  }
  /** `#### name` queued where the field stands; always at the top level. */
  createSection(field) {
    const name = field.text.trim();
    const list = listSpot(this.run(field.run).spot);
    if (name === "" || !list) return;
    this.queue(field.run, { id: this.jobId(), kind: "section", run: field.run, name, column: list.column, place: list.place });
  }
  /** The renamed task's key as the lists show it now: the card at its place while that is still it. */
  keyAt(home, item2) {
    const run2 = this.run(home);
    const list = run2 && listSpot(run2.spot);
    if (!list) return item2.key;
    const card = this.look.cards(list.column)[list.place.index];
    return card && sameLine(card.key, item2.key) ? card.key : item2.key;
  }
  /** A task's key as the lists show it now, its line perhaps changed elsewhere since `key` was read; `key` itself where no list shows it. */
  keyNow(key) {
    if (key.id === void 0) return key;
    for (const column of this.lookOrder()) {
      const card = this.look.cards(column).find((shown3) => cardId(shown3) === key.id);
      if (card) return card.key;
    }
    return key;
  }
  /** The field's text queued at its run, waiting under the cards until the lists show it written. */
  create(field) {
    const run2 = this.run(field.run);
    const line = { text: field.text, labels: field.labels, repeat: field.repeat, level: listSpot(run2.spot)?.place.level ?? 0, projects: field.projects ?? [], description: typedDescription(field.description), ...field.placement && { placement: field.placement } };
    run2.pending.push(line);
    this.queue(field.run, { id: this.jobId(), kind: "create", run: field.run, line });
  }
  /** A job for `run`, which keeps following the cards that land until the job is done. */
  queue(run2, job) {
    this.hold(run2);
    this.session.jobs.push(job);
    this.queued(job);
  }
  jobId() {
    return `j${this.session.next++}`;
  }
  /**
   * The places at or past the created task's card move down, when `column` is to show it among `cards`. A key gone stale
   * because another write or a sync landed between the create and this read finds no card: the field then stays where it
   * is, as for a task put elsewhere. A subtask typed under a folded task unfolds it: the subtasks now shown above the
   * card move those places down too. The place it was typed at (`by`), found outside
   * its section in a list changed elsewhere, goes on right under the card.
   */
  landed(column, created, cards, by) {
    const key = "key" in created ? created.key : created;
    const id = "key" in created ? created.id : created.id;
    const index = cards.findIndex((card) => {
      const own = card.id ?? card.key.id;
      return id !== void 0 && own !== void 0 ? own === id : samePlace(card.key, key) && sameLine(card.key, key);
    });
    if (index < 0) return;
    this.settle({ column, cards: cards.filter((_, i) => i !== index) }, true);
    const place = listSpot(this.run(by).spot)?.place;
    const above = cards.slice(place?.index ?? index, index);
    const { level, group } = cards[index];
    const unfolded3 = level > 0 && above.every((card) => card.level >= level) ? above.length : 0;
    const astray = place !== void 0 && place.group === group && cards[place.index]?.group !== group;
    for (const run2 of Object.values(this.session.runs)) {
      const list = listSpot(run2.spot);
      if (!list || list.column !== column) continue;
      if (astray && run2 === this.run(by)) {
        run2.spot = { ...list, place: { ...list.place, index: index + 1 } };
        continue;
      }
      if (list.place.index < index - unfolded3) continue;
      run2.spot = { ...list, place: { ...list.place, index: list.place.index + unfolded3 + 1 } };
    }
    for (const run2 of Object.values(this.session.runs)) {
      const list = listSpot(run2.spot);
      if (list?.column === column) run2.beside = besideOf(list, cards);
    }
  }
  /** Right under a renamed task at its level, or its first subtask when it shows some: nothing may stand between a task and them. */
  under(spot, item2) {
    const { place } = spot;
    const shown3 = item2.subtasks.length > 0 && !item2.collapsed;
    return { ...spot, place: { ...place, index: place.index + 1, level: place.level + (shown3 ? 1 : 0) } };
  }
  /** The field's place a level deeper or shallower; null when the cards around forbid it, or the field does not move (a rename, a slot, a stack). */
  shifted(delta) {
    const field = this.session.field;
    const list = field && listSpot(this.run(field.run).spot);
    if (!field || field.rename || !list) return null;
    return this.shiftedRun(field.run, this.look.cards(list.column), delta);
  }
  /** The run's place a level deeper or shallower, bound by `cards` with the texts entered there standing in before it. */
  shiftedRun(id, cards, delta) {
    const run2 = this.run(id);
    const list = listSpot(run2.spot);
    if (!list) return null;
    const { place } = list;
    const unwritten = run2.pending.map((line) => ({ level: line.level, group: place.group }));
    const shown3 = [...cards.slice(0, place.index), ...unwritten, ...cards.slice(place.index)];
    const shifted = shiftLevel(shown3, { ...place, index: place.index + unwritten.length }, delta);
    return shifted && !(place.group === DECIDE_LATER_GROUP && shifted.level === 0) ? { ...place, level: shifted.level } : null;
  }
  blank(text) {
    return this.tasks.isBlank(text);
  }
  changed() {
    this.emit(this.state);
  }
};
function placeOfDrop2(result) {
  switch (result.kind) {
    case "list":
      return { kind: "task", group: null, before: result.before };
    case "group":
      return { kind: "task", group: result.group, before: result.before };
    case "nest":
      return { kind: "subtask", parent: result.parent, before: result.before };
    case "place":
      return result.place ?? { kind: "task", group: null, before: null };
    default:
      return null;
  }
}
function entryProject(link2, known) {
  return entryProjects(namesOf(link2), known);
}
function entryProjects(links, known) {
  const refs = links.flatMap((link2) => refOf(link2, known) ?? []);
  return { page: projectPage([refs], known.map((project) => ({ project, depth: project.path.length - 1 }))), lit: links.length > 0 };
}
function namesOf(link2) {
  return link2 === null ? [] : [link2];
}
function projectArg(projects) {
  if (!projects || projects.length === 0) return null;
  return projects.length === 1 ? projects[0] : projects;
}
function withDescription(args, line) {
  if (!line.description) return args;
  return [args[0], args[1], args[2], args[3], args[4] ?? null, args[5] ?? null, line.description];
}
function typedDescription(text) {
  return text != null && text.trim() !== "" ? text : null;
}
function sameProjects(a, b) {
  return a.length === b.length && a.every((name, i) => inProject(name, b[i]));
}
function isFolderRef(name, known) {
  return name !== null && known.some((ref) => ref.folder && projectKey(ref.name) === projectKey(name));
}
function refOf(link2, known) {
  if (link2 === null) return null;
  const name = projectName(link2);
  return known.find((ref) => projectKey(ref.name) === projectKey(name)) ?? { name, path: [name], note: null, canOpenNote: false, mark: true, folder: false };
}
function overOf2(step) {
  const drawn = step.drawnOn;
  if (!drawn || step.parentKey === null || step.parentText === null) return null;
  const prefix = samePlace(step.parentKey, drawn.key) ? null : `${drawn.title} ›`;
  return { key: step.parentKey, prefix, was: step.parentText, text: step.parentText };
}
function faced(rename3) {
  const { item: item2, face } = rename3;
  return face ? { ...item2, key: face, id: face.id ?? item2.id } : item2;
}
function runsOf(field) {
  if (!field) return [];
  return field.rename ? [field.run, field.rename.home] : [field.run];
}
function sameNames(a, b) {
  return a.length === b.length && a.every((name, i) => name === b[i]);
}

// core/application/stackedRows.ts
function stackedRows(wanted, room, least2) {
  if (wanted.length === 0) return [];
  const asked = wanted.map((height) => Math.max(height, least2));
  if (asked.reduce((sum, height) => sum + height, 0) <= room) return asked;
  const heights = [...asked];
  let left = Math.max(room, least2 * asked.length);
  const open = asked.map((_, i) => i).sort((a, b) => asked[a] - asked[b]);
  while (open.length > 0) {
    const share = left / open.length;
    const first = open[0];
    if (asked[first] > share) {
      for (const i of open) heights[i] = share;
      return heights;
    }
    heights[first] = asked[first];
    left -= asked[first];
    open.shift();
  }
  return heights;
}
function stackedLists(lists, room, fade) {
  const wanted = lists.map((list) => list.wanted);
  if (wanted.reduce((sum, height) => sum + height, 0) <= room) return wanted;
  const least2 = lists.map((list) => Math.min(list.wanted, (list.stops[0] ?? list.wanted) + fade));
  const heights = stackedRows(wanted, room, 0).map((height, i) => Math.max(least2[i], snapped(lists[i], height, fade)));
  let left = room - heights.reduce((sum, height) => sum + height, 0);
  for (; ; ) {
    const steps = lists.map((list, i) => grown(list, heights[i], fade) - heights[i]);
    const next = steps.reduce((best, step, i) => step > 0 && step <= left && (best < 0 || step < steps[best]) ? i : best, -1);
    if (next < 0) return heights;
    heights[next] += steps[next];
    left -= steps[next];
  }
}
function snapped(list, height, fade) {
  if (height >= list.wanted) return list.wanted;
  return list.stops.map((stop2) => stop2 + fade).filter((end) => end <= height && end < list.wanted).pop() ?? 0;
}
function grown(list, height, fade) {
  const end = list.stops.map((stop2) => stop2 + fade).find((at) => at > height) ?? list.wanted;
  return Math.min(end, list.wanted);
}

// core/application/listWidth.ts
var LIST_WIDTHS = { min: 110, max: 280 };
var DEFAULT_LIST_SHARE = 0.5;
function listWidths(share, viewWidth, dividerWidth) {
  const columns = viewWidth - dividerWidth;
  const max = Math.max(LIST_WIDTHS.max, columns - LIST_WIDTHS.min);
  return { width: Math.min(max, Math.max(LIST_WIDTHS.min, share * columns)), min: LIST_WIDTHS.min, max, center: columns / 2 };
}
function listShareOf(width, viewWidth, dividerWidth) {
  return width / (viewWidth - dividerWidth);
}
function treeWidths(viewWidth, dividerWidth) {
  return listWidths(0, viewWidth, dividerWidth);
}
var CAREFUL_SPEED = 0.08;
function dividerAt(wanted, widths) {
  return Math.min(widths.max, Math.max(widths.min, Math.round(wanted)));
}
function allColumnsWidths(share, viewWidth, dividerWidth, lists = 3) {
  const room = viewWidth - lists * dividerWidth;
  const max = Math.max(LIST_WIDTHS.min, (room - LIST_WIDTHS.min) / lists);
  const width = Math.min(max, Math.max(LIST_WIDTHS.min, share * room / (1 + (lists - 1) * share)));
  return { width, min: LIST_WIDTHS.min, max, center: room / (lists + 1) };
}
function allColumnsShare(width, viewWidth, dividerWidth, lists = 3) {
  const timeline = viewWidth - lists * dividerWidth - lists * width;
  return width + timeline > 0 ? width / (width + timeline) : 0.5;
}
function allColumnsDividerAt(width, dividerWidth, lists = 3) {
  return lists * width + (lists - 1) * dividerWidth;
}
function allColumnsWidthAt(at, dividerWidth, lists = 3) {
  return (at - (lists - 1) * dividerWidth) / lists;
}

// core/application/dayLabels.ts
var WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var WORDS = { today: "Today", tomorrow: "Tomorrow", yesterday: "Yesterday" };
function dayTitle(date, relation, today) {
  if (relation !== "other") return WORDS[relation];
  const { year, month, day } = partsOf(date);
  const base = `${WEEKDAYS[weekdayOf(date)]}, ${day} ${MONTHS[month - 1]}`;
  return year === partsOf(today).year ? base : `${base} ${year}`;
}
function dayMonth(date) {
  const { month, day } = partsOf(date);
  return `${day} ${MONTHS[month - 1]}`;
}
function dueLabel(date) {
  const { month, day } = partsOf(date);
  return { day: String(day), month: MONTHS[month - 1].toUpperCase() };
}

// core/application/projectsLift.ts
function originOf(item2) {
  if (item2.list === "done") return null;
  if (item2.slot !== null) return "timeline";
  if (item2.list === "now" || isSoon(item2.list) && item2.dueDate !== null) return "day";
  return item2.list;
}
function liftedOf(item2) {
  return { id: item2.id, list: item2.list, origin: originOf(item2) };
}
function dropOf(item2, from) {
  return { key: item2.key, from, lifted: liftedOf(item2) };
}

// core/application/taskPlaces.ts
function placeOfScreen(screen, today) {
  if (screen.kind === "list") return { kind: screen.list };
  return { kind: screen.date === today ? "today" : "day", date: screen.date };
}
function placeOfTask(section, task, open, today, boundary) {
  if (!open) return { kind: "done" };
  return placeOfScreen(taskScreen(section, dayOfTask(section, task, today, boundary)), today);
}
function funnelRank(place) {
  const ranks = { inbox: "0", backlog: "1", soon: "2", soonFar: "21", soonNear: "22", today: "3", day: "4", done: "5" };
  return "date" in place ? `${ranks[place.kind]}${place.date}` : ranks[place.kind];
}

// core/application/topicFilter.ts
var TOPIC_PREFIX = "topic:";
var NODE_AFTER = "|";
function topicNode(topic, node) {
  return `${TOPIC_PREFIX}${topic.run}${NODE_AFTER}${node ?? "all"}`;
}
function isTopicNode(filter) {
  return typeof filter === "string" && filter.startsWith(TOPIC_PREFIX);
}
function baseNode(filter) {
  if (!isTopicNode(filter)) return filter;
  const at = filter.indexOf(NODE_AFTER);
  return at < 0 ? "all" : filter.slice(at + 1);
}
function topicFound(filter, state) {
  if (!isTopicNode(filter) || !state.topic) return null;
  return new Set(state.topic.found.map((task) => task.id));
}
function topicShows(found) {
  return (entry) => flatten([entry]).some((each) => found.has(each.id));
}
function topicStarted(state, text, ids, doc) {
  const found = tasksOf(doc, ids);
  const words = text.trim();
  if (found.length === 0 || words === "") return topicCleared(state);
  return { ...state, topic: { text: words, run: (state.topic?.run ?? 0) + 1, found } };
}
function topicCleared(state) {
  if (state.topic === void 0) return state;
  const { topic: _gone, ...rest } = state;
  return rest;
}
function topicFollowed(state, before, after) {
  if (!state.topic) return state;
  const old = new Set(flatten(before.allTasks()).map((entry) => entry.id));
  const made = flatten(after.allTasks()).filter((entry) => !old.has(entry.id));
  const known = new Set(state.topic.found.map((task) => task.id));
  const joined2 = [...state.topic.found, ...made.filter((entry) => !known.has(entry.id)).map(taskOf)];
  return withFound(state, linesIn(joined2, after));
}
function topicLines(state, doc) {
  return state.topic ? withFound(state, linesIn(state.topic.found, doc)) : state;
}
function topicRestored(state, doc) {
  if (!state.topic) return state;
  const lines = new Set(state.topic.found.map((task) => task.line));
  const found = flatten(doc.allTasks()).filter((entry) => lines.has(lineOf(entry))).map(taskOf);
  if (found.length === 0) return topicCleared(state);
  return withFound(state, found);
}
function withFound(state, found) {
  const topic = state.topic;
  const same3 = found.length === topic.found.length && found.every((task, i) => task.id === topic.found[i].id && task.line === topic.found[i].line);
  return same3 ? state : { ...state, topic: { ...topic, found } };
}
function linesIn(found, doc) {
  const all2 = new Map(flatten(doc.allTasks()).map((entry) => [entry.id, entry]));
  return found.map((task) => {
    const entry = all2.get(task.id);
    return entry ? taskOf(entry) : task;
  });
}
function tasksOf(doc, ids) {
  const wanted = new Set(ids);
  return flatten(doc.allTasks()).filter((entry) => wanted.has(entry.id)).map(taskOf);
}
function taskOf(entry) {
  return { id: entry.id, line: lineOf(entry) };
}
function lineOf(entry) {
  return entry.raw.trim();
}

// core/application/projectsScreen.ts
var PROJECTS_WORDS = {
  all: "All",
  none: NO_PROJECT,
  done: "Done",
  today: "Today",
  byProject: "By project",
  byStage: "By stage",
  noTasks: "No tasks",
  rename: "Rename",
  note: "Note",
  attach: "Attach note…",
  detach: "Detach",
  folder: "Folder",
  folderReason: "Has tasks of its own",
  deleteProject: "Delete project",
  deleteMessage: "Its tasks stay; they just lose this project.",
  deleteConfirm: "Delete",
  deleteCancel: "Cancel"
};
var PROJECT_PREFIX = "project:";
function projectNodeOf(name) {
  return `${PROJECT_PREFIX}${name}`;
}
function projectOfNode(node) {
  const base = baseNode(node);
  return base.startsWith(PROJECT_PREFIX) ? base.slice(PROJECT_PREFIX.length) : null;
}
function sameNode(a, b) {
  const x = projectOfNode(a);
  const y = projectOfNode(b);
  return x !== null && y !== null ? projectKey(x) === projectKey(y) : a === b;
}
function tasksOf2(doc) {
  return doc.allTasks();
}
function shownOf(input, doc) {
  const all2 = tasksOf2(doc);
  return input.shows ? all2.filter(input.shows) : all2;
}
function counts(entry) {
  return isOpen(entry.task.status) ? entry.section !== "done" : true;
}
var statusesOf = /* @__PURE__ */ new WeakMap();
function projectStatuses(tree, doc) {
  const ofDoc = statusesOf.get(doc) ?? /* @__PURE__ */ new WeakMap();
  statusesOf.set(doc, ofDoc);
  const known = ofDoc.get(tree);
  if (known) return known;
  const byProject = tasksByProject(doc);
  const statuses = /* @__PURE__ */ new Map();
  const visit = (node) => {
    const children = node.children.map(visit);
    const key = projectKey(node.name);
    const own = byProject.get(key) ?? [];
    const total = own.length + children.reduce((sum, child) => sum + child.tasks, 0);
    const status = own.some((e) => isOpen(e.task.status)) || children.some((c) => c.status === "active") ? "active" : total === 0 || children.some((c) => c.status !== "done") ? "waiting" : "done";
    statuses.set(key, status);
    return { status, tasks: total };
  };
  tree.roots.forEach(visit);
  ofDoc.set(tree, statuses);
  return statuses;
}
function tasksByProject(doc) {
  const byProject = /* @__PURE__ */ new Map();
  for (const entry of tasksOf2(doc)) {
    if (!counts(entry)) continue;
    for (const key of new Set(entry.task.projects.map(projectKey))) {
      const own = byProject.get(key);
      if (own) own.push(entry);
      else byProject.set(key, [entry]);
    }
  }
  return byProject;
}
function subprojectsOn(state) {
  return state.subprojects !== false;
}
function selectedNode(state, tree) {
  return chosenNode(state, tree) ?? "all";
}
function chosenNode(state, tree) {
  return filterNode(state.selected, tree);
}
function filterNode(node, tree) {
  const base = node === null || node === void 0 ? node : baseNode(node);
  return base === "all" ? null : nodeIn(base, tree);
}
function nodeIn(filter, tree) {
  if (filter === null || filter === void 0) return null;
  const node = baseNode(filter);
  const name = projectOfNode(node);
  if (name === null) return node === "all" || node === "none" || node === "done" ? node : null;
  const found = tree.find(name);
  return found ? projectNodeOf(found.node.name) : null;
}
function isFolded(state, name) {
  return (state.folded ?? []).some((node) => sameNode(node, projectNodeOf(name)));
}
function projectsView(input) {
  const { tree, state } = input;
  const statuses = input.doc ? projectStatuses(tree, input.doc) : /* @__PURE__ */ new Map();
  const statusOf3 = (name2) => statuses.get(projectKey(name2)) ?? "waiting";
  const fixed = input.node === void 0 ? null : nodeIn(input.node, tree);
  const selected2 = fixed ?? selectedNode(state, tree);
  const rows = treeRows(tree, state, selected2, statusOf3, (node) => input.doc !== null && nodeReorders(node, statusOf3), hasLooseOpen(input.doc));
  const parts = input.doc ? sectionsOf2(input, input.doc, selected2, statusOf3) : [];
  const name = projectOfNode(selected2);
  const placed2 = name === null ? null : tree.find(name);
  return {
    rows,
    selected: selected2,
    title: placed2 ? placed2.node.name : selected2 === "none" ? PROJECTS_WORDS.none : selected2 === "done" ? PROJECTS_WORDS.done : PROJECTS_WORDS.all,
    menu: placed2 ? projectMenu(refOfPlaced(placed2, false), input.doc !== null && hasOwnTasks(input.doc, placed2.node.name)) : null,
    sections: parts,
    /** A done project takes a new task too: written, it brings the project back from Done (docs/plugin/screen.md). */
    newTask: selected2 === "done" || placed2 !== null && placed2.node.folder ? null : inInbox(placed2?.node.name ?? null),
    emptyLabel: PROJECTS_WORDS.noTasks,
    missing: input.doc === null,
    reorders: input.doc !== null && nodeReorders(selected2, statusOf3)
  };
}
function panelRows(tree, doc, state) {
  const statuses = doc ? projectStatuses(tree, doc) : /* @__PURE__ */ new Map();
  const statusOf3 = (name) => statuses.get(projectKey(name)) ?? "waiting";
  return treeRows(tree, state, selectedNode(state, tree), statusOf3, (node) => doc !== null && nodeReorders(node, statusOf3), hasLooseOpen(doc));
}
function hasLooseOpen(doc) {
  return doc !== null && tasksOf2(doc).some((entry) => entry.task.projects.length === 0 && stageOf(entry) !== "done");
}
function nodeHeader(filter, tree, doc) {
  const node = baseNode(filter);
  const name = projectOfNode(node);
  const placed2 = name === null ? null : tree.find(name);
  if (!placed2) return { title: node === "none" ? PROJECTS_WORDS.none : node === "done" ? PROJECTS_WORDS.done : PROJECTS_WORDS.all, menu: null, project: null, closed: node === "done" };
  const done = doc !== null && projectStatuses(tree, doc).get(projectKey(placed2.node.name)) === "done";
  return {
    title: placed2.node.name,
    menu: projectMenu(refOfPlaced(placed2, false), doc !== null && hasOwnTasks(doc, placed2.node.name)),
    project: placed2.node.folder || done ? null : placed2.node.name,
    closed: done
  };
}
function cleared(state) {
  if (state.selected === void 0) return state;
  const { selected: _gone, ...rest } = state;
  return rest;
}
function everyFilterCleared(state) {
  return topicCleared(cleared(state));
}
function filterCleared(state) {
  return state.topic ? topicCleared(state) : cleared(state);
}
function nodeReorders(node, statusOf3) {
  const name = projectOfNode(node);
  return node !== "done" && !(name !== null && statusOf3(name) === "done");
}
function projectMenu(project, ownTasks) {
  const locked = !project.folder && ownTasks;
  return {
    project,
    renameLabel: PROJECTS_WORDS.rename,
    noteLabel: PROJECTS_WORDS.note,
    note: project.note === null ? null : { link: project.note, name: projectName(project.note.split("|")[0].split("#")[0]) },
    attachLabel: PROJECTS_WORDS.attach,
    detachLabel: PROJECTS_WORDS.detach,
    folder: { label: PROJECTS_WORDS.folder, on: project.folder, disabled: locked, reason: locked ? PROJECTS_WORDS.folderReason : null },
    delete: {
      label: PROJECTS_WORDS.deleteProject,
      title: `Delete “${project.name}”?`,
      message: PROJECTS_WORDS.deleteMessage,
      confirm: PROJECTS_WORDS.deleteConfirm,
      cancel: PROJECTS_WORDS.deleteCancel,
      destructive: true
    }
  };
}
function inInbox(project) {
  return { place: { kind: "list", list: "inbox", group: null, before: null }, project };
}
function treeRows(tree, state, selected2, statusOf3, reorders, looseOpen) {
  const row = (fields) => ({ ...fields, opensOnHover: fields.acceptsTask && !fields.selected && reorders(fields.node) });
  const rows = [row(fixedRow("all", PROJECTS_WORDS.all, selected2, false, false))];
  const walk = (nodes, path, depth, done) => {
    for (const node of nodes) {
      if (statusOf3(node.name) === "done" !== done) continue;
      const branch = node.children.filter((child) => statusOf3(child.name) === "done" === done);
      const folded2 = branch.length > 0 && isFolded(state, node.name);
      const own = [...path, node.name];
      const status = statusOf3(node.name);
      rows.push(row({
        node: projectNodeOf(node.name),
        kind: "project",
        title: node.name,
        depth,
        tile: depth === 0,
        waiting: status === "waiting",
        muted: status !== "active",
        status,
        selected: sameNode(selected2, projectNodeOf(node.name)),
        hasBranch: branch.length > 0,
        folded: folded2,
        project: refOfPlaced({ node, path: own }, false),
        acceptsTask: !node.folder,
        canLift: !done,
        unfoldsOnHover: folded2
      }));
      if (!folded2) walk(node.children, own, depth + 1, done);
    }
  };
  walk(tree.roots, [], 0, false);
  rows.push(row({ ...fixedRow("none", PROJECTS_WORDS.none, selected2, false, true), muted: !looseOpen }));
  const doneTops = doneRoots(tree, statusOf3);
  const open = state.doneOpen === true;
  rows.push(row({ ...fixedRow("done", PROJECTS_WORDS.done, selected2, doneTops.length > 0, false), folded: doneTops.length > 0 && !open }));
  if (open) for (const top of doneTops) walkDone(top, rows, state, selected2, statusOf3, 1, row);
  return rows;
}
function doneRoots(tree, statusOf3) {
  return tree.all().filter((placed2) => {
    if (statusOf3(placed2.node.name) !== "done") return false;
    const parent = placed2.path.length > 1 ? placed2.path[placed2.path.length - 2] : null;
    return parent === null || statusOf3(parent) !== "done";
  });
}
function walkDone(placed2, rows, state, selected2, statusOf3, depth, row) {
  const { node, path } = placed2;
  const folded2 = node.children.length > 0 && isFolded(state, node.name);
  rows.push(row({
    node: projectNodeOf(node.name),
    kind: "project",
    title: node.name,
    depth,
    tile: false,
    waiting: false,
    muted: true,
    status: statusOf3(node.name),
    selected: sameNode(selected2, projectNodeOf(node.name)),
    hasBranch: node.children.length > 0,
    folded: folded2,
    project: refOfPlaced(placed2, false),
    acceptsTask: !node.folder,
    canLift: false,
    unfoldsOnHover: folded2
  }));
  if (!folded2) for (const child of node.children) walkDone({ node: child, path: [...path, child.name] }, rows, state, selected2, statusOf3, depth + 1, row);
}
function fixedRow(node, title, selected2, hasBranch, acceptsTask) {
  return { node, kind: node, title, depth: 0, tile: true, waiting: false, muted: node !== "all", status: null, selected: selected2 === node, hasBranch, folded: false, project: null, acceptsTask, canLift: false, unfoldsOnHover: false };
}
var STAGE_ORDER = ["inbox", "backlog", "soon", "soonFar", "soonNear", "today", "done"];
function stageOf(entry) {
  if (!isOpen(entry.task.status) || entry.section === "done") return "done";
  return entry.section === "now" ? "today" : entry.section;
}
function stageMark(entry, today, boundary) {
  const place = placeOfTask(entry.section, entry.task, stageOf(entry) !== "done", today, boundary);
  if (place.kind === "day") return { kind: "date", date: place.date, label: dueLabel(place.date) };
  return { kind: place.kind };
}
function menuFromOf(entry) {
  if (entry.section === "now") return "day";
  return entry.section;
}
function tasksNaming(input, doc, name, closed) {
  return shownOf(input, doc).filter((entry) => namesProject(entry.task.projects, name) && (closed ? stageOf(entry) === "done" : stageOf(entry) !== "done"));
}
function byStage(entries) {
  const rank = (entry) => STAGE_ORDER.indexOf(stageOf(entry));
  return entries.map((entry, i) => ({ entry, i })).sort((a, b) => rank(a.entry) - rank(b.entry) || a.i - b.i).map(({ entry }) => entry);
}
function cardOf2(input, entry, from) {
  const item2 = input.item(entry);
  return {
    item: item2,
    stage: stageMark(entry, input.today, input.boundary),
    from,
    drop: dropOf(item2, from),
    menuFrom: menuFromOf(entry),
    canDrop: item2.open
  };
}
function sectionsOf2(input, doc, selected2, statusOf3) {
  const name = projectOfNode(selected2);
  const placed2 = name === null ? null : input.tree.find(name);
  if (placed2) return projectSections(input, doc, placed2, statusOf3);
  if (selected2 === "done") return doneSections(input, doc, statusOf3);
  if (selected2 === "none") {
    const loose = shownOf(input, doc).filter((entry) => entry.task.projects.length === 0 && stageOf(entry) !== "done");
    return shown2([part("none", null, [], 0, byStage(loose).map((e) => cardOf2(input, e, null)), inInbox(null))], true);
  }
  return allSections(input, doc, statusOf3);
}
function allSections(input, doc, statusOf3) {
  const open = shownOf(input, doc).filter((entry) => stageOf(entry) !== "done");
  const tops = input.tree.roots.filter((node) => statusOf3(node.name) !== "done").map((node) => input.tree.find(node.name));
  const parts = tops.map((top) => {
    const branch = input.tree.all().filter((p) => p.path.length >= 1 && projectKey(p.path[0]) === projectKey(top.node.name) && statusOf3(p.node.name) !== "done").map((p) => p.node.name);
    const cards = byStage(open.filter((entry) => branch.some((name) => namesProject(entry.task.projects, name)))).map((entry) => {
      const by = entry.task.projects.find((p) => namesProject(branch, p));
      return cardOf2(input, entry, by === void 0 ? top.node.name : input.tree.find(by)?.node.name ?? by);
    });
    return projectPart(`project:${top.node.name}`, top, top.path, 0, cards, inInbox(top.node.name));
  });
  const loose = byStage(open.filter((entry) => entry.task.projects.length === 0)).map((e) => cardOf2(input, e, null));
  return shown2([...parts, part("none", PROJECTS_WORDS.none, [], 0, loose, inInbox(null))], true);
}
function projectHistory(input, node) {
  const name = projectOfNode(node);
  const placed2 = name === null ? null : input.tree.find(name);
  if (!placed2 || !input.doc) return [];
  const statuses = projectStatuses(input.tree, input.doc);
  const statusOf3 = (project) => statuses.get(projectKey(project)) ?? "waiting";
  if (statusOf3(placed2.node.name) === "done") return [];
  return projectSections(input, input.doc, placed2, statusOf3, true);
}
function projectSections(input, doc, placed2, statusOf3, history = false) {
  const closed = history || statusOf3(placed2.node.name) === "done";
  const top = placed2.path.length;
  const whole2 = subprojectsOn(input.state) || placed2.node.folder;
  const branch = whole2 ? input.tree.all().filter((p) => p.path.length > top && p.path.slice(0, top).every((n, i) => projectKey(n) === projectKey(placed2.path[i])) && (closed || statusOf3(p.node.name) !== "done")) : [];
  const write = (project) => closed ? null : inInbox(project);
  const own = projectPart(OWN, { ...placed2, title: null }, [], 0, byStage(tasksNaming(input, doc, placed2.node.name, closed)).map((e) => cardOf2(input, e, placed2.node.name)), history ? null : inInbox(placed2.node.name));
  const subs = branch.map((p) => projectPart(`project:${p.node.name}`, p, p.path.slice(top), p.path.length - top, byStage(tasksNaming(input, doc, p.node.name, closed)).map((e) => cardOf2(input, e, p.node.name)), write(p.node.name)));
  return shown2([own, ...subs], !closed);
}
function doneSections(input, doc, statusOf3) {
  const done = input.tree.all().filter((p) => statusOf3(p.node.name) === "done");
  return shown2(done.map((p) => part(`project:${p.node.name}`, p.node.name, p.path, p.path.length, tasksNaming(input, doc, p.node.name, true).map((e) => cardOf2(input, e, p.node.name)), null)), false);
}
var OWN = "own";
function part(key, title, path, depth, cards, newTask2, takes2 = true) {
  const drawn = cards.map((card) => ({ id: `${key}/${card.item.id}`, ...card }));
  const rows = drawn.flatMap((card) => [{ id: card.id, item: card.item, level: 0, card, drop: card.drop }, ...subtaskRows(key, card.item, 1, card.from)]);
  const header = title !== null;
  return { key, group: header ? key : null, title, header, opens: header, takes: takes2, empty: drawn.length === 0, plate: false, path, depth, cards: drawn, rows, newTask: newTask2 };
}
function projectPart(key, placed2, path, depth, cards, newTask2) {
  const { folder, name } = placed2.node;
  if (folder && cards.length === 0) return null;
  return part(key, placed2.title === null ? null : name, path, depth, cards, folder ? null : newTask2, !folder);
}
function subtaskRows(key, item2, level, from) {
  if (item2.collapsed) return [];
  return item2.subtasks.flatMap((sub) => [{ id: `${key}/${sub.id}`, item: sub, level, card: null, drop: dropOf(sub, from) }, ...subtaskRows(key, sub, level + 1, from)]);
}
function shown2(sections, open) {
  const parts = sections.filter((s) => s !== null);
  const kept = open ? parts : parts.filter((s) => !s.empty);
  const untitledAbove = (i) => kept.slice(0, i).some((s) => !s.header && s.takes);
  return kept.map((s, i) => ({ ...s, plate: s.empty && (s.header || kept.length === 1), opens: s.header && !untitledAbove(i) }));
}
function tapped(state, tree, node) {
  if (node === "all") return cleared(state);
  const selected2 = chosenNode(state, tree);
  if (selected2 === null || !sameNode(selected2, node)) return { ...state, selected: node };
  if (node === "done") return { ...state, doneOpen: !(state.doneOpen ?? false) };
  const name = projectOfNode(node);
  if (name === null || !tree.find(name)?.node.children.length) return state;
  return withFold(state, name, !isFolded(state, name));
}
function picked(state, tree, node, wide) {
  const next = tapped(state, tree, node);
  const chose = next.selected !== state.selected || node === "all";
  return !wide && chose && next.panelOpen ? { ...next, panelOpen: false } : next;
}
function unfolded2(state, node) {
  if (node === "done") return state.doneOpen ? state : { ...state, doneOpen: true };
  const name = projectOfNode(node);
  return name === null || !isFolded(state, name) ? state : withFold(state, name, false);
}
function hovered(state, tree, doc, rows, node) {
  const row = rows.find((r) => sameNode(r.node, node));
  if (!row) return state;
  const open = row.unfoldsOnHover ? unfolded2(state, row.node) : state;
  return row.opensOnHover ? selected(open, tree, doc, row.node) : open;
}
function selected(state, tree, doc, node) {
  if (node === "all") return cleared(state);
  const name = projectOfNode(node);
  const found = name === null ? null : tree.find(name);
  if (name !== null && !found) return state;
  let next = { ...state, selected: found ? projectNodeOf(found.node.name) : node };
  if (!found) return next;
  for (const above of found.path.slice(0, -1)) next = withFold(next, above, false);
  if (doc && projectStatuses(tree, doc).get(projectKey(found.node.name)) === "done") next = { ...next, doneOpen: true };
  return next;
}
function withFold(state, name, folded2) {
  const others = (state.folded ?? []).filter((node) => !sameNode(node, projectNodeOf(name)));
  return { ...state, folded: folded2 ? [...others, projectNodeOf(name)] : others };
}
function renamedIn(state, from, to) {
  const carry = (node) => sameNode(node, projectNodeOf(from)) ? projectNodeOf(to) : node;
  return { ...state, ...state.selected !== void 0 && { selected: carry(state.selected) }, ...state.folded && { folded: state.folded.map(carry) } };
}
function liveRows(rows, lifted2) {
  const none2 = rows.findIndex((row) => row.kind === "none");
  const end = none2 < 0 ? rows.length : none2;
  const kept = [];
  let skipping = null;
  for (let i = 0; i < end; i++) {
    const row = rows[i];
    if (row.kind !== "project") continue;
    if (skipping !== null && row.depth > skipping) continue;
    skipping = null;
    if (lifted2 && sameNode(row.node, lifted2)) {
      skipping = row.depth;
      continue;
    }
    kept.push({ row, index: i });
  }
  return { rows: kept.map((k) => k.row), at: (gap) => kept.filter((k) => k.index < Math.min(gap, end)).length };
}
function projectsLevels(rows, gap, lifted2) {
  const live2 = liveRows(rows, lifted2);
  const i = live2.at(gap);
  const above = live2.rows[i - 1];
  const below = live2.rows[i];
  return { min: below ? below.depth : 0, max: above ? above.depth + 1 : 0 };
}
function projectsGap(rows, gap, depth, lifted2) {
  const live2 = liveRows(rows, lifted2);
  const i = live2.at(gap);
  const { min, max } = projectsLevels(rows, gap, lifted2);
  const level = Math.max(min, Math.min(max, Math.round(depth)));
  let parent = null;
  for (let k = i - 1; k >= 0 && level > 0; k--) {
    if (live2.rows[k].depth === level - 1) {
      parent = live2.rows[k].title;
      break;
    }
  }
  const below = live2.rows[i];
  const place = { parent, before: below && below.depth === level ? below.title : null };
  const now = lifted2 ? standing(rows, lifted2) : null;
  return { place, depth: level, moves: now === null || now.parent !== place.parent || now.before !== place.before };
}
function standing(rows, node) {
  const end = rows.findIndex((row) => row.kind === "none");
  const tree = rows.slice(0, end < 0 ? rows.length : end).filter((row) => row.kind === "project");
  const at = tree.findIndex((row) => sameNode(row.node, node));
  if (at < 0) return null;
  const depth = tree[at].depth;
  const parent = depth === 0 ? null : tree.slice(0, at).reverse().find((row) => row.depth === depth - 1)?.title ?? null;
  const next = tree.slice(at + 1).find((row) => row.depth <= depth);
  return { parent, before: next && next.depth === depth ? next.title : null };
}
var PROJECTS_HOVER_MS = 600;
var PROJECTS_INDENT = 12;
function projectsDrop(rows, gap, shift, lifted2) {
  const own = lifted2 ? rows.find((row) => sameNode(row.node, lifted2))?.depth : void 0;
  const live2 = liveRows(rows, lifted2);
  const above = live2.rows[live2.at(gap) - 1];
  const base = own ?? above?.depth ?? 0;
  return projectsGap(rows, gap, base + Math.round(shift / PROJECTS_INDENT), lifted2);
}

// core/application/viewModes.ts
var VIEW_WORDS = {
  twoColumns: "Two columns",
  columns: "Columns",
  allColumns: "All columns",
  rows: "Rows",
  byProject: "By project"
};
var SUBPROJECTS_WORD = "Subprojects";
var ICONS = { twoColumns: "columns-2", allColumns: "columns-4", rows: "rows-3", byProject: "folder-tree" };
var ROW_LISTS = ["inbox", "backlog", "soon", "day"];
var SPLIT_ROW_LISTS = ["inbox", "backlog", "soonFar", "soonNear", "day"];
function rowLists(split3) {
  return split3 ? SPLIT_ROW_LISTS : ROW_LISTS;
}
function offered(ask) {
  const rows = ask.rows ? ["rows"] : [];
  if (ask.note) return [...rows, "byProject"];
  return ["twoColumns", ...ask.wide ? ["allColumns"] : [], ...rows, "byProject"];
}
function defaultMode(ask) {
  return ask.note ? offered(ask)[0] : "twoColumns";
}
function keptMode(state, ask) {
  return ask.note ? state.noteView : state.view;
}
function viewContext(node, mode, note, subprojects = true) {
  const base = note ? ["note", mode] : ["screen", node, mode];
  return JSON.stringify(subprojects ? base : [...base, "own"]);
}
function viewPlates(node, mode, split3 = false) {
  const plate = node !== null || mode === "rows" ? PROJECTS_WORDS.noTasks : null;
  const parts = split3 ? { soonFar: plate, soonNear: plate } : {};
  return { inbox: plate, backlog: plate, soon: plate, ...parts, day: plate };
}
function viewChoice(state, ask) {
  const modes = offered(ask);
  const kept = keptMode(state, ask);
  const chosen = kept !== void 0 && modes.includes(kept) ? kept : defaultMode(ask);
  const mode = ask.closed && ask.node !== null ? "byProject" : chosen;
  const label = (m) => m === "twoColumns" && !ask.wide ? VIEW_WORDS.columns : VIEW_WORDS[m];
  const options = modes.map((m) => ({ mode: m, label: label(m), icon: ICONS[m], checked: m === chosen }));
  const plates = viewPlates(ask.node, mode, ask.split === true);
  const ribbon = mode === "twoColumns" && !ask.note;
  const subprojects = ask.branches ? { label: SUBPROJECTS_WORD, checked: subprojectsOn(state) } : null;
  return {
    mode,
    chosen,
    modes: options,
    icon: ICONS[chosen],
    wheel: mode === "twoColumns",
    ribbon,
    source: mode === "byProject" ? "projectsScreen" : "screen",
    rows: mode === "rows" ? rowLists(ask.split === true) : [],
    emptyLabel: PROJECTS_WORDS.noTasks,
    plates,
    layout: viewLayout(mode, ask.note, ask.title, ask.split === true),
    context: viewContext(ask.node, mode, ask.note, subprojects?.checked ?? true),
    subprojects
  };
}
function firstViewOf(state, wide, note, title, branches, rows, split3 = false) {
  const chosen = note ? "note" : state.selected === void 0 || state.selected === "all" ? null : state.selected;
  const node = !note && state.topic ? topicNode(state.topic, chosen) : chosen;
  return viewChoice(state, { node, closed: chosen === "done", wide, note, title, branches: !note && branches, rows, split: split3 });
}
function toggledSubprojects(state) {
  return { ...state, subprojects: !subprojectsOn(state) };
}
function withMode(state, mode) {
  const { filteredView: _old, ...rest } = state;
  return { ...rest, view: mode };
}
function viewEntryLists(mode, spot, split3 = false) {
  if (mode === "byProject") return ["projects"];
  if (mode === "twoColumns") return shownLists(spot === "done" ? "inbox" : placeOfSplit(spot, split3), split3);
  return rowLists(split3);
}

// core/application/viewLayout.ts
function soonColumns(split3) {
  return split3 ? ["soonFar", "soonNear"] : ["soon"];
}
function viewLayout(mode, note, title, split3 = false) {
  const of = (lists) => lists.map((list) => ({ list, title: title(list) }));
  const timeline = note ? [] : [{ id: "timeline", lists: [], width: "rest" }];
  const lead = note ? "rest" : "list";
  const still = { mode, swipe: "none", divider: !note };
  const soon = (width) => soonColumns(split3).map((list) => ({ id: list, lists: of([list]), width }));
  if (mode === "twoColumns") {
    return {
      mode,
      swipe: "pages",
      divider: true,
      stack: null,
      columns: [{ id: "inbox", lists: of(["inbox", "backlog"]), width: "half" }, ...soon("half"), { id: "day", lists: of(["day"]), width: "list" }, ...timeline]
    };
  }
  if (mode === "allColumns") {
    return {
      ...still,
      stack: null,
      columns: [{ id: "inbox", lists: of(["inbox", "backlog"]), width: "list" }, ...soon("list"), { id: "day", lists: of(["day"]), width: "list" }, ...timeline]
    };
  }
  const rows = rowLists(split3);
  if (mode === "rows") return { ...still, stack: { lists: rows, scrolls: !note }, columns: [{ id: "rows", lists: of(rows), width: lead }, ...timeline] };
  return { ...still, stack: null, columns: [{ id: "projects", lists: [{ list: "projects", title: null }], width: lead }, ...timeline] };
}
function layoutWidths(layout, share, viewWidth, dividerWidth) {
  if (layout.swipe === "pages") return null;
  if (!layout.divider) return { widths: layout.columns.map(() => viewWidth / layout.columns.length), divider: null };
  if (layout.mode === "allColumns") {
    const lists = layout.columns.length - 1;
    const all2 = allColumnsWidths(share, viewWidth, dividerWidth, lists);
    const at = (width) => allColumnsDividerAt(width, dividerWidth, lists);
    return {
      widths: [...Array(lists).fill(all2.width), Math.max(0, viewWidth - lists * dividerWidth - lists * all2.width)],
      divider: { width: at(all2.width), min: at(all2.min), max: at(all2.max), center: at(all2.center) }
    };
  }
  const list = listWidths(share, viewWidth, dividerWidth);
  return { widths: [list.width, viewWidth - dividerWidth - list.width], divider: list };
}
function layoutShareAt(layout, at, viewWidth, dividerWidth) {
  if (layout.swipe === "pages" || !layout.divider) return null;
  if (layout.mode === "allColumns") {
    const lists = layout.columns.length - 1;
    return allColumnsShare(allColumnsWidthAt(at, dividerWidth, lists), viewWidth, dividerWidth, lists);
  }
  return listShareOf(at, viewWidth, dividerWidth);
}

// core/application/projectsCarry.ts
function panelReason(state) {
  if (state.panelOpen === true) return "button";
  if (state.carry?.revealed === true) return "carry";
  if (state.naming === true) return "naming";
  return null;
}
function carryStarted(state, start3, wide, tree) {
  const carry = { keys: start3.keys, ...start3.cards && { cards: start3.cards }, ...start3.plus && { plus: true }, under: chosenNode(state, tree), wide };
  return { ...state, carry };
}
function sameNode2(a, b) {
  const x = projectOfNode(a);
  const y = projectOfNode(b);
  return x !== null && y !== null ? projectKey(x) === projectKey(y) : a === b;
}
function least(a, b) {
  return a === null ? b : b === null ? a : Math.min(a, b);
}
function carriedAt(state, at, now, tree, doc) {
  const carry = state.carry;
  if (!carry) return { state, wait: null };
  let next = state;
  let wait = null;
  let edgeSince;
  let revealed = carry.revealed === true;
  const carries2 = carry.keys.length > 0 || carry.plus === true;
  if (at.edge && !carry.wide && carries2 && panelReason(state) === null) {
    const since = carry.edgeSince ?? now;
    if (now - since >= PROJECTS_HOVER_MS) revealed = true;
    else {
      edgeSince = since;
      wait = PROJECTS_HOVER_MS - (now - since);
    }
  }
  next = { ...next, carry: { ...withoutTimes(carry), ...revealed && { revealed: true }, ...edgeSince !== void 0 && { edgeSince } } };
  const shows = panelReason(next) !== null;
  if (at.node === null || !shows) return { state: next, wait };
  const rows = panelRows(tree, doc, next);
  const row = rows.find((r) => sameNode2(r.node, at.node));
  const acts = row !== void 0 && (row.unfoldsOnHover || carry.plus !== true && row.opensOnHover);
  const over = carry.over && sameNode2(carry.over.node, at.node) ? carry.over : { node: at.node, since: now, done: false };
  if (!over.done && acts) {
    if (now - over.since >= PROJECTS_HOVER_MS) {
      const moved4 = carry.plus === true ? unfolded2(next, row.node) : hovered(next, tree, doc, rows, row.node);
      return { state: { ...moved4, carry: { ...moved4.carry, over: { ...over, done: true } } }, wait };
    }
    wait = least(wait, PROJECTS_HOVER_MS - (now - over.since));
  }
  return { state: { ...next, carry: { ...next.carry, over } }, wait };
}
function withoutTimes(carry) {
  const { edgeSince: _edge, over: _over, revealed: _revealed, ...rest } = carry;
  return rest;
}
function carryEnded(state, how, tree, doc) {
  const carry = state.carry;
  const { carry: _gone, ...rest } = state;
  let next = how === "naming" ? { ...rest, naming: true } : rest;
  if (!carry || how !== "nowhere") return next;
  const now = chosenNode(next, tree);
  if (carry.under === null) return now === null ? next : cleared(next);
  if (now !== null && sameNode2(now, carry.under)) return next;
  next = selected(next, tree, doc, carry.under);
  return next;
}
function gestureGone(state) {
  if (state.carry === void 0 && state.naming === void 0) return state;
  const { carry, naming: _naming, selected: now, ...rest } = state;
  const under = carry ? carry.under : now ?? null;
  return under === null ? rest : { ...rest, selected: under };
}
function endsSelection(end) {
  return end === "dropped";
}
function nameEnded(state) {
  if (state.naming !== true) return state;
  const { naming: _gone, ...rest } = state;
  return rest;
}

// core/application/wholeCard.ts
function wholeWidth(card, room) {
  if (card.textWidth <= card.titleWidth - card.fade) return null;
  const missing = Math.ceil(card.textWidth - card.titleWidth);
  const widest = room.width - 2 * room.margin;
  const width = Math.max(card.width, Math.min(card.width + missing, widest));
  return { width, cut: width < card.width + missing };
}
function grownStart(start3, size, grown2, room, margin) {
  const end = Math.max(start3 + size, room - margin);
  return Math.max(Math.min(start3, margin), Math.min(start3, end - grown2));
}

// core/application/SectionNameEntry.ts
function sectionNameEnd(ended, event, text) {
  if (ended) return { ended: true };
  return { ended: true, end: { name: event === "enter" ? text : null } };
}

// core/application/screenLists.ts
var COLUMN_DOES = { pick: true, carry: true, type: true, titleDrop: true, typesOnIn: null };
var DOES = {
  day: COLUMN_DOES,
  soon: COLUMN_DOES,
  soonFar: COLUMN_DOES,
  soonNear: COLUMN_DOES,
  inbox: COLUMN_DOES,
  backlog: COLUMN_DOES,
  done: { pick: false, carry: false, type: false, titleDrop: false, typesOnIn: null },
  projects: { pick: true, carry: true, type: true, titleDrop: false, typesOnIn: "inbox" }
};
function screenListDoes(list) {
  return DOES[list];
}
function screenListColumn(list) {
  return list === "done" || list === "projects" ? null : list;
}
function screenCardFrom(list, item2) {
  if (list === "projects" && item2) return listCardMenuFrom(item2);
  return screenListColumn(list) ?? "done";
}
function foundDrawsDone(screen) {
  return screen.kind === "list" && screen.list === "done";
}
function searchShowsPaths(node) {
  return node !== null;
}

// core/application/screenWords.ts
function missingFileWords(path) {
  return { text: `No tasks file at ${path}`, create: "Create file" };
}
function tasksCount(count) {
  return count === 1 ? "1 task" : `${count} tasks`;
}
function pickedWords(count) {
  return { title: tasksCount(count), deleteLabel: `Delete ${tasksCount(count)}` };
}

// core/application/RepeatPage.ts
function repeatPageEnd(own, held) {
  if (held === null) return null;
  if (held.rule === null) return own === null ? null : held;
  return sameRule(held.rule, own) ? null : held;
}

// core/application/DescriptionDraft.ts
var DESCRIPTION_PAUSE_MS = 600;
function descriptionOpen(description) {
  return { state: { file: description, typed: false }, text: description ?? DESCRIPTION_TEMPLATE };
}
function descriptionTyped(state) {
  return { ...state, typed: true };
}
function descriptionSave(state, text) {
  const write = state.typed;
  return { state: { file: write && text !== void 0 ? text : state.file, typed: false }, write };
}
function descriptionRead(state, description, editor) {
  const elsewhere = description !== state.file;
  if (elsewhere && editor.focused && !editor.pending && !state.typed) return { state, replace: null };
  if (!elsewhere || editor.focused || editor.pending) return { state: { ...state, file: description }, replace: null };
  return { state: { file: description, typed: false }, replace: description ?? DESCRIPTION_TEMPLATE };
}

// core/application/cardDue.ts
function cardDue(item2, day) {
  const date = item2.dueDate !== null && item2.dueDate !== day ? item2.dueDate : null;
  const repeats = item2.repeat !== null;
  return date === null && !repeats ? null : { date, repeats };
}

// core/application/paints.ts
var PRESET_INK = {
  red: { dark: "#FF453A", light: "#FF3B30" },
  orange: { dark: "#FF9F0A", light: "#FF9500" },
  yellow: { dark: "#FFD60A", light: "#FFCC00" },
  green: { dark: "#30D158", light: "#34C759" },
  teal: { dark: "#40C8E0", light: "#30B0C7" },
  blue: { dark: "#0A84FF", light: "#007AFF" }
};
var THEMES = {
  dark: { card: [28, 28, 30], share: 0.26, pole: [255, 255, 255] },
  light: { card: [242, 242, 247], share: 0.16, pole: [0, 0, 0] }
};
var GREY = [142, 142, 147];
var META_GREY_SHARE = 0.5;
var SEARCH_STEPS = 24;
var rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
var hexOf = (c) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
var mix = (a, b, share) => a.map((v, i) => v + (b[i] - v) * share);
var linear = (v) => v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
var luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
function contrast(a, b) {
  const [high, low] = [luminance(rgbOf(a)), luminance(rgbOf(b))].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}
function inkOf(color, theme) {
  return isPresetColor(color) ? PRESET_INK[color][theme] : color;
}
function shadesOf(color, theme) {
  const { card, share, pole } = THEMES[theme];
  const ink = rgbOf(inkOf(color, theme));
  const fill = hexOf(mix(card, ink, share));
  const target = contrast(hexOf(GREY), hexOf(card));
  const half = mix(ink, GREY, META_GREY_SHARE);
  let [low, high] = [0, 1];
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const mid = (low + high) / 2;
    if (contrast(hexOf(mix(half, pole, mid)), fill) < target) low = mid;
    else high = mid;
  }
  return { ink: hexOf(ink), fill, meta: hexOf(mix(half, pole, high)) };
}
var EVENT_BG_ALPHA = 0.22;
var WORK_BG_ALPHA = 0.24;
var TEXT_MIX = 0.5;
var WHITE = 255;
var LIGHT_BRIGHT_LUMINANCE = 0.33;
var LIGHT_BG_ALPHA = { deep: 0.13, bright: 0.16 };
var LIGHT_TEXT_SCALE = { deep: 0.72, bright: 0.6 };
function channels(hex) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}
var toHex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
var gammaLinear = (v) => Math.pow(v / WHITE, 2.2);
var gammaLuminance = ([r, g, b]) => 0.2126 * gammaLinear(r) + 0.7152 * gammaLinear(g) + 0.0722 * gammaLinear(b);
var SOURCE_COLORS = { google: "#4285F4", iphone: "#0A84FF", work: "#0A84FF" };
function eventHex(event) {
  return event.color ?? SOURCE_COLORS[event.source];
}
function bgAlphaFor(source) {
  return source === "work" ? WORK_BG_ALPHA : EVENT_BG_ALPHA;
}
function eventColors(hex, bgAlpha = EVENT_BG_ALPHA, theme = "dark") {
  const rgb = channels(hex);
  const [r, g, b] = rgb;
  if (theme === "light") {
    const kind = gammaLuminance(rgb) < LIGHT_BRIGHT_LUMINANCE ? "deep" : "bright";
    return { bg: `rgba(${r}, ${g}, ${b}, ${LIGHT_BG_ALPHA[kind]})`, bar: toHex(rgb), text: toHex(rgb.map((v) => v * LIGHT_TEXT_SCALE[kind])) };
  }
  return {
    bg: `rgba(${r}, ${g}, ${b}, ${bgAlpha})`,
    bar: toHex(rgb),
    text: toHex(rgb.map((v) => v + (WHITE - v) * TEXT_MIX))
  };
}
var PAST_SHARES = {
  dark: { lift: 0.015, ink: 0.125 },
  light: { lift: 0.012, ink: 0.1 }
};
function pastEventPaint(ground, text, theme) {
  const [from, to] = [channels(ground), channels(text)];
  const towards = (share) => toHex(from.map((v, i) => v + (to[i] - v) * share));
  const { lift, ink } = PAST_SHARES[theme];
  return { bg: towards(lift), bar: towards(ink), text: towards(ink) };
}

// core/application/eventLevels.ts
function eventLevels(spans) {
  const order = spans.map((span, index) => ({ span, index })).sort((a, b) => a.span.start - b.span.start || b.span.end - a.span.end);
  const levels = new Array(spans.length);
  const placed2 = [];
  for (const { span, index } of order) {
    const under = placed2.filter((p) => p.start <= span.start && span.start < p.end).pop();
    const level = under ? under.level + 1 : 0;
    levels[index] = { level, layer: placed2.length };
    placed2.push({ ...span, level });
  }
  return levels;
}

// core/application/timelineZoom.ts
var DEFAULT_ZOOM_HOUR = 56;
function parseZoomLevels(text) {
  const levels = [];
  for (const part2 of text.split(",")) {
    const m = /^\s*(\d+)\s*(?::\s*\d+\s*)?$/.exec(part2);
    if (!m) return null;
    const hourPx = Number(m[1]);
    if (hourPx <= 0) return null;
    levels.push({ hourPx });
  }
  return levels.length > 0 ? levels : null;
}
function formatZoomLevels(levels) {
  return levels.map((l) => String(l.hourPx)).join(", ");
}
function levelsFor(wholeDayPx, levels) {
  const closer2 = [...levels].sort((a, b) => a.hourPx - b.hourPx).slice(1).filter((level) => level.hourPx > wholeDayPx);
  return [{ hourPx: wholeDayPx }, ...closer2];
}
var MINUTES_PER_HOUR = 60;
function gridAt(hourPx, measures) {
  const px = (minutes) => minutes / MINUTES_PER_HOUR * hourPx;
  const labels = measures.divisions.find((minutes) => px(minutes) >= measures.labelGap) ?? MINUTES_PER_HOUR;
  const ticks = px(measures.tickMinutes) >= measures.tickGap;
  return { labels, lines: ticks ? measures.tickMinutes : labels };
}
function gridMarks(grid, dayHours) {
  const marks = [];
  for (let minutes = grid.lines; minutes < dayHours * MINUTES_PER_HOUR; minutes += grid.lines) {
    const minute = minutes % MINUTES_PER_HOUR;
    if (minute === 0) continue;
    marks.push({ minute: minutes, label: minute % grid.labels === 0 ? `:${String(minute).padStart(2, "0")}` : null });
  }
  return marks;
}
function wholeDayOr(wholeDayPx, levels) {
  return wholeDayPx ?? Math.min(...levels.map((level) => level.hourPx));
}
function zoomAfterPinch(hourPx, wholeDayPx, levels) {
  return hourPx <= levelsFor(wholeDayOr(wholeDayPx, levels), levels)[0].hourPx ? "wholeDay" : hourPx;
}
function zoomShown(saved, wholeDayPx, levels) {
  const ends = levelsFor(wholeDayOr(wholeDayPx, levels), levels);
  const [min, max] = [ends[0].hourPx, ends[ends.length - 1].hourPx];
  if (saved === "wholeDay") return min;
  const hourPx = typeof saved === "number" && Number.isFinite(saved) && saved > 0 ? saved : DEFAULT_ZOOM_HOUR;
  return Math.min(max, Math.max(min, hourPx));
}
function labelHidesNearNow(y, nowY, lift, pillHeight) {
  return nowY !== null && Math.abs(y - nowY) < lift + pillHeight / 2;
}

// core/application/listDrop.ts
function levelAt(x, list, indent) {
  return indent > 0 ? (x - (list.left + list.width / 2)) / indent : 0;
}
function carriedMiddle(y, grabPx, cardHeight) {
  return y - grabPx + cardHeight / 2;
}
function gapUnder(header) {
  return { kind: "gap", index: 0, level: 0, group: header };
}
function headerOfPlace(place) {
  return place.group;
}
function orderOf(heads, group) {
  return heads.findIndex((h) => sameGap(gapUnder(h.group), gapUnder(group)));
}
function noSectionBelow(heads) {
  return heads.some((head, i) => i > 0 && head.group === null);
}
function opensList(head, i, heads) {
  return i === 0 && (head.opens === true || noSectionBelow(heads));
}
function placeAt(cards, y, level, shift, room, heads = [], held = null, hysteresis = 0) {
  const at = (finger) => rawPlaceAt(cards, finger, level, shift, room, heads);
  const place = at(y);
  if (!held || hysteresis <= 0 || sameGap(place, held)) return place;
  if (!sameGap(at(y - hysteresis), held) && !sameGap(at(y + hysteresis), held)) return place;
  return fitLevel(cards, { ...held, level: Math.round(level) });
}
function rawPlaceAt(cards, y, level, shift, gap, heads) {
  const top = (i) => cards[i].top + (gap && i >= gap.index ? shift : 0);
  const headAfterGap = (h) => gap !== null && (h.firstCard > gap.index || h.firstCard === gap.index && orderOf(heads, h.group) > orderOf(heads, headerOfPlace(gap)));
  const headEdge = (h, i) => h.top + (headAfterGap(h) ? shift : 0) + (i === 0 && h.group !== null ? h.height : h.height / 2);
  const index = cards.filter((c, i) => y > top(i) + c.height / 2).length;
  const passed = heads.filter((head, i) => head.firstCard === index && (opensList(head, i, heads) || y > headEdge(head, i))).map((head) => head.group);
  return gapAt(cards, index, level, passed, heads.length > 0);
}
function branchOf(levels, index) {
  const level = levels[index];
  if (level <= 0) return null;
  const goesOn = (l) => levels.slice(index + 1).find((next) => next <= l) === l;
  return { last: !goesOn(level), through: Array.from({ length: level - 1 }, (_, k) => goesOn(k + 1)) };
}
function gapBranch(cards, gap) {
  const levels = cards.map((card) => card.level);
  levels.splice(gap.index, 0, gap.level);
  return branchOf(levels, gap.index);
}

// core/application/timelineStack.ts
var MINUTES_PER_HOUR2 = 60;
var STACK_SLACK = 0.5;
function overlayLeft(level, insets) {
  return level === 0 ? insets.itemInset : level * insets.overlayInset;
}
function stackTasks(tasks, events, hourPx, card, insets) {
  const head = card.height;
  const y = (minutes) => minutes / MINUTES_PER_HOUR2 * hourPx;
  const eventsUnder = (top, bottom) => events.filter((e) => top < y(e.end) && bottom > y(e.start));
  const order = tasks.map((task, index) => ({ task, index })).sort((a, b) => a.task.start - b.task.start || a.index - b.index);
  const boxes = new Array(tasks.length);
  const bodies = [];
  let previous = null;
  let headBottom = -Infinity;
  for (const { task, index } of order) {
    const natural = y(task.start) + insets.itemInset;
    const top = Math.max(natural, headBottom + card.gap);
    const height = task.end === null ? head : Math.max(head, y(task.end) - insets.itemInset - top);
    headBottom = top + head;
    const parent = bodies.filter((b) => top < b.bottom && top + head > b.top).pop();
    const under = eventsUnder(top, top + height);
    const overlay = !!parent || under.length > 0;
    const eventLeft = under.length ? overlayLeft(Math.max(...under.map((e) => e.level)) + 1, insets) : insets.itemInset;
    const left = Math.max(parent ? parent.left + insets.overlayInset : insets.itemInset, eventLeft);
    if (height > head) bodies.push({ top: top + head, bottom: top + height, left });
    const stacked = top - natural > STACK_SLACK;
    if (stacked && previous) previous.stacked = true;
    const hiddenDuration = task.end !== null && y(task.end - task.start) - insets.itemGap < head;
    previous = boxes[index] = { top, height, left, overlay, stacked, hiddenDuration };
  }
  return boxes;
}
function durationParts(minutes) {
  if (minutes < MINUTES_PER_HOUR2) return [String(minutes), "MIN"];
  const hours = Math.floor(minutes / MINUTES_PER_HOUR2);
  const rest = minutes % MINUTES_PER_HOUR2;
  return [rest ? `${hours}:${pad(rest)}` : String(hours), "H"];
}
function timeParts(minutes) {
  return [String(Math.floor(minutes / MINUTES_PER_HOUR2)), pad(minutes % MINUTES_PER_HOUR2)];
}
function pad(n) {
  return String(n).padStart(2, "0");
}
function stackCorner(box, slotStart, span) {
  if (box.stacked) return timeParts(slotStart);
  if (box.hiddenDuration && span.end !== null) return durationParts(span.end - span.start);
  return null;
}

// core/application/drops.ts
function readDrop(to, sections) {
  const read = to.kind === "place" ? listDrop(to.column, to.place, to.place ? sections(to.column) : null) : to;
  return read.kind === "group" && read.group === DECIDE_LATER_GROUP ? { ...read, before: null } : read;
}
function listDrop(column, place, sections) {
  if (!place) return { kind: "list", column, before: null };
  if (place.kind === "subtask") return { kind: "nest", parent: place.parent, before: place.before };
  if (sections) return { kind: "group", list: sections.list, date: sections.date, group: place.group, before: place.before };
  return { kind: "list", column, before: place.before };
}
function acceptsDrop(target, origins) {
  switch (target) {
    case "timeline":
      return origins.length <= 1;
    case "day":
      return true;
    case "soon":
    case "soonFar":
    case "soonNear":
      return origins.every((from) => from !== "timeline");
    case "inbox":
    case "backlog":
      return origins.every((from) => from === "inbox" || from === "backlog" || from === "soon" || from === "soonFar" || from === "soonNear" || from === "new");
  }
}
function dropTarget(to, parentOrigin) {
  switch (to.kind) {
    case "time":
      return "timeline";
    case "clearSlot":
      return "day";
    case "list":
    case "place":
      return to.column;
    case "group":
    case "title":
      return to.list === "now" || to.date !== null ? "day" : to.list;
    case "nest":
      return parentOrigin(to.parent);
  }
}
function takesDrop(origins, to, parentOrigin) {
  const target = dropTarget(to, parentOrigin);
  return target !== null && acceptsDrop(target, origins);
}
function placesInGap(column, from, grouped) {
  return from === "new" || from === column || grouped;
}
function dropMove(from, to, day) {
  switch (to.kind) {
    case "time":
      return { kind: "toTime", from, start: to.start, day };
    case "clearSlot":
      return { kind: "clearSlot" };
    case "group":
      return { kind: "moveToGroup", list: to.list, group: to.group, before: to.before, date: to.date ?? void 0 };
    case "title":
      return { kind: "moveToGroup", list: to.list, group: null, before: null, date: to.date ?? void 0 };
    case "nest":
      return { kind: "nest", parent: to.parent, before: to.before };
    case "list":
      if (from === "timeline") return { kind: "clearSlot", place: { before: to.before, date: day } };
      if (to.column === "day") return from === "day" ? { kind: "moveBefore", before: to.before, date: day } : { kind: "moveToList", date: day };
      if (to.column === "soonFar" || to.column === "soonNear") return { kind: "moveToGroup", list: to.column, group: null, before: to.before };
      if (to.before) return { kind: "moveBefore", before: to.before, date: day };
      return from === "day" ? { kind: "moveToSoon", date: day } : { kind: "moveToEnd", section: to.column };
  }
}
function dropMoves(tasks, to, day) {
  if (tasks.length === 1) return { kind: "one", key: tasks[0].key, move: dropMove(tasks[0].from, to, day) };
  const steps = tasks.flatMap(({ key, from }) => {
    const move = dropMove(from, to, day);
    return move.kind === "toTime" || move.kind === "clearSlot" ? [] : [{ key, change: move }];
  });
  return { kind: "many", steps };
}

// core/application/picks.ts
var NO_PICKS = { picking: false, picked: [], anchor: null };
function togglePick(picks, id) {
  if (picks.picked.includes(id)) return { ...picks, picked: picks.picked.filter((other) => other !== id), anchor: null };
  return { ...picks, picked: [...picks.picked, id], anchor: id };
}
function pickRun(picks, id, cards) {
  const from = picks.anchor === null ? -1 : cards.indexOf(picks.anchor);
  const to = cards.indexOf(id);
  if (from < 0 || to < 0) return togglePick(picks, id);
  const run2 = cards.slice(Math.min(from, to), Math.max(from, to) + 1).filter((other) => other !== id && !picks.picked.includes(other));
  return { ...picks, picked: [...picks.picked, ...run2, ...picks.picked.includes(id) ? [] : [id]], anchor: id };
}
function tapPick(picks, id, from, cards, keys) {
  const pickable = canPick(from);
  if (pickable && keys.shift && !keys.mod) return { took: true, picks: pickRun(picks, id, cards), opens: null };
  if (picks.picking) return { took: true, picks: pickable ? togglePick(picks, id) : picks, opens: null };
  if (pickable && keys.mod) return { took: true, picks: togglePick(picks, id), opens: null };
  if (picks.picked.includes(id) && picks.picked.length > 1) return { took: true, picks, opens: "bulk" };
  return { took: false, picks: NO_PICKS, opens: "own" };
}
function setPicking(picks, on) {
  return on ? { ...picks, picking: true } : NO_PICKS;
}
function pressedBeside(picks) {
  return picks.picking ? picks : NO_PICKS;
}
function liftedPicks(picks, id) {
  return picks.picking || picks.picked.includes(id) ? picks : NO_PICKS;
}

// core/application/projectsDrop.ts
var COLUMN_OF = { now: "day", soon: "soon", soonFar: "soonFar", soonNear: "soonNear", inbox: "inbox", backlog: "backlog" };
function listOf2(item2) {
  return item2.list === "done" ? null : item2.list;
}
function carriedOf(item2) {
  return { id: item2.id, list: item2.list, origin: originOf(item2), shown: true };
}
function shownItem(view, key) {
  for (const section of view.sections) for (const row of section.rows) if (samePlace(row.item.key, key)) return row.item;
  return null;
}
function carriedIn(view, card) {
  const item2 = shownItem(view, card.key);
  if (item2) return carriedOf(item2);
  if (!card.lifted) throw new StaleTaskError();
  return { ...card.lifted, shown: false };
}
function carriedInFile(view, entry, card) {
  const item2 = shownItem(view, card.key);
  if (item2) return carriedOf(item2);
  if (!card.lifted) throw new StaleTaskError();
  return { id: entry.id, list: entry.section, origin: originOf({ list: entry.section, slot: entry.task.slot, dueDate: entry.task.dueDate }), shown: false };
}
function planOf(view, carried2, place) {
  const section = view.sections.find((s) => s.group === place.group);
  if (!section) throw new StaleTaskError();
  const at = place.before === null ? section.cards.length : section.cards.findIndex((card) => samePlace(card.item.key, place.before));
  if (at < 0) throw new StaleTaskError();
  const kept = (card) => !carried2.some((item2) => item2.id === card.item.id);
  const above = section.cards.slice(0, at).filter(kept).pop();
  const below = section.cards.slice(at).find(kept);
  const anchors = [...above ? [{ kind: "after", item: above.item }] : [], ...below ? [{ kind: "before", item: below.item }] : []];
  const anchor = anchors.find((a) => enters(carried2, targetList(a))) ?? anchors[0] ?? { kind: "empty", list: null };
  return { anchor, project: partProject(view, section) };
}
function enters(carried2, target) {
  if (target === null) return true;
  const moving = carried2.filter((item2) => listOf2(item2) !== target).map((item2) => item2.origin);
  return moving.length === 0 || moving.every((origin) => origin !== null) && acceptsDrop(COLUMN_OF[target], moving);
}
function targetList(anchor) {
  return anchor.kind === "empty" ? anchor.list : listOf2(anchor.item);
}
function projectsTakes(view, cards, place) {
  if (!view.reorders) return false;
  if (place.kind === "subtask") return nestsUnder(view, place.parent);
  return takes(view, cards.map((card) => carriedIn(view, card)), place);
}
function projectsPlusTakes(view, place) {
  if (place.kind === "subtask") return view.reorders && nestsUnder(view, place.parent);
  return view.sections.find((s) => s.group === place.group)?.newTask != null;
}
function projectsPlusPlace(view, place) {
  if (!projectsPlusTakes(view, place)) return null;
  if (place.kind === "subtask") return place;
  const section = view.sections.find((s) => s.group === place.group);
  return { kind: "task", group: place.group, before: endOf(section) };
}
function takes(view, carried2, place) {
  if (!(view.sections.find((s) => s.group === place.group)?.takes ?? true)) return false;
  return enters(carried2, targetList(planOf(view, carried2, place).anchor));
}
function nestsUnder(view, key) {
  for (const section of view.sections) {
    const at = section.rows.findIndex((row) => samePlace(row.item.key, key));
    if (at < 0) continue;
    const top = section.rows.slice(0, at + 1).reverse().find((row) => row.level === 0);
    return section.takes && !(top?.item.projects.some((p) => p.folder) ?? false);
  }
  return false;
}
function projectsDropSteps(view, doc, entryOf, cards, place, today) {
  if (!view.reorders) throw new StaleTaskError();
  if (place.kind === "subtask") {
    if (!nestsUnder(view, place.parent)) return [];
    return cards.map((card) => ({ key: card.key, change: { kind: "nest", parent: place.parent, before: place.before } }));
  }
  const carried2 = cards.map((card) => carriedInFile(view, entryOf(card.key), card));
  if (!takes(view, carried2, place)) return [];
  const plan = planOf(view, carried2, place);
  const { anchor } = plan;
  const target = targetList(anchor);
  const dropped = new Set(cards.map((card) => entryOf(card.key).id));
  const spot = target === null ? null : spotOf(doc, anchor, target, entryOf, dropped);
  return cards.flatMap((card, i) => {
    const item2 = carried2[i];
    const moves = [];
    if (spot !== null && target !== null) {
      if (listOf2(item2) === target) moves.push({ key: card.key, change: { kind: "reorder", group: spot.group, before: spot.before } });
      else {
        const move = dropMove(item2.origin, { kind: "group", list: target, date: null, group: spot.group, before: spot.before }, today);
        if (move.kind === "toTime" || move.kind === "clearSlot") throw new StaleTaskError();
        moves.push({ key: card.key, change: move });
      }
    }
    const project = projectFor(view, plan, item2);
    if (project !== void 0 && !sameProject(card.from, project)) moves.push({ key: card.key, change: { kind: "swapProject", from: card.from, to: project } });
    return moves;
  });
}
function spotOf(doc, anchor, list, entryOf, dropped) {
  if (anchor.kind === "empty") return { group: null, before: null };
  const entry = entryOf(anchor.item.key);
  if (anchor.kind === "before") return { group: entry.group, before: keyOf(entry) };
  const next = doc.tasks(list).find((other) => other.index > entry.index && other.group === entry.group && !dropped.has(other.id));
  return { group: entry.group, before: next ? keyOf(next) : null };
}
function projectFor(_view, plan, _item) {
  return plan.project;
}
function partProject(view, section) {
  return section.group === null ? projectOfNode(view.selected) : projectOfNode(section.key);
}
function sameProject(a, b) {
  return a === null || b === null ? a === b : projectKey(a) === projectKey(b);
}
function projectsLandingOf(view, id, group) {
  const parts = [...view.sections.filter((s) => group !== void 0 && s.group === group), ...view.sections.filter((s) => group === void 0 || s.group !== group)];
  for (const section of parts) {
    const index = section.cards.findIndex((card) => card.item.id === id);
    if (index >= 0) {
      const card = section.cards[index];
      return { kind: "card", id, item: card.item, card: card.id, section: section.key, index };
    }
  }
  for (const section of parts) {
    const rowAt = section.rows.findIndex((row2) => row2.level > 0 && row2.item.id === id);
    if (rowAt < 0) continue;
    const row = section.rows[rowAt];
    const parent = section.rows.slice(0, rowAt).reverse().find((r) => r.level === row.level - 1);
    return { kind: "subtask", id, item: row.item, parent: parent.item.id, index: parent.item.subtasks.findIndex((sub) => sub.id === id) };
  }
  return { kind: "away", id, item: null };
}

// core/application/undoNotice.ts
function undoNotice(step, outcome) {
  if (outcome !== "conflict") return null;
  return step === "undo" ? "Can’t undo: the tasks file changed" : "Can’t redo: the tasks file changed";
}

// core/application/sourceWords.ts
function alertText(tone) {
  if (tone === "old") return "Out of date";
  if (tone === "broken") return "Refresh failed";
  return "";
}
function dayWords(alert) {
  return { alert: alertText(alert), notInUse: "Not in use", notInUseNote: "The timeline takes a calendar from these only when the files above go out of date." };
}
var NAMES = { google: { name: "Google Calendar", short: "Google" }, iphone: { name: "iPhone calendars", short: "iPhone" }, work: { name: "Work calendar", short: "Work" } };
function problemText(problem) {
  switch (problem.kind) {
    case "loggedOut":
      return "not logged in";
    case "fileMissing":
      return "file missing";
    case "unreadable":
      return "file unreadable";
    case "noAnswer":
      return `no answer in ${problem.seconds} s`;
    case "failed":
      return shortFailure(problem.detail);
  }
}
var FAILURE_CHARS = 40;
function shortFailure(detail) {
  const head = detail.replace(/:\s*[{[<][\s\S]*$/, "").trim();
  const line = head.split(/\r?\n/)[0].trim();
  return line.length <= FAILURE_CHARS ? line : `${line.slice(0, FAILURE_CHARS - 1)}…`;
}
function sourceWords(status) {
  const names = NAMES[status.source];
  const at = status.updatedAt;
  const date = status.updatedDate === null ? "" : dayMonth(status.updatedDate);
  const relative = !at ? "" : status.updatedDay === "today" ? "today" : status.updatedDay === "yesterday" ? "yesterday" : date;
  const clock = at ? minutesToHHMM(at.getHours() * 60 + at.getMinutes()) : "";
  const time = !at ? "" : status.updatedDay === "today" ? clock : status.updatedDay === "yesterday" ? `Yesterday ${clock}` : `${date} ${clock}`;
  const sub = status.problem ? problemText(status.problem) : status.kind === "exported" ? `Exported from ${status.detail ?? "file"}` : at ? `Updated ${relative}` : "Not updated yet";
  return { name: names.name, short: names.short, sub, time, alert: alertText(status.tone) };
}

// core/application/calendarChoice.ts
var keyText2 = (key) => `${key.account}
${key.title}`.toLowerCase();
var PHONE_ACCOUNT = "iPhone";
var apart = (title) => `${PHONE_ACCOUNT} · ${title}`;
var GOOGLE_ORDER = ["google", "iphone", "work"];
var OTHER_ORDER = ["iphone", "work"];
var CalendarChoice = class {
  constructor(files, hidden, staleAfterMs, now) {
    this.files = files;
    this.staleAfterMs = staleAfterMs;
    this.now = now;
    this.googleEmail = files.get("google")?.calendars.find((c) => c.account !== null)?.account ?? null;
    const phone = files.get("iphone")?.calendars ?? [];
    const google = this.googleEmail === null ? null : phoneGoogleAccount(files.get("google").calendars, phone);
    this.phoneGoogleIds = new Set(
      phone.filter((c) => google !== null && phoneAccountOf(c) === google).flatMap((c) => c.calendarId === null ? [] : [c.calendarId])
    );
    this.hidden = new Set(hidden.map(keyText2));
  }
  known() {
    const found = /* @__PURE__ */ new Map();
    for (const source of GOOGLE_ORDER) {
      for (const calendar of this.files.get(source)?.calendars ?? []) {
        const key = this.keyOf(source, calendar);
        const text = keyText2(key);
        if (found.has(text)) continue;
        const name = source === "work" && key.title === apart(calendar.title) ? calendar.title : key.title;
        found.set(text, { key, accountName: key.account === "" ? PHONE_ACCOUNT : key.account, name, color: calendar.color, google: source === "google" || this.isGoogle(key) });
      }
    }
    return [...found.values()].sort(
      (a, b) => Number(b.google) - Number(a.google) || byAccount(a.key.account, b.key.account) || textOrder(a.key.title, b.key.title)
    );
  }
  day(start3, end) {
    const events = [];
    const used = /* @__PURE__ */ new Set();
    let stale = false;
    for (const calendar of this.known()) {
      if (this.hidden.has(keyText2(calendar.key))) continue;
      const source = this.sourceFor(calendar, start3);
      if (source === null) continue;
      const file = this.files.get(source);
      used.add(source);
      if (!this.fresh(file)) stale = true;
      const text = keyText2(calendar.key);
      events.push(...file.events.filter((e) => keyText2(this.keyOf(source, calendarOf(e))) === text && touchesSpan(e, start3, end)));
    }
    return { events: events.sort((a, b) => a.start.getTime() - b.start.getTime()), used, stale };
  }
  sourceFor(calendar, day) {
    const text = keyText2(calendar.key);
    const candidates = (calendar.google ? GOOGLE_ORDER : OTHER_ORDER).filter((source) => {
      const file = this.files.get(source);
      return file !== void 0 && covers(file, day) && file.calendars.some((c) => keyText2(this.keyOf(source, c)) === text);
    });
    const fresh = candidates.find((source) => this.fresh(this.files.get(source)));
    if (fresh) return fresh;
    return candidates.reduce(
      (best, source) => best === null || this.files.get(source).exportedAt > this.files.get(best).exportedAt ? source : best,
      null
    );
  }
  fresh(file) {
    return this.now.getTime() - file.exportedAt.getTime() <= this.staleAfterMs;
  }
  isGoogle(key) {
    return this.googleEmail !== null && key.account === this.googleEmail;
  }
  /** The calendar a file's row or event belongs to, the same across the files. */
  keyOf(source, ref) {
    if (source === "work") return this.scriptableKey(ref);
    if (source === "iphone" && ref.calendarId !== null && this.phoneGoogleIds.has(ref.calendarId)) return { account: this.googleEmail, title: ref.title };
    return { account: ref.account ?? "", title: ref.title };
  }
  /** Scriptable knows no account: the phone's calendar with the same id, else the only calendar so titled, else its own. */
  scriptableKey(ref) {
    const phone = this.files.get("iphone")?.calendars.find((c) => ref.calendarId !== null && c.calendarId === ref.calendarId);
    if (phone) return this.keyOf("iphone", phone);
    const titled = /* @__PURE__ */ new Map();
    for (const source of ["google", "iphone"]) {
      for (const c of this.files.get(source)?.calendars ?? []) {
        if (c.title !== ref.title) continue;
        const key = this.keyOf(source, c);
        titled.set(keyText2(key), key);
      }
    }
    if (titled.size === 1) return [...titled.values()][0];
    return { account: "", title: titled.size === 0 ? ref.title : apart(ref.title) };
  }
};
function phoneAccountOf(calendar) {
  return calendar.sourceId ? `id:${calendar.sourceId}` : `name:${calendar.account ?? ""}`;
}
function phoneGoogleAccount(google, phone) {
  const titles = new Set(google.map((c) => c.title.toLowerCase()));
  const shared = /* @__PURE__ */ new Map();
  for (const calendar of phone) {
    if (!titles.has(calendar.title.toLowerCase())) continue;
    const account = phoneAccountOf(calendar);
    shared.set(account, (shared.get(account) ?? 0) + 1);
  }
  const ranked = [...shared.entries()].sort((a, b) => b[1] - a[1]);
  if (ranked.length === 0 || ranked[1]?.[1] === ranked[0][1]) return null;
  return ranked[0][0];
}
function byAccount(a, b) {
  if (a === b) return 0;
  if (a === "") return 1;
  if (b === "") return -1;
  return textOrder(a, b);
}
function textOrder(a, b) {
  const x = letters(a);
  const y = letters(b);
  if (x !== y) return x < y ? -1 : 1;
  return a === b ? 0 : a < b ? -1 : 1;
}
function letters(name) {
  return name.toLowerCase().replace(/ё/g, "е");
}
function calendarOf(e) {
  return { title: e.calendar, account: e.account, calendarId: e.calendarId };
}
function touchesSpan(e, start3, end) {
  return e.start < end && (e.end > start3 || e.start >= start3);
}
function covers(file, day) {
  if (file.from !== null && file.to !== null) return file.from <= day && day < file.to;
  if (file.events.length === 0) return false;
  const first = Math.min(...file.events.map((e) => e.start.getTime()));
  const last = Math.max(...file.events.map((e) => e.end.getTime()));
  const dayEnd2 = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
  return first < dayEnd2 && day.getTime() <= last;
}

// core/application/calendarDays.ts
function localTime(date, plusDays, hour) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d + plusDays, hour);
}
var DayWindow = class {
  constructor(date, boundary) {
    this.timedStart = localTime(date, 0, boundary.startHour);
    this.timedEnd = localTime(date, 1, boundary.startHour);
    this.dateStart = localTime(date, 0, 0);
    this.dateEnd = localTime(date, 1, 0);
  }
  /** What to choose the events from: both spans. */
  get fetchStart() {
    return this.dateStart;
  }
  get fetchEnd() {
    return this.timedEnd;
  }
  shows(e) {
    return e.allDay ? touchesSpan(e, this.dateStart, this.dateEnd) : touchesSpan(e, this.timedStart, this.timedEnd);
  }
};
var CalendarDays = class {
  constructor(choice, boundary) {
    this.choice = choice;
    this.boundary = boundary;
  }
  day(date) {
    const span = new DayWindow(date, this.boundary);
    const chosen = this.choice.day(span.fetchStart, span.fetchEnd);
    return { ...chosen, events: chosen.events.filter((e) => span.shows(e)) };
  }
  /** The timed events that overlap `from`–`to`, each as the day showing it has it, once each, by start. */
  timedBetween(from, to) {
    const found = /* @__PURE__ */ new Map();
    for (let date = this.boundary.dayOf(from); new DayWindow(date, this.boundary).timedStart < to; date = addDays(date, 1)) {
      for (const e of this.day(date).events) {
        if (!e.allDay && e.start < to && e.end > from && !found.has(e.id)) found.set(e.id, e);
      }
    }
    return [...found.values()].sort((a, b) => a.start.getTime() - b.start.getTime());
  }
};

// core/application/calendarMigration.ts
function migratedHidden(settings, known, googleIds2) {
  const checked = new Set(settings.google.calendarIds.map((id) => googleIds2.get(id)).filter((t) => t !== void 0));
  const googleChoice = settings.google.calendarIds.length > 0 && googleIds2.size > 0;
  const named = settings.workCalendarTitles.map((t) => t.trim().toLowerCase()).filter((t) => t !== "");
  return known.filter((c) => c.google ? googleChoice && !checked.has(c.key.title) : named.length > 0 && !named.includes(c.key.title.toLowerCase())).map((c) => c.key);
}
function hiddenNow(settings, known, google) {
  return settings.calendarsMigrated ? [...settings.hiddenCalendars] : migratedHidden(settings, known, googleIds(google));
}
function googleIds(google) {
  return new Map((google?.calendars ?? []).flatMap((c) => c.calendarId === null ? [] : [[c.calendarId, c.title]]));
}

// core/application/shownCalendars.ts
var MINUTE_MS2 = 6e4;
var ShownCalendars = class {
  constructor(files, settings, now) {
    this.files = files;
    this.settings = settings;
    this.now = now;
  }
  /** Every calendar the files hold, hidden or not. */
  known() {
    return this.choice([]).known();
  }
  /** The calendars the settings hide, the old choice carried over until it is. */
  hidden() {
    return hiddenNow(this.settings, this.known(), this.files.get("google"));
  }
  /** The calendar's days, cut at the day's start, of the calendars shown. */
  days() {
    return new CalendarDays(this.choice(this.hidden()), new DayBoundary(this.settings.dayStartHour));
  }
  choice(hidden) {
    return new CalendarChoice(this.files, hidden, this.settings.staleAfterMinutes * MINUTE_MS2, this.now);
  }
};

// core/application/googleLogin.ts
function googleLoggedIn(settings) {
  return settings.google.refreshToken !== "";
}

// core/application/calendarDay.ts
var KINDS2 = { google: "synced", iphone: "exported", work: "exported" };
var MINUTE_MS3 = 6e4;
var LOGGED_OUT = { kind: "loggedOut" };
var WINDOW_ORDER = ["google", "iphone", "work"];
var NO_DAY_EVENTS = { events: [], allDay: [], timed: [], statuses: [], stale: false, alert: "none", words: dayWords("none") };
var ALERTS = ["none", "old", "broken"];
function alertOf(tone) {
  return tone === "old" || tone === "broken" ? tone : "none";
}
var CalendarDay = class {
  constructor(reading, settings, now) {
    this.reading = reading;
    this.settings = settings;
    this.now = now;
  }
  /** The day's events as the screen shows them; staleness counts from now. */
  events(date) {
    const chosen = this.shown().days().day(date);
    const events = chosen.events;
    const shown3 = (name) => events.filter((e) => e.source === name).length;
    const statuses = [...this.reading.sources].sort((a, b) => WINDOW_ORDER.indexOf(a) - WINDOW_ORDER.indexOf(b)).map((source) => this.status(source, shown3(source), chosen.used.has(source)));
    const inUse = statuses.filter((s) => s.used);
    const alert = inUse.map((s) => alertOf(s.tone)).reduce((worst, a) => ALERTS.indexOf(a) > ALERTS.indexOf(worst) ? a : worst, "none");
    return {
      events,
      allDay: events.filter((e) => e.allDay),
      timed: events.filter((e) => !e.allDay),
      statuses: [...inUse, ...statuses.filter((s) => !s.used)],
      stale: chosen.stale,
      alert,
      words: dayWords(alert)
    };
  }
  /** The timed events of the calendars shown that overlap `from`–`to`: the phone's meetings. */
  timedBetween(from, to) {
    return this.shown().days().timedBetween(from, to);
  }
  /** The event is over by the clock: it is drawn grey. */
  isPast(event) {
    return event.end.getTime() <= this.now.getTime();
  }
  /** Every calendar the files list, Google's first, each once; whether each is shown. */
  known() {
    const hidden = new Set(this.hidden().map(keyText2));
    return this.shown().known().map((c) => ({ account: c.key.account, title: c.key.title, accountName: c.accountName, name: c.name, color: c.color, shown: !hidden.has(keyText2(c.key)) }));
  }
  /** The settings that show or hide one calendar. */
  shownChange(account, title, shown3) {
    const others = this.hidden().filter((k) => k.account !== account || k.title !== title);
    return { hiddenCalendars: shown3 ? others : [...others, { account, title }], calendarsMigrated: true };
  }
  /** On the phone, once both Google's and the phone's files are there: the old choice becomes the list of hidden calendars; null when not now. */
  carryOver(canMigrate) {
    const google = this.reading.files.get("google");
    const withIds = google !== void 0 && google.calendars.some((c) => c.calendarId !== null);
    if (this.settings.calendarsMigrated || !canMigrate || !withIds || !this.reading.files.has("iphone")) return null;
    return { hiddenCalendars: this.hidden(), calendarsMigrated: true };
  }
  hidden() {
    return this.shown().hidden();
  }
  shown() {
    return new ShownCalendars(this.reading.files, this.settings, this.now);
  }
  status(source, shown3, used) {
    const problem = this.problem(source);
    const file = this.reading.files.get(source);
    const updatedAt = file?.exportedAt ?? null;
    const old = this.isOld(updatedAt);
    const tone = toneOf(used, old, problem !== null);
    const facts = {
      source,
      kind: KINDS2[source],
      problem,
      updatedAt,
      updatedDay: updatedAt === null ? null : this.relationOf(updatedAt),
      updatedDate: updatedAt === null ? null : localDateOf(updatedAt),
      detail: this.reading.fed(source) ? null : file?.device ?? null,
      tone
    };
    return { ...facts, events: shown3, stale: problem !== null || old, used, words: sourceWords(facts) };
  }
  /** Google logged out says so, whatever its file: there is none to fetch, or what is left of an old login. */
  problem(source) {
    if (source === "google" && !googleLoggedIn(this.settings)) return LOGGED_OUT;
    return this.reading.problem(source);
  }
  /** How the calendar date of `at` stands to the clock's: a moment's today and yesterday are calendar days, not the plugin's day. */
  relationOf(at) {
    return dayRelation(localDateOf(at), localDateOf(this.now));
  }
  isOld(updatedAt) {
    if (updatedAt === null) return true;
    return this.now.getTime() - updatedAt.getTime() > this.settings.staleAfterMinutes * MINUTE_MS3;
  }
};
function toneOf(used, old, problem) {
  if (!used) return "spare";
  if (!old) return "plain";
  return problem ? "broken" : "old";
}

// core/application/contracts.ts
var StaleTaskError = class extends Error {
  constructor() {
    super("stale task");
    this.code = "staleTask";
    this.name = "StaleTaskError";
  }
};
var TasksFileMissingError = class extends Error {
  constructor(path) {
    super(`tasks file missing: ${path}`);
    this.path = path;
    this.code = "tasksFileMissing";
    this.name = "TasksFileMissingError";
  }
};

// core/application/agent/agentMeta.ts
var FIELD_NAMES = ["minutes", "energy", "place", "who"];
var SOURCES = ["max", "jarvis"];
var UNKNOWN = "unknown";
var ENERGY = ["low", "medium", "high"];
var PLACES = ["home", "computer", "phone", "city", "anywhere"];
var WHO = ["max", "agent"];
var MOST_MINUTES = 600;
var META_SYNC_LIMIT = 15;
var NO_META = { version: 2, tasks: {} };
function metaFrom(text) {
  if (text === null) return null;
  const parsed = JSON.parse(text);
  if (parsed?.version !== 2 || parsed.tasks === null || typeof parsed.tasks !== "object") throw new Error("not Jarvis's metadata");
  return parsed;
}
function metaFields(ask) {
  const fields = {};
  const by = ask.by === void 0 ? "jarvis" : ask.by;
  if (!SOURCES.includes(by)) throw new AgentError("badArgument", `--by takes ${SOURCES.join(" or ")}: who gave the values`);
  const unknown = (v) => v === null || v === UNKNOWN;
  for (const name of FIELD_NAMES) if (ask[name] !== void 0 && unknown(ask[name])) fields[name] = null;
  if (ask.minutes !== void 0 && !unknown(ask.minutes)) {
    const minutes = Number(ask.minutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > MOST_MINUTES) throw new AgentError("badArgument", `--minutes takes a whole number from 1 to ${MOST_MINUTES}`);
    fields.minutes = minutes;
  }
  const word = (name, words) => {
    if (ask[name] === void 0 || unknown(ask[name])) return void 0;
    if (!words.includes(ask[name])) throw new AgentError("badArgument", `--${name} takes ${words.join(", ")} or ${UNKNOWN}`);
    return ask[name];
  };
  const energy = word("energy", ENERGY);
  const place = word("place", PLACES);
  const who = word("who", WHO);
  if (energy) fields.energy = energy;
  if (place) fields.place = place;
  if (who) fields.who = who;
  if (Object.keys(fields).length === 0) throw new AgentError("badArgument", "meta set takes --minutes, --energy, --place or --who");
  return { fields, by };
}
var AgentMeta = class _AgentMeta {
  constructor(file, titleKey2) {
    this.file = file;
    this.titleKey = titleKey2;
  }
  get data() {
    return this.file;
  }
  /** The stored key of the entry for a title, any case and spacing; none when there is no entry. */
  keyOf(title) {
    const key = this.titleKey(title);
    return Object.keys(this.file.tasks).find((stored) => this.titleKey(stored) === key);
  }
  /** The titles' keys that two or more of these open tasks have. */
  duplicated(open) {
    const counts2 = /* @__PURE__ */ new Map();
    for (const task of open) counts2.set(this.titleKey(task.title), (counts2.get(this.titleKey(task.title)) ?? 0) + 1);
    return new Set([...counts2].filter(([, n]) => n > 1).map(([key]) => key));
  }
  /** The metadata a read joins on each open top-level task of a title no other has, by ref. */
  joined(open) {
    const twice = this.duplicated(open);
    const joined2 = /* @__PURE__ */ new Map();
    for (const task of open) {
      if (twice.has(this.titleKey(task.title))) continue;
      const key = this.keyOf(task.title);
      if (key !== void 0) joined2.set(task.ref, this.wire(this.file.tasks[key], task));
    }
    return joined2;
  }
  wire(entry, task) {
    const { seen, minutes, energy, place, who } = entry;
    const unknown = FIELD_NAMES.filter((name) => entry[name] === null);
    const byMax = FIELD_NAMES.filter((name) => entry[name] !== void 0 && entry.by?.[name] === "max");
    return {
      ...typeof minutes === "number" && { minutes },
      ...energy && { energy },
      ...place && { place },
      ...who && { who },
      ...unknown.length > 0 && { unknown },
      ...byMax.length > 0 && { byMax },
      seen,
      ...this.isStale(entry, task) && { stale: true }
    };
  }
  /** The estimates were set for another step than the one the task shows now (done, a new first step, a rename). */
  isStale(entry, task) {
    return entry.step !== void 0 && this.titleKey(entry.step) !== this.titleKey(stepOf(task));
  }
  /**
   * Keys of one title merged (the earliest `seen`, the newest estimates); every open task of a title no other has and no
   * entry registered, seen today; the entries of titles no open task has removed. Then the tasks whose four fields are not
   * all set, or stale, in `open`'s order, at most `limit`.
   */
  sync(open, today, limit = META_SYNC_LIMIT, steps = []) {
    if (!Number.isInteger(limit) || limit < 1) throw new AgentError("badArgument", "--limit takes a whole number from 1");
    const titles = new Map(open.map((task) => [this.titleKey(task.title), task.title]));
    const stepKeys = new Set(steps.map((title) => this.titleKey(title)));
    const groups = /* @__PURE__ */ new Map();
    for (const stored of Object.keys(this.file.tasks)) groups.set(this.titleKey(stored), [...groups.get(this.titleKey(stored)) ?? [], stored]);
    const tasks = {};
    let merged = 0;
    let removed2 = 0;
    for (const [key, stored] of groups) {
      const entries = stored.map((k) => this.file.tasks[k]);
      if (!titles.has(key)) {
        const kept2 = stepKeys.has(key) ? stored.filter((k) => this.file.tasks[k].nested) : [];
        for (const k of kept2) tasks[k] = this.file.tasks[k];
        removed2 += stored.length - kept2.length;
        continue;
      }
      merged += stored.length - 1;
      const seen = entries.map((e) => e.seen).sort()[0];
      const newest = [...entries].sort((a, b) => (b.set ?? "") > (a.set ?? "") ? 1 : (b.set ?? "") < (a.set ?? "") ? -1 : 0)[0];
      const { nested: _nested, ...entry } = newest;
      tasks[titles.get(key)] = { ...entry, seen };
    }
    const twice = this.duplicated(open);
    let registered = 0;
    const kept = new _AgentMeta({ version: 2, tasks }, this.titleKey);
    for (const task of open) {
      if (twice.has(this.titleKey(task.title)) || kept.keyOf(task.title) !== void 0) continue;
      tasks[task.title] = { seen: today };
      registered++;
    }
    const next = new _AgentMeta({ version: 2, tasks }, this.titleKey);
    const wanted = open.flatMap((task) => {
      if (twice.has(this.titleKey(task.title))) return [];
      const entry = tasks[next.keyOf(task.title)];
      const why = next.isStale(entry, task) ? "stale" : FIELD_NAMES.some((name) => entry[name] === void 0) ? "missing" : null;
      return why === null ? [] : [{ ...task, why }];
    });
    const duplicates = [...new Set(open.filter((task) => twice.has(this.titleKey(task.title))).map((task) => task.title))];
    return { meta: next, answer: { registered, merged, removed: removed2, tasks: wanted.slice(0, limit), more: Math.max(0, wanted.length - limit), duplicates } };
  }
  /**
   * The fields given set on the task's entry, recorded for its step today, each with who gave it; a new entry is seen
   * today. A guess (`jarvis`) leaves alone a field Max gave while the entry is fresh (`kept`); Max's word sets any.
   */
  set(task, open, fields, by, today) {
    this.needUnique(task, open);
    const key = this.keyOf(task.title);
    const was = key === void 0 ? { seen: today } : this.file.tasks[key];
    const fresh = !this.isStale(was, task);
    const kept = FIELD_NAMES.filter((name) => fields[name] !== void 0 && by === "jarvis" && fresh && was[name] !== void 0 && was.by?.[name] === "max");
    const given = FIELD_NAMES.filter((name) => fields[name] !== void 0 && !kept.includes(name));
    if (given.length === 0) return { meta: this, kept };
    const values = Object.fromEntries(given.map((name) => [name, fields[name]]));
    const sources = { ...was.by, ...Object.fromEntries(given.map((name) => [name, by])) };
    const entry = { ...was, ...values, by: sources, step: stepOf(task), set: today };
    return { meta: this.with(key, task.title, entry), kept };
  }
  /** The titles a `nest` made steps: their entries kept while the step is open (`sync`). */
  nested(titles) {
    let meta2 = this;
    for (const title of titles) {
      const key = meta2.keyOf(title);
      if (key !== void 0) meta2 = meta2.with(key, key, { ...meta2.file.tasks[key], nested: true });
    }
    return meta2;
  }
  /** The four fields gone, `seen` kept. */
  clear(task, open) {
    this.needUnique(task, open);
    const key = this.keyOf(task.title);
    if (key === void 0) return this;
    const { seen } = this.file.tasks[key];
    return this.with(key, task.title, { seen });
  }
  /**
   * The program's renames carried: an entry moves to its task's new title, never over another task's entry (a title an
   * entry has already keeps it; both tasks then fall under `duplicates`).
   */
  carried(moves) {
    let meta2 = this;
    for (const move of moves) {
      const from = meta2.keyOf(move.from);
      const there = meta2.keyOf(move.to);
      if (from === void 0 || there !== void 0 && there !== from) continue;
      const { [from]: entry, ...rest } = meta2.file.tasks;
      meta2 = new _AgentMeta({ version: 2, tasks: { ...rest, [move.to]: entry } }, this.titleKey);
    }
    return meta2;
  }
  needUnique(task, open) {
    if (this.duplicated(open).has(this.titleKey(task.title))) throw new AgentError("notAllowed", "two open tasks have this title: metadata goes on neither; rename one first");
  }
  with(key, title, entry) {
    const tasks = { ...this.file.tasks };
    if (key !== void 0) delete tasks[key];
    tasks[title] = entry;
    return new _AgentMeta({ version: 2, tasks }, this.titleKey);
  }
};
function carriable(moves, open, titleKey2) {
  const owners = /* @__PURE__ */ new Map();
  const count = (title, by) => owners.set(titleKey2(title), (owners.get(titleKey2(title)) ?? 0) + by);
  for (const title of open) count(title, 1);
  return moves.filter((move) => {
    const one3 = owners.get(titleKey2(move.from)) === 1;
    count(move.from, -1);
    count(move.to, 1);
    return one3;
  });
}
function stepOf(task) {
  return task.nextStep?.title ?? task.title;
}

// core/application/agent/AgentWrites.ts
var JOURNAL_PACKS = 50;
var JOURNAL_SHOWN = 10;
var STATUS = { open: "todo", "in-progress": "inProgress", done: "done", "wont-do": "cancelled" };
var FIELDS = ["title", "status", "place", "date", "due", "time", "section", "part", "labels", "projects", "repeat", "decideLater", "description", "subtasks", "collapsed", "nextStep"];
var NOT_ALLOWED = {
  move: "a subtask stands under its task, a closed task lies in Done: name the task, or reopen it first",
  toList: "the task stands on the timeline: a list takes no time; take its time off first (time <ref> none), then move it",
  removeDue: "the task has no due date the core takes off (today's stays)",
  setProject: "a subtask's projects are its task's: assign the task",
  firstStep: "a closed task gets no first step",
  fold: "a task without an open subtask has nothing to fold",
  annotate: "the task is closed: reopen it first",
  folder: "a folder only holds projects: no task is given one",
  nestInside: "a task goes under no task of its own: not itself, not one of its subtasks",
  closed: "the task is closed: reopen it first",
  timed: "the task stands on the timeline: a task on a time goes into no task and no list; take its time off first (time <ref> none)",
  nestTakes: "the parent does not take this task, as on the screen: under a task of Inbox or Backlog only a task of Inbox, Backlog or undated Soon; under a closed task none; move the task or the parent first",
  liftTop: "the task is no step: lift takes a subtask out of its task (a task moves by move)",
  repeat: "the task is closed: a closed task repeats no more; reopen it first",
  decideLater: "a closed task is put off no more, and a repeating one comes back by itself: reopen it, or take its repeat off (repeat <ref> none), first",
  liftTakes: "that list does not take this step, as on the screen: Inbox and Backlog take only a step of a task in Inbox, Backlog or undated Soon; lift it to soon or a day, then move it"
};
var REFUSED = { inside: "nestInside", closed: "closed", timed: "timed", notStep: "liftTop" };
var COLUMN = { inbox: "inbox", backlog: "backlog", soon: "soon", soonFar: "soonFar", soonNear: "soonNear" };
var USE_INSTEAD = {
  project: "a project goes by --project (add) or assign, never in the text",
  label: "a label goes by --label (add) or label, never in the text",
  date: "a date goes by --to <day> (add) or move, never in the text",
  time: "a time goes by --time (add) or time, never in the text",
  repeat: "a repeat goes by repeat <ref> <rule>, never in the text",
  fold: "folding goes by fold or unfold, never in the text",
  decideLater: "putting a task off goes by decide-later, never in the text",
  status: "a status goes by status, never in the text",
  checkbox: "a checkbox line is a subtask: make it by subtasks (or first-step), never in a description"
};
var WHOLE_TASK = /* @__PURE__ */ new Set(["repeat", "decide-later"]);
var REPEAT_FORMS = "repeat takes a rule in the product's words: every day, every 3 days, every week (on the task's weekday), every week on Mon, Wed, every 2 weeks on Mon, Fri, every month (on the task's day), every month on the 5th, every 2 months on the 5th, every 3 days when done (or after done: counted from the day it is done), daily, weekly, monthly; none (null in a pack) takes the repeat off";
var NOTHING = {
  same: "nothing to write: the task already is so",
  moved: "only the task's line moved: its place and its fields are the same, its order in the list may differ",
  reordered: "the step stands elsewhere among its task's steps"
};
var REF_FIELDS = ["task", "under", "before"];
var AgentWrites = class {
  constructor(s) {
    this.s = s;
  }
  /** A pack of steps (a single command is a pack of one): what each did, the journal with it, the titles it moved. */
  async apply(steps, run2, journal) {
    const tidied = await this.tidy();
    this.checkShape(steps);
    const named = /* @__PURE__ */ new Map();
    const skipped = /* @__PURE__ */ new Map();
    for (const [i, step] of steps.entries()) {
      if (step.item !== void 0 && skipped.has(step.item)) continue;
      try {
        named.set(i, await this.resolve(step));
      } catch (e) {
        if (run2.skipStale && step.item !== void 0 && e instanceof AgentError && e.code === "staleTask") skipped.set(step.item, { item: step.item, error: { code: e.code, message: e.message } });
        else throw placed(e, step, i);
      }
    }
    this.skipDependents(steps, skipped);
    const before = await this.s.text();
    const aliases = /* @__PURE__ */ new Map();
    const answers = [];
    const moves = [];
    const nested = [];
    await this.s.undo.together(async () => {
      for (const [i, step] of steps.entries()) {
        if (step.item !== void 0 && skipped.has(step.item)) continue;
        try {
          const open = step.do === "rename" || step.do === "nest" ? (await this.openTasks()).map((task) => task.title) : [];
          const { answer: answer3, top } = await this.step(step, named.get(i) ?? {}, aliases);
          answers.push({ step, answer: answer3 });
          moves.push(...carriable(movedTitle(answer3), open, this.s.titleKey));
          if (top) nested.push(...nestedTitle(answer3, open, this.s.titleKey));
        } catch (e) {
          throw placed(e, step, i);
        }
      }
    });
    const wrote = await this.s.text() !== before;
    const items = itemsOf(answers);
    const id = wrote && !run2.dryRun ? this.packId(this.packStep(), journal) : void 0;
    const answer2 = {
      ...id !== void 0 && { pack: id },
      dryRun: run2.dryRun ?? false,
      ...tidied && { tidied: true },
      items,
      ...skipped.size > 0 && { skipped: [...skipped.values()] }
    };
    if (id === void 0) return { answer: answer2, journal: null, moves: run2.dryRun ? moves : [], ...run2.dryRun && nested.length > 0 && { nested } };
    const pack = { id, at: this.moment(), items: items.map((item2) => ({ ...item2.item !== void 0 && { item: item2.item }, steps: item2.steps.map(journalStep) })), step: this.packStep() };
    return { answer: answer2, journal: { version: 1, packs: [...journal?.packs ?? [], pack].slice(-JOURNAL_PACKS) }, moves, ...nested.length > 0 && { nested } };
  }
  /**
   * The pack `id` taken back over the file as it is now, everything else changed since kept: the core is composed with
   * that pack's step as its one step to undo (`packToUndo`). A line of it changed since: `undoConflict`, nothing written.
   */
  async undo(pack, journal, dryRun) {
    const tidied = await this.tidy();
    const open = (await this.openTasks()).map((task) => task.title);
    const outcome = await this.s.undo.undo();
    if (outcome !== "done") throw new AgentError("undoConflict", "a line the pack wrote, or one beside it, changed since (by hand, Sync or a later pack): nothing was taken back; propose the reverse as a new pack", void 0, void 0, { pack: pack.id, items: pack.items });
    const answer2 = { undone: pack.id, at: pack.at, dryRun, items: pack.items, ...tidied && { tidied: true } };
    const moves = carriable(pack.items.flatMap((item2) => item2.steps.flatMap((step) => step.was === void 0 ? [] : [{ from: step.title, to: step.was }])).reverse(), open, this.s.titleKey);
    if (dryRun) return { answer: answer2, journal: null, moves };
    const at = this.moment();
    return { answer: answer2, journal: { ...journal, packs: journal.packs.map((p) => p.id === pack.id ? { ...p, undone: at } : p) }, moves };
  }
  /** The last packs, newest first, each with what its items did and whether it was taken back. */
  journal(journal, limit = JOURNAL_SHOWN) {
    if (!Number.isInteger(limit) || limit < 1) throw new AgentError("badArgument", "--limit takes a whole number from 1");
    const packs = [...journal?.packs ?? []].reverse().slice(0, limit);
    return { packs: packs.map(({ id, at, items, undone }) => ({ id, at, items, ...undone !== void 0 && { undone } })) };
  }
  /** `meta sync`: Jarvis's metadata brought up to the open tasks, and the tasks it lacks or holds stale. */
  async metaSync(stored, limit) {
    const open = await this.openTasks();
    const { meta: meta2, answer: answer2 } = this.metaOver(stored).sync(open, this.s.days.today(), limit, await this.openSteps());
    return { answer: answer2, meta: changedMeta(stored, meta2.data) };
  }
  /** `meta set`: the fields given on each task's entry, recorded for its next step today. */
  async metaSet(stored, asks) {
    if (asks.length === 0) throw new AgentError("badArgument", "meta set takes at least one task");
    const open = await this.openTasks();
    let meta2 = this.metaOver(stored);
    const named = [];
    const kept = /* @__PURE__ */ new Map();
    for (const ask of asks) {
      const task = await this.metaTask(ask.task, open);
      const { fields, by } = metaFields(ask);
      const set = meta2.set(task, open, fields, by, this.s.days.today());
      meta2 = set.meta;
      if (set.kept.length > 0) kept.set(task.ref, set.kept);
      named.push(task);
    }
    const answer2 = this.metaAnswer(meta2, named, open);
    return { answer: { tasks: answer2.tasks.map((t) => kept.has(t.ref) ? { ...t, kept: kept.get(t.ref) } : t) }, meta: changedMeta(stored, meta2.data) };
  }
  /** `meta clear`: the task's four fields gone, `seen` kept. */
  async metaClear(stored, ref) {
    const open = await this.openTasks();
    const task = await this.metaTask(ref, open);
    const meta2 = this.metaOver(stored).clear(task, open);
    return { answer: this.metaAnswer(meta2, [task], open), meta: changedMeta(stored, meta2.data) };
  }
  /** The metadata with the program's renames carried (`TitleMove`) and its nested titles kept (`nested`): null when nothing changed. */
  carried(stored, moves, nested = []) {
    return changedMeta(stored, this.metaOver(stored).carried(moves).nested(nested).data);
  }
  metaOver(stored) {
    return new AgentMeta(stored ?? NO_META, this.s.titleKey);
  }
  /** The titles of the open steps (subtasks) at every depth: where a nested task's entry waits (`AgentMeta.sync`). */
  async openSteps() {
    return this.s.drops.openStepTitles((await this.s.tasks.openTasks()).map(({ item: item2 }) => item2));
  }
  /** The open top-level tasks, in `all`'s order, brief. */
  async openTasks() {
    return (await this.s.reads.all({ brief: true })).tasks;
  }
  /** The open top-level task a ref names: a subtask is `badArgument` (a step is described on its task), a closed task `notAllowed`. */
  async metaTask(ref, open) {
    const found = open.find((task) => task.ref === ref.trim());
    if (found !== void 0) return found;
    const key = await this.s.reads.keyOfRef(ref);
    if (key.path.length > 0) throw new AgentError("badArgument", "a subtask is a step: its estimates go on its task (meta set <the task's ref>)");
    throw new AgentError("notAllowed", "the task is closed: metadata is kept for open tasks only");
  }
  metaAnswer(meta2, named, open) {
    const joined2 = meta2.joined(open);
    return { tasks: named.map((task) => ({ ref: task.ref, title: task.title, meta: joined2.get(task.ref) })) };
  }
  /** The step a pack's id names, to compose the core with: no id `badArgument`, none in the journal `unknownPack`, taken back already `nothingToUndo`. */
  static packToUndo(journal, id) {
    if (id === void 0 || id.trim() === "") throw new AgentError("badArgument", "undo takes a pack's id: the pack a write answered");
    const pack = journal?.packs.find((p) => p.id === id.trim());
    if (pack === void 0) throw new AgentError("unknownPack", `no pack ${JSON.stringify(id)} in the journal: run journal`);
    if (pack.undone !== void 0) throw new AgentError("nothingToUndo", `the pack ${id} was taken back already (${pack.undone})`);
    return pack;
  }
  /** The journal as the file holds it; none for no file. A broken one throws: the host sets it aside. */
  static journalFrom(text) {
    if (text === null) return null;
    const parsed = JSON.parse(text);
    if (parsed?.version !== 1 || !Array.isArray(parsed.packs)) throw new Error("not a journal");
    return parsed;
  }
  /**
   * The tasks file there (`tasksFileMissing` without it) and today's tidy written first, outside the pack's step, as the
   * plugin does (every read tidies too): whether it changed the file.
   */
  async tidy() {
    const before = await this.s.text();
    await this.s.reads.ready();
    await this.s.tasks.normalize();
    return await this.s.text() !== before;
  }
  /** The pack's shape: aliases made once and named after they are made, the arguments each command needs. */
  checkShape(steps) {
    if (steps.length === 0) throw new AgentError("badArgument", "a pack takes at least one step");
    const made = /* @__PURE__ */ new Set();
    steps.forEach((step, i) => {
      const bad = (message) => new AgentError("badArgument", message, void 0, placeOf(step, i));
      for (const field of REF_FIELDS) {
        const ref = step[field];
        if (ref?.startsWith("@") && !made.has(ref.slice(1))) throw bad(`${ref} names no task an earlier add made (as)`);
      }
      if (step.as !== void 0) {
        if (step.do !== "add") throw bad("as goes with add");
        if (made.has(step.as)) throw bad(`as ${JSON.stringify(step.as)} twice`);
        made.add(step.as);
      }
      if (step.do !== "add" && step.task === void 0) throw bad(`${step.do} takes a task`);
      if (step.do === "add" && step.task !== void 0) throw bad("add takes no task: --under names its parent");
      if (step.do === "describe" && step.desc === void 0) throw bad("describe replaces the description: give --desc, its descHash as last read");
      if (step.do === "trace" && step.stopped !== void 0 && step.desc === void 0) throw bad("trace --stopped replaces where the work stopped: give --desc, the descHash as last read");
      if (step.do === "trace" && step.dialog === void 0 && step.result === void 0 && step.stopped === void 0) throw bad("trace takes --dialog, --result or --stopped");
      if (step.do !== "nest" && step.before !== void 0) throw bad("before goes with nest");
      if (step.do === "repeat" && step.rule === void 0) throw bad(`repeat takes rule: ${REPEAT_FORMS}`);
      if (step.do !== "repeat" && step.rule !== void 0) throw bad("rule goes with repeat");
      if (step.do === "nest" && step.under === void 0) throw bad("nest takes under: the task it goes under");
      if (step.do === "nest" && (step.to !== void 0 || step.section !== void 0)) throw bad("nest takes no to or section: a step stands under its task");
      if (step.do === "lift" && step.to === void 0) throw bad("lift takes a place: to");
      if (step.do !== "add" && step.do !== "nest" && step.under !== void 0) throw bad("under goes with add or nest");
      if (step.do === "add" && step.under !== void 0 && (step.to !== void 0 || step.section !== void 0 || step.time !== void 0 || (step.project?.length ?? 0) > 0)) throw bad("--under takes no --to, --section, --time or --project: a subtask stands under its task");
    });
  }
  /** The tasks a step names, by their ids for this run, from the refs read; a `desc` given checked against the description now. */
  async resolve(step) {
    const named = {};
    for (const field of REF_FIELDS) {
      const ref = step[field];
      if (ref !== void 0 && !ref.startsWith("@")) named[field] = await this.named(ref);
    }
    if (named.task !== void 0 && step.desc !== void 0) {
      const item2 = await this.itemOf(named.task);
      if (descHash(item2.description ?? void 0) !== step.desc.trim()) throw new AgentError("staleTask", "the description changed since the read (its descHash differs): read the task again");
    }
    return named;
  }
  async named(ref) {
    const key = await this.s.reads.keyOfRef(ref);
    const item2 = await this.s.tasks.find(key, "");
    if (item2 === null) throw new AgentError("staleTask", "the task is no longer where the ref says: read again");
    return { id: item2.id };
  }
  /** Items with a step naming a task an item left out would have made are left out too (`after`). */
  skipDependents(steps, skipped) {
    for (let grew = true; grew; ) {
      grew = false;
      const lost = /* @__PURE__ */ new Map();
      for (const step of steps) if (step.as !== void 0 && step.item !== void 0 && skipped.has(step.item)) lost.set(step.as, step.item);
      for (const step of steps) {
        if (step.item === void 0 || skipped.has(step.item)) continue;
        const after = REF_FIELDS.map((field) => step[field]).flatMap((ref) => ref?.startsWith("@") && lost.has(ref.slice(1)) ? [lost.get(ref.slice(1))] : [])[0];
        if (after !== void 0) {
          skipped.set(step.item, { item: step.item, after });
          grew = true;
        }
      }
    }
  }
  /** One step: its task found by its id, the one core write it means, the task before and after. */
  async step(step, named, aliases) {
    const idOf = (ref, resolved) => ref?.startsWith("@") ? aliases.get(ref.slice(1)) : resolved?.id;
    if (step.do === "add") {
      const id2 = await this.add(step, idOf(step.under, named.under));
      if (step.as !== void 0) aliases.set(step.as, id2);
      const after2 = await this.wired(id2);
      return { answer: { do: step.do, task: after2?.ref ?? "", ...step.as !== void 0 && { as: step.as }, changed: [...FIELDS.filter((f) => after2?.[f] !== void 0)], after: after2 }, top: false };
    }
    const asked = idOf(step.task, named.task);
    const item2 = WHOLE_TASK.has(step.do) ? await this.wholeOf(asked) : await this.itemOf({ id: asked });
    const id = item2.id;
    const before = await this.s.reads.taskAt(item2.key);
    const was = await this.s.text();
    const parent = step.do === "nest" ? await this.itemOf({ id: idOf(step.under, named.under) }) : null;
    const note = parent !== null ? await this.nest(item2, parent, idOf(step.before, named.before)) : step.do === "lift" ? await this.lift(step, item2) : await this.write(step, item2);
    const after = await this.wired(id);
    const wrote = await this.s.text() !== was;
    const reparented = wrote && (step.do === "lift" || parent !== null && !parent.allSubtasks.some((sub) => sub.id === id));
    const changed4 = [...changedFields(before, after), ...reparented ? ["parent"] : []];
    const moved4 = changed4.length === 0 && wrote;
    const nested = parent !== null && wrote ? this.s.drops.nestEffects(item2, parent) : void 0;
    const effects = id === asked ? nested : { wholeTask: item2.title };
    const answer2 = {
      do: step.do,
      task: after?.ref ?? before.ref,
      changed: changed4,
      ...changed4.length === 0 && { note: moved4 ? parent !== null ? NOTHING.reordered : NOTHING.moved : note ?? NOTHING.same },
      ...effects !== void 0 && { effects },
      before,
      after,
      ...parent !== null && { parent: await this.wired(parent.id) }
    };
    return { answer: answer2, top: this.s.drops.topLevel(item2) };
  }
  /** A new task where the step says, as the quick entry writes it there: its id. */
  async add(step, under) {
    const text = this.typed(step.text);
    if (step.note !== void 0) this.plain(step.note, "description");
    const labels = (step.label ?? []).map((name) => this.labelName(name));
    const projects = [];
    for (const name of step.project ?? []) projects.push((await this.project(name)).name);
    let place;
    if (step.under !== void 0) place = { kind: "subtask", parent: (await this.itemOf({ id: under })).key, before: null };
    else if (step.time !== void 0) {
      if (step.section !== void 0) throw new AgentError("badArgument", "--time takes no --section: the timeline has none");
      const to = step.to === void 0 ? null : await this.placeNamed(step.to);
      if (to !== null && to.kind !== "day") throw new AgentError("badArgument", "--time goes with a day: --to today, tomorrow, a date or +N");
      place = { kind: "slot", slot: slotOf(step.time, to?.date ?? this.s.days.today(), this.s.days.boundary()) };
    } else place = await this.newPlace(step.to ?? "inbox", step.section);
    const created = await this.s.tasks.createWithId(text, place, null, labels, projects.length > 0 ? projects : void 0, null, step.note ?? null);
    if (created === null) throw new AgentError("blank", "the text is blank: nothing to write");
    return created.id;
  }
  /** The one core write a step means; a note when it wrote nothing on purpose. */
  async write(step, item2) {
    const t = this.s.tasks;
    const key = item2.key;
    switch (step.do) {
      case "rename":
        await t.rename(key, this.typed(step.text));
        return void 0;
      case "first-step":
        if (!item2.can.firstStep) throw notAllowed("firstStep");
        await t.firstStep(key, this.typed(step.text));
        return void 0;
      case "subtasks": {
        const texts = step.texts ?? (step.text === void 0 ? [] : [step.text]);
        if (texts.every((text) => t.isBlank(text))) throw new AgentError("blank", "every text is blank: nothing to write");
        for (const text of texts) this.plain(text, "title");
        await t.addSubtasks(key, texts);
        return void 0;
      }
      case "fold":
        if (!item2.can.fold) throw notAllowed("fold");
        await t.setCollapsed(key, true);
        return void 0;
      case "unfold":
        await t.setCollapsed(key, false);
        return void 0;
      case "move":
        return this.move(step, item2);
      case "time":
        return this.time(step, item2);
      case "undate":
        if (!item2.can.removeDue) throw notAllowed("removeDue");
        await t.removeDue([key]);
        return void 0;
      case "status": {
        const status = STATUS[step.status ?? ""];
        if (status === void 0) throw new AgentError("badArgument", "status takes open, in-progress, done or wont-do");
        await t.setStatus(key, status);
        return void 0;
      }
      case "section":
        return this.section(step, item2);
      case "label": {
        const name = this.labelName(step.name ?? step.text ?? "");
        const has2 = item2.labels.some((label) => label.name === name);
        if (has2 !== (step.off ?? false)) return has2 ? "the label is on already" : "the label is off already";
        await t.toggleLabel([key], name);
        return void 0;
      }
      case "assign":
        return this.assign(step, item2);
      case "repeat":
        return this.repeat(step, item2);
      case "decide-later":
        return this.decideLater(step, item2);
      case "describe":
        await this.describe(key, { kind: "own", markdown: this.plain(step.markdown ?? step.text ?? "", "description") });
        return void 0;
      case "note":
        if (!item2.can.annotate) throw notAllowed("annotate");
        await this.describe(key, { kind: "point", text: this.typed(step.text, "description") });
        return void 0;
      case "context":
        if (!item2.can.annotate) throw notAllowed("annotate");
        await this.describe(key, { kind: "context", text: this.typed(step.text, "description") });
        return void 0;
      case "trace":
        if (!item2.can.annotate) throw notAllowed("annotate");
        await this.describe(key, { kind: "trace", ...step.dialog !== void 0 && { dialog: step.dialog }, ...step.result !== void 0 && { result: step.result }, ...step.stopped !== void 0 && { stopped: step.stopped } });
        return void 0;
      default:
        throw new AgentError("badArgument", `${step.do} is no write`);
    }
  }
  /**
   * The task, with its subtasks and description, a step of `parent`, right before its step `before` or last: the screen's
   * drag into a card, the very check (`TaskService.takes`) and the very write (`drop` at a `nest` place). The core takes the
   * task's own projects off (a step's projects are its task's) and opens a folded parent so the step is seen; a pack that
   * wants it folded folds it after (`fold`). A step put among its own parent's steps is a reorder.
   */
  async nest(item2, parent, beforeId) {
    const refusal = this.s.drops.nestRefusal(item2, parent);
    if (refusal !== null) throw notAllowed(REFUSED[refusal]);
    const from = originOf(item2);
    if (from === null) throw notAllowed("closed");
    let before = null;
    if (beforeId !== void 0) {
      before = parent.allSubtasks.find((sub) => sub.id === beforeId) ?? null;
      if (before === null) throw new AgentError("badArgument", "before names a step right under the parent: one of its subtasks (task <parent's ref> lists them)");
    }
    if (before?.id === item2.id) return "the step is there already";
    const to = { kind: "nest", parent: parent.key, before: before?.key ?? null };
    if (!await this.s.tasks.takes([from], to)) throw notAllowed("nestTakes");
    await this.s.tasks.drop([{ key: item2.key, from }], to, this.s.days.today());
    return void 0;
  }
  /**
   * A step taken out of its task into a list or a day, at the end of its part without a section (`ScreenView.titleDrops`,
   * the drop on a column's title) or of a section: the screen's drag of a step out of a card, its check and its write. It
   * keeps its subtasks and description, and takes its task's projects on its own line.
   */
  async lift(step, item2) {
    const refusal = this.s.drops.liftRefusal(item2);
    if (refusal !== null) throw notAllowed(REFUSED[refusal]);
    const from = originOf(item2);
    if (from === null) throw notAllowed("closed");
    const place = await this.placeNamed(step.to ?? "");
    const today = this.s.days.today();
    let to;
    let day = today;
    if (place.kind === "list") {
      const list = place.list;
      to = step.section === void 0 ? (await this.s.tasks.screen(today)).titleDrops[COLUMN[list]] : { kind: "group", list, date: null, group: await this.sectionIn(list, step.section), before: null };
    } else {
      day = place.date;
      const column = this.s.tasks.dayColumn(place.date);
      to = step.section === void 0 ? (await this.s.tasks.screen(place.date)).titleDrops.day : { kind: "group", list: column.list, date: column.date, group: await this.sectionIn(column.list, step.section), before: null };
    }
    if (!await this.s.tasks.takes([from], to)) throw notAllowed("liftTakes");
    await this.s.tasks.drop([{ key: item2.key, from }], to, day);
    return void 0;
  }
  describe(key, edit) {
    return this.s.tasks.editDescription(key, edit);
  }
  /** A list (Pick a date's list tiles) or a day (Today, Tomorrow, Pick a date); with a section, into that section's end. */
  async move(step, item2) {
    if (!item2.can.move) throw notAllowed("move");
    if (step.to === void 0) throw new AgentError("badArgument", "move takes a place: inbox, backlog, soon, soon-far, soon-near or a day");
    const place = await this.placeNamed(step.to);
    const key = item2.key;
    if (place.kind === "list") {
      if (!item2.can.toList) throw notAllowed("toList");
      if (step.section !== void 0) await this.s.tasks.moveToGroup(key, place.list, await this.sectionIn(place.list, step.section), null);
      else await this.s.tasks.sendTo([key], LIST_PLACEMENT[place.list]);
      return void 0;
    }
    if (step.section !== void 0) {
      const list = this.s.tasks.dayColumn(place.date).list;
      await this.s.tasks.moveToGroup(key, list, await this.sectionIn(list, step.section), null, place.date);
    } else await this.s.tasks.postponeAll([key], place.date);
    return void 0;
  }
  /** On the timeline (the task's own day, else today; `day` names another), or off it with its date kept. */
  async time(step, item2) {
    const time = (step.time ?? step.text ?? "").trim();
    if (time === "none") {
      await this.s.tasks.clearSlot(item2.key);
      return void 0;
    }
    const refusal = this.s.drops.timeRefusal(item2);
    if (refusal !== null) throw notAllowed(REFUSED[refusal]);
    const today = this.s.days.today();
    const own = item2.day !== null && this.s.days.side(item2.day) !== "past" ? item2.day : today;
    await this.s.tasks.setSlot(item2.key, slotOf(time, step.day === void 0 ? own : this.dayNamed(step.day), this.s.days.boundary()));
    return void 0;
  }
  /** Into a section of its own list, or out of every section (`none`); a name the list lacks only with `new`. */
  async section(step, item2) {
    if (!item2.can.move) throw notAllowed("move");
    const list = item2.list;
    const name = (step.name ?? step.text ?? "").trim();
    if (name === "") throw new AgentError("blank", "section takes a name, or none");
    const group = name.toLowerCase() === "none" ? null : step.new ? (await this.sectionNamed(list, name)).found ?? name : await this.sectionIn(list, name);
    await this.s.tasks.toSection([item2.key], group);
    return void 0;
  }
  /** A project added or taken off as the Project page does; `none` takes every one off; `new` makes it first. */
  async assign(step, item2) {
    if (!item2.can.setProject) throw notAllowed("setProject");
    const name = (step.name ?? step.text ?? "").trim();
    if (name === "") throw new AgentError("blank", "assign takes a project's name, or none");
    if (name.toLowerCase() === "none") {
      if (item2.projects.length === 0) return "the task has no project already";
      await this.s.tasks.setProject([item2.key], null);
      return void 0;
    }
    if (step.new) {
      if (step.off) throw new AgentError("badArgument", "--new takes no --off");
      const made = await this.s.tasks.newProject(name, [item2.key]);
      if (made === null) throw notAllowed("folder");
      return void 0;
    }
    const project = await this.project(name);
    const has2 = item2.projects.some((p) => p.name === project.name);
    if (has2 !== (step.off ?? false)) return has2 ? "the task has the project already" : "the task has not the project";
    await this.s.tasks.toggleProject([item2.key], project.name);
    return void 0;
  }
  /**
   * The task menu's Repeat page: the rule set or replaced, or taken off (`none`, null), by the very write the page makes
   * (`setRepeat`, the rule without its anchor, which the core sets at the task's day); its rule again writes nothing, as
   * the page writes nothing then. A closed task repeats no more.
   */
  async repeat(step, item2) {
    const words = step.rule === null ? "none" : (step.rule ?? "").trim();
    const rule = words.toLowerCase() === "none" ? null : this.s.repeatNamed(words, item2.whole.repeatDay);
    if (rule === null && words.toLowerCase() !== "none") throw new AgentError("badArgument", `not a repeat: ${JSON.stringify(words)}; ${REPEAT_FORMS}`);
    if (!item2.whole.repeatable) throw notAllowed("repeat");
    if (sameRule(rule, item2.whole.repeat)) return rule === null ? "the task has no repeat already" : "the task repeats so already";
    await this.s.tasks.setRepeat(item2.key, rule);
    return void 0;
  }
  /** The task menu's Decide later: put off to a day, or by the core's own next interval (no day). */
  async decideLater(step, item2) {
    const date = step.to === void 0 ? null : this.dayNamed(step.to);
    if (date !== null && this.s.days.side(date) === "today") throw new AgentError("badArgument", "a task is put off to tomorrow or a later day");
    if (!item2.can.decideLater) throw notAllowed("decideLater");
    await this.s.tasks.decideLater([item2.key], date);
    return void 0;
  }
  /** A place a task is put in: a list (`soon` while Soon is split is its near part) or a day not past. */
  async placeNamed(text) {
    const word = text.trim().toLowerCase();
    const funnel = this.s.tasks.funnel();
    const lists = { inbox: "inbox", backlog: "backlog", soon: funnel.split ? "soonNear" : "soon", ...funnel.split && { "soon-far": "soonFar", "soon-near": "soonNear" } };
    if (lists[word] !== void 0) return { kind: "list", list: lists[word] };
    if (funnel.split) {
      for (const part2 of ["soonFar", "soonNear"]) if (funnel.names[part2].trim().toLowerCase() === word) return { kind: "list", list: part2 };
    }
    if (!funnel.split && (word === "soon-far" || word === "soon-near")) throw new AgentError("badArgument", "Soon is not split: say soon");
    return { kind: "day", date: this.dayNamed(text) };
  }
  /** Where `add` puts a task: the end of a section of a list, or of a day's list (today's is Now). */
  async newPlace(to, section) {
    const place = await this.placeNamed(to);
    if (place.kind === "list") return { kind: "list", list: place.list, group: section === void 0 ? null : await this.sectionIn(place.list, section), before: null };
    const list = this.s.tasks.dayColumn(place.date).list;
    return { kind: "day", date: place.date, group: section === void 0 ? null : await this.sectionIn(list, section), before: null };
  }
  /** A section of the list by its name, any case: `unknownSection` with the list's names. */
  async sectionIn(list, name) {
    const { found, names } = await this.sectionNamed(list, name);
    if (found === void 0) throw new AgentError("unknownSection", `no section ${JSON.stringify(name)} in that list`, names);
    return found;
  }
  /**
   * The one lookup of a section by name for every command (`--section`, `section`, `section --new`): the list's sections
   * as the core reads them (`listSections`), the name matched ignoring case and the spaces around it; `--new` makes a
   * section only when none matches, so a case never makes a second one.
   */
  async sectionNamed(list, name) {
    const names = ((await this.s.tasks.listSections())[list] ?? []).flatMap((section) => section.name === null ? [] : [section.name]);
    const found = names.find((section) => section.trim().toLowerCase() === name.trim().toLowerCase());
    return { ...found !== void 0 && { found }, names };
  }
  /** A label's name as the settings have it, by its name or its title, any case: `unknownLabel` with the labels' titles. */
  labelName(text) {
    const word = text.trim().toLowerCase();
    const levels = this.s.tasks.labelLevels();
    const found = levels.find((level) => level.name.toLowerCase() === word || labelTitle(level.name).toLowerCase() === word);
    if (found === void 0) throw new AgentError("unknownLabel", `no label ${JSON.stringify(text)}`, levels.map((level) => labelTitle(level.name)));
    return found.name;
  }
  /** A project of the tree by its name as every project call matches it: `unknownProject` with the closest names, a folder `notAllowed`. */
  async project(name) {
    const match = await this.s.tasks.projectNodeNamed(name);
    const project = match.node === null ? void 0 : this.s.tasks.projects().find((p) => projectNodeOf(p.name) === match.node);
    if (project === void 0) throw new AgentError("unknownProject", `no project named ${JSON.stringify(name)}`, match.candidates);
    if (project.folder) throw notAllowed("folder");
    return project;
  }
  dayNamed(text) {
    const date = this.s.days.dayNamed(text.trim());
    if (date === null) throw new AgentError("badArgument", `not a place or a day: ${JSON.stringify(text)}; give inbox, backlog, soon, today, tomorrow, YYYY-MM-DD or +N`);
    if (this.s.days.side(date) === "past") throw new AgentError("badArgument", `${date} is past: a task is put on today or a later day`);
    return date;
  }
  /** A text as typed: `blank` for nothing, `badArgument` for structure in it (`plain`). */
  typed(text, as = "title") {
    if (text === void 0 || this.s.tasks.isBlank(text)) throw new AgentError("blank", "the text is blank: nothing to write");
    return this.plain(text, as);
  }
  /** Typed text never becomes structure (Decision 32): a text that would make a field, or a description with a checkbox line, is refused, naming what to use. */
  plain(text, as) {
    const structure = this.s.typedStructure(text, as);
    if (structure !== null) throw new AgentError("badArgument", `the text would write a ${structure} into the file: ${USE_INSTEAD[structure]}`);
    return text;
  }
  /** The task with this id for this run, closed ones and subtasks too. */
  async itemOf(named) {
    const item2 = await this.byId(named.id);
    if (item2 === null) throw gone();
    return item2;
  }
  /** The whole task the one with this id belongs to: itself, or the top task it is a step of. */
  async wholeOf(id) {
    const whole2 = (await this.wholeTasks()).find((task) => within([task], id) !== null);
    if (whole2 === void 0) throw gone();
    return whole2;
  }
  async byId(id) {
    return within(await this.wholeTasks(), id);
  }
  async wholeTasks() {
    return [...(await this.s.tasks.openTasks()).map((t) => t.item), ...await this.s.tasks.doneView()];
  }
  /** The task as `task <ref>` answers it now; null when it is gone. */
  async wired(id) {
    const item2 = await this.byId(id);
    return item2 === null ? null : this.s.reads.taskAt(item2.key);
  }
  /** The pack's undo step as the journal keeps it: the last step done, its ids taken off (they live one run). */
  packStep() {
    const done = this.s.undoState().done;
    return (done[done.length - 1] ?? []).map(({ removedIds: _removed, addedIds: _added, ...hunk }) => hunk);
  }
  /** `p<YYYYMMDD>-<HHMMSS>-<4 hex>` from the clock's second and the step's hash; a suffix when the journal has it already. */
  packId(step, journal) {
    const at = this.s.clock.now();
    const base = `p${at.getFullYear()}${pad23(at.getMonth() + 1)}${pad23(at.getDate())}-${pad23(at.getHours())}${pad23(at.getMinutes())}${pad23(at.getSeconds())}-${textHash(JSON.stringify(step)).slice(0, 4)}`;
    const taken2 = new Set((journal?.packs ?? []).map((p) => p.id));
    let id = base;
    for (let n = 2; taken2.has(id); n++) id = `${base}-${n}`;
    return id;
  }
  moment() {
    const at = this.s.clock.now();
    return `${at.getFullYear()}-${pad23(at.getMonth() + 1)}-${pad23(at.getDate())}T${pad23(at.getHours())}:${pad23(at.getMinutes())}:${pad23(at.getSeconds())}`;
  }
};
var LIST_PLACEMENT = { inbox: { kind: "inbox" }, backlog: { kind: "backlog" }, soon: { kind: "soon" }, soonFar: { kind: "soonFar" }, soonNear: { kind: "soonNear" }, now: { kind: "now" } };
var pad23 = (n) => String(n).padStart(2, "0");
function changedMeta(stored, next) {
  return stored !== null && JSON.stringify(stored) === JSON.stringify(next) ? null : next;
}
function nestedTitle(answer2, open, titleKey2) {
  if (answer2.do !== "nest" || answer2.before === void 0 || answer2.after === null || answer2.changed.length === 0) return [];
  const title = answer2.before.title;
  return open.filter((t) => titleKey2(t) === titleKey2(title)).length === 1 ? [title] : [];
}
function within(items, id) {
  for (const item2 of items) {
    const found = item2.id === id ? item2 : within(item2.allSubtasks, id);
    if (found) return found;
  }
  return null;
}
function gone() {
  return new AgentError("staleTask", "the task is gone: read again");
}
function notAllowed(why) {
  return new AgentError("notAllowed", NOT_ALLOWED[why]);
}
function placeOf(step, index) {
  return { ...step.item !== void 0 && { item: step.item }, step: index };
}
function placed(e, step, index) {
  const where = placeOf(step, index);
  if (e instanceof AgentError) return e.place ? e : new AgentError(e.code, e.message, e.candidates, where, e.detail);
  const code = e.code;
  const message = e instanceof Error ? e.message : String(e);
  if (code === "staleTask") return new AgentError("staleTask", "the task changed since the read: read again", void 0, where);
  if (code === "tasksFileMissing") return new AgentError("tasksFileMissing", message, void 0, where);
  return new AgentError("failed", message, void 0, where);
}
var DAY_MINUTES = 24 * 60;
function slotOf(text, day, boundary) {
  const m = /^(\d{1,2}):(\d{2})(?:-(\d{1,2}):(\d{2}))?$/.exec(text.trim());
  const offset = (h, mm) => Number(h) < 24 && Number(mm) < 60 ? boundary.offsetOfHour(Number(h)) + Number(mm) : Number.NaN;
  const start3 = m ? offset(m[1], m[2]) : Number.NaN;
  const until = m?.[3] === void 0 ? null : offset(m[3], m[4]);
  const end = until === 0 ? DAY_MINUTES : until;
  if (Number.isNaN(start3) || end !== null && !(end > start3)) throw new AgentError("badArgument", `not a time: ${JSON.stringify(text)}; give HH:MM or HH:MM-HH:MM, the end after the start`);
  return boundary.slotAt(day, start3, end);
}
function plain(value) {
  if (Array.isArray(value)) return value.map(plain);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => key !== "ref" && key !== "descHash").map(([key, v]) => [key, plain(v)]));
}
function changedFields(before, after) {
  if (after === null) return ["status"];
  return FIELDS.filter((field) => JSON.stringify(plain(before[field])) !== JSON.stringify(plain(after[field])));
}
function movedTitle(answer2) {
  const { before, after } = answer2;
  if (!before || !after || before.place === void 0 || before.title === after.title) return [];
  return [{ from: before.title, to: after.title }];
}
function journalStep(answer2) {
  const title = answer2.after?.title ?? answer2.before?.title ?? "";
  const was = movedTitle(answer2)[0]?.from;
  return { do: answer2.do, title, ...was !== void 0 && { was }, changed: answer2.changed };
}
function itemsOf(answers) {
  const items = [];
  for (const { step, answer: answer2 } of answers) {
    const found = items.find((i) => i.item === step.item);
    if (found) found.steps.push(answer2);
    else items.push({ ...step.item !== void 0 && { item: step.item }, steps: [answer2] });
  }
  return items;
}

// core/application/CalendarPolling.ts
var CalendarPolling = class {
  constructor(deps) {
    this.deps = deps;
    this.timer = null;
    this.running = null;
    this.started = false;
    this.missed = false;
    this.lastAt = -Infinity;
  }
  /** The view opens with a fetch of its own. */
  start() {
    this.started = true;
    this.lastAt = this.deps.now();
    this.schedule();
  }
  stop() {
    this.started = false;
    this.cancel();
  }
  /** Always fetches: Refresh now. */
  refresh() {
    this.schedule();
    this.running ??= this.deps.refresh().finally(() => {
      this.running = null;
      this.lastAt = this.deps.now();
      this.missed = false;
    });
    return this.running;
  }
  /** The window got the focus or the app came to the front: a fetch, unless the last one is recent. */
  wake() {
    if (this.deps.hidden()) {
      this.missed = true;
      return;
    }
    const ms = this.deps.intervalMs();
    if (ms > 0 && this.deps.now() - this.lastAt < ms / 2) return;
    void this.refresh();
  }
  /** The view is on screen again: the tick it missed is fetched now. */
  catchUp() {
    if (this.missed && !this.deps.hidden()) void this.refresh();
  }
  tick() {
    this.timer = null;
    if (this.deps.hidden()) {
      this.missed = true;
      this.schedule();
    } else void this.refresh();
  }
  schedule() {
    this.cancel();
    const ms = this.deps.intervalMs();
    if (this.started && ms > 0) this.timer = this.deps.timers.set(() => this.tick(), ms);
  }
  cancel() {
    if (this.timer !== null) this.deps.timers.clear(this.timer);
    this.timer = null;
  }
};

// core/application/EventSource.ts
var SourceProblemError = class extends Error {
  constructor(problem, message) {
    super(message);
    this.problem = problem;
    this.name = "SourceProblemError";
  }
};

// core/application/CalendarServiceImpl.ts
var SECOND_MS = 1e3;
var ANSWER_TIMEOUT_MS = 15e3;
function problemOf(e) {
  if (e instanceof SourceProblemError) return e.problem;
  return { kind: "failed", detail: e instanceof Error ? e.message : String(e) };
}
var CalendarServiceImpl = class {
  constructor(files, feeds, clock, settings, timers, work, migration) {
    this.files = files;
    this.feeds = feeds;
    this.clock = clock;
    this.settings = settings;
    this.timers = timers;
    this.work = work;
    this.migration = migration;
    this.lastRead = /* @__PURE__ */ new Map();
    this.fileProblems = /* @__PURE__ */ new Map();
    this.feedProblems = /* @__PURE__ */ new Map();
  }
  async known() {
    await this.readFiles();
    return this.day().known();
  }
  async setShown(account, title, shown3) {
    await this.settings.update(this.day().shownChange(account, title, shown3));
  }
  events(date, reason) {
    const cached = this.cached(date);
    if (reason === "refresh") return { cached, fresh: () => this.eventsOn(date) };
    if (reason === "peek" && cached) return { cached, fresh: null };
    return { cached, fresh: () => this.eventsAround(date) };
  }
  isPast(event) {
    return this.day().isPast(event);
  }
  keepFresh(screen) {
    const polling = new CalendarPolling({
      refresh: () => screen.refresh(),
      intervalMs: () => this.settings.get().google.refreshSeconds * SECOND_MS,
      hidden: () => screen.hidden(),
      now: () => this.clock.now().getTime(),
      timers: this.timers
    });
    polling.start();
    return {
      wake: () => polling.wake(),
      catchUp: () => polling.catchUp(),
      refreshNow: () => {
        this.work.export();
        return polling.refresh();
      },
      stop: () => polling.stop()
    };
  }
  onChange(listener) {
    const offs = this.files.map((f) => f.onChange(listener));
    return () => offs.forEach((off) => off());
  }
  /** Refreshes the feeds, forced, then reads the files. */
  async eventsOn(date) {
    await this.refreshFeeds(true);
    await this.readFiles();
    return this.dayOf(date);
  }
  /** The files as they are; a feed due for a refresh runs behind, and its file's change redraws the day. */
  async eventsAround(date) {
    void this.refreshFeeds(false);
    await this.readFiles();
    return this.dayOf(date);
  }
  /** Any day from the files as last read, null before the first read. Staleness counts from now: a file written yesterday shows its orange dot today. */
  cached(date) {
    return this.lastRead.size === 0 && this.fileProblems.size === 0 ? null : this.dayOf(date);
  }
  refreshFeeds(force) {
    return Promise.all(
      this.feeds.map(
        (feed) => this.answerWithin(feed.refresh(force), ANSWER_TIMEOUT_MS).then(
          () => this.feedProblems.delete(feed.name),
          (e) => this.feedProblems.set(feed.name, problemOf(e))
        )
      )
    ).then(() => void 0);
  }
  readFiles() {
    return Promise.all(
      this.files.map(
        (file) => file.read().then(
          (read) => {
            this.lastRead.set(file.name, read);
            this.fileProblems.delete(file.name);
          },
          (e) => this.fileProblems.set(file.name, problemOf(e))
        )
      )
    ).then(() => this.carryOver());
  }
  /** Once, on the phone, when both Google's and the phone's files are there: the old choice becomes the list of hidden calendars. */
  async carryOver() {
    const carried2 = this.day().carryOver(this.migration.canMigrate());
    if (carried2) await this.settings.update(carried2);
  }
  /** The calendars' rules over the files as last read, at the clock's moment. */
  day() {
    const reading = {
      sources: this.files.map((f) => f.name),
      files: this.lastRead,
      problem: (source) => this.fileProblems.get(source) ?? this.feedProblems.get(source) ?? null,
      fed: (source) => this.feeds.some((f) => f.name === source)
    };
    return new CalendarDay(reading, this.settings.get(), this.clock.now());
  }
  answerWithin(answer2, ms) {
    let timer;
    const silence = new Promise((_, reject) => {
      timer = this.timers.set(() => reject(new SourceProblemError({ kind: "noAnswer", seconds: ms / SECOND_MS }, `no answer in ${ms / SECOND_MS} s`)), ms);
    });
    return Promise.race([answer2, silence]).finally(() => {
      if (timer !== void 0) this.timers.clear(timer);
    });
  }
  dayOf(date) {
    return this.day().events(date);
  }
};

// core/domain/IsoMoment.ts
var ISO = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
var MINUTE_MS4 = 6e4;
function isoMoment(text) {
  const m = ISO.exec(text.trim());
  if (!m) return new Date(Number.NaN);
  const [, y, mo, d, h, mi, s, fraction, zone] = m;
  const ms = fraction === void 0 ? 0 : Math.floor(Number(`0.${fraction}`) * 1e3);
  const fields = [Number(y), Number(mo) - 1, Number(d), Number(h ?? 0), Number(mi ?? 0), Number(s ?? 0), ms];
  if (!valid(fields)) return new Date(Number.NaN);
  if (h === void 0) return new Date(Date.UTC(...fields));
  if (zone === void 0) return new Date(fields[0], fields[1], fields[2], fields[3], fields[4], fields[5], fields[6]);
  return new Date(Date.UTC(...fields) - offsetMinutes(zone) * MINUTE_MS4);
}
function valid([, month, day, hour, minute, second]) {
  return month <= 11 && day >= 1 && day <= 31 && hour <= 24 && minute <= 59 && second <= 59;
}
function offsetMinutes(zone) {
  if (zone === "Z") return 0;
  const digits = zone.slice(1).replace(":", "");
  const minutes = Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2));
  return zone.startsWith("-") ? -minutes : minutes;
}

// core/application/calendarFile.ts
var GOOGLE_CALENDAR_FILE = "calendar/google.json";
var IPHONE_CALENDAR_FILE = "calendar/iphone.json";
var CALENDAR_SOURCES = ["google", "iphone", "work"];
function calendarPath(source, settings) {
  if (source === "google") return GOOGLE_CALENDAR_FILE;
  if (source === "iphone") return IPHONE_CALENDAR_FILE;
  return settings.workCalendarFile;
}
var dateOrNull = (text) => text ? isoMoment(text) : null;
function readCalendarFile(text, source) {
  const content = fileContent(text);
  const events = (content.events ?? []).map((e) => ({
    id: e.id,
    title: e.title,
    start: isoMoment(e.start),
    end: isoMoment(e.end),
    allDay: e.allDay,
    calendar: e.calendar,
    color: e.color ?? null,
    source,
    account: e.account ?? null,
    calendarId: e.calendarId ?? null
  }));
  const listed2 = content.calendars ?? eventCalendars(content.events ?? []);
  return {
    events,
    calendars: listed2.map((c) => ({ title: c.calendar, account: c.account ?? null, calendarId: c.calendarId ?? null, color: c.color ?? null, ...c.sourceId ? { sourceId: c.sourceId } : {} })),
    exportedAt: isoMoment(content.exportedAt),
    device: content.device ?? null,
    from: dateOrNull(content.from),
    to: dateOrNull(content.to),
    validUntil: dateOrNull(content.validUntil)
  };
}
function fileContent(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw unreadable("not JSON");
  }
  if (!isObject(value)) throw unreadable("not an object");
  if (typeof value.exportedAt !== "string" || Number.isNaN(isoMoment(value.exportedAt).getTime())) throw unreadable("no exportedAt");
  if (!listOf3(value.events, (e) => typeof e.start === "string" && typeof e.end === "string" && typeof e.calendar === "string")) throw unreadable("events");
  if (!listOf3(value.calendars, (c) => typeof c.calendar === "string")) throw unreadable("calendars");
  return value;
}
function unreadable(why) {
  return new SourceProblemError({ kind: "unreadable" }, `calendar file unreadable: ${why}`);
}
function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function listOf3(value, row) {
  return value === void 0 || value === null || Array.isArray(value) && value.every((r) => isObject(r) && row(r));
}
function eventCalendars(events) {
  const seen = /* @__PURE__ */ new Map();
  for (const e of events) {
    const key = `${e.account ?? ""}
${e.calendarId ?? ""}
${e.calendar}`;
    if (!seen.has(key)) seen.set(key, { calendar: e.calendar, calendarId: e.calendarId ?? null, account: e.account ?? null, color: e.color ?? null });
  }
  return [...seen.values()];
}
var IPHONE_FRESH_MS = 10 * 6e4;

// core/application/assistant/actions/aiFirstStep.ts
var NONE = "NONE";
var aiFirstStep = {
  id: "aiFirstStep",
  places: ["task"],
  labels: { idle: "AI first step", running: "Stop" },
  icon: "sparkles",
  title: "AI first step",
  failureTitle: "Couldn't find a first step",
  scope: { kind: "all" },
  briefing: "step",
  defaultPrompt: `You help me get going on one of my tasks. Below is the task: its title, its description, the goals above it (what it is for), its projects, its due date, and its subtasks (done ones are behind me). Name the one first step to take now.

A good first step moves the task itself forward: once it is done, the task is visibly closer to its result. Prefer an action with a result outside my head: send, call, book, compare, buy, measure, save, do one piece of the work. Writing something down counts only when the writing is itself the decision or the work (an outline of the talk, the text of an ad). Opening an app or a site, looking up a phone number, counting, «preparing», «thinking about» or noting what to say are not steps: they only get ready to act.

How to choose it:
- If something is unclear, the step settles the one unknown that decides the rest, in concrete terms: diagnose what is broken, find out which document is needed.
- It is the first step, not a later one: don't jump ahead to what only makes sense once that unknown is settled.
- For a choice, never choose among options that aren't written: when there are none yet, the step is to find two or three real ones, or to narrow the search to them.
- For a big or vague task, the step is one real piece of it that takes 5–15 minutes, not a plan of it.
- Open subtasks (done: false) are steps I already have. The new step must differ from every one of them: what makes the first open one doable now, or the move it lacks.
- If the task is already a single concrete action and there is nothing to add before it (a call whose reason is written, a reply), answer exactly NONE instead of repeating it.
- Use the due date only to judge urgency; never put a date into the step.
- Use only what is written: name no app, service, site, brand, level, number or place I didn't write.

Example. Task «Разобраться со страховкой машины», nothing else written. Bad: «Открыть сайт страховой» (a ritual), «Оплатить новый полис» (jumps ahead). Good: «Найти в полисе, когда он кончается» — it settles the unknown that decides the rest.

A description line that starts with «Контекст:» is context I added myself: take it as true.

Answer with the step alone, phrased like my tasks: in the language of the task, starting with a verb in the infinitive, one verb and one object, at most 10 words; no colon (not even before a list), no parentheses, no examples, no list longer than three, no period at the end. Or exactly NONE.`,
  answerSchema: {
    type: "object",
    properties: { step: { type: "string" } },
    required: ["step"],
    additionalProperties: false
  },
  emptyWords: "The task is closed or gone.",
  noneWords: "This task is a single step already: just do it.",
  read(answer2) {
    const { step } = answer2 ?? {};
    const text = typeof step === "string" ? step.trim().replace(/\.$/, "") : "";
    if (text === NONE) return { kind: "failed", why: "none" };
    return text === "" ? { kind: "failed", why: "badAnswer" } : { kind: "step", text };
  }
};

// core/application/assistant/tasks.ts
var TaskLookup = class {
  constructor(listed2) {
    this.byId = /* @__PURE__ */ new Map();
    this.parents = /* @__PURE__ */ new Map();
    const add = (item2) => {
      this.byId.set(item2.id, item2);
      for (const sub of item2.allSubtasks) {
        this.parents.set(sub.id, item2);
        add(sub);
      }
    };
    for (const items of Object.values(listed2.lists)) items.forEach(add);
  }
  /** Every task, closed ones and subtasks at every depth too. */
  all() {
    return [...this.byId.values()];
  }
  find(id) {
    return this.byId.get(id) ?? null;
  }
  /** The tasks above this one, the top one first; empty for a task. */
  above(id) {
    const chain = [];
    for (let parent = this.parents.get(id); parent; parent = this.parents.get(parent.id)) chain.unshift(parent);
    return chain;
  }
};
function drawnAnswer(chosen, tasks) {
  const above = tasks.above(chosen.id);
  const folded2 = above.find((item2) => item2.collapsed);
  if (folded2 && folded2.card.step?.id === chosen.id) return { task: folded2, card: folded2.card };
  const over = above.length > 0 ? above[above.length - 1].title : null;
  return { task: chosen, card: { ...ownCard(chosen), over } };
}

// core/application/assistant/options/labelChoices.ts
function labelChoices(settings) {
  return [{ value: null, title: "None" }, ...usableLabels(settings.labels).map((label) => ({ value: label.name, title: labelTitle(label.name) }))];
}

// core/application/assistant/options/answerLabel.ts
var REFUSED2 = "Couldn't add the label {name} to this task.";
var FAILED = "Couldn't move the label {name}.";
function carries(task, name) {
  return task?.labels.some((label) => label.name === name) ?? false;
}
var answerLabel = {
  key: "label",
  label: "Label",
  choices: labelChoices,
  afterAnswer: {
    async run(name, { task, listed: listed2 }, tasks) {
      const refused = REFUSED2.replace("{name}", labelTitle(name));
      const today = listed2.today;
      const menu = tasks.menu(task, listCardMenuFrom(task), { today, day: today, offer: await tasks.sectionOffer(today) });
      const tile = menu.labels.tiles.find((each) => each.label.name === name);
      if (!menu.groups.includes("labels") || !tile) return refused;
      if (!tile.on) {
        const [marked] = await tasks.toggleLabel([task.key], name);
        if (!carries(marked, name)) return refused;
      }
      const others = new TaskLookup(await tasks.listed()).all().filter((each) => each.id !== task.id && carries(each, name));
      if (others.length > 0) await tasks.toggleLabel(others.map((each) => each.key), name);
      return null;
    },
    failedWords: (name) => FAILED.replace("{name}", labelTitle(name))
  }
};

// core/application/assistant/options/skipLabel.ts
var ALL_KEPT = "Every task in Today and Soon is marked {name}.";
var skipLabel = {
  key: "skip",
  label: "Skip label",
  choices: labelChoices,
  keepsBack: {
    keeps: (name, task) => task.labels.some((label) => label.name === name),
    allKeptWords: (name) => ALL_KEPT.replace("{name}", labelTitle(name))
  }
};

// core/application/assistant/outcomes.ts
var STOPPED = { kind: "stopped" };
var GONE_WORDS = "That task was closed while {model} was thinking.";
var NO_MODEL_WORDS = "No model is set for the assistant. Choose one in Settings → Assistant.";
var PAGE_WORDS = {
  model: "Model",
  timeout: "Timeout",
  timeoutNote: "Seconds to wait for an answer.",
  prompts: "Prompts",
  promptsNote: "What each button asks. The shape of the answer is the plugin's own.",
  reset: "Reset to default"
};
var CONTEXT_WORDS = {
  placeholder: "What did Claude miss?",
  save: "Save",
  saveAndAsk: "Save and ask again",
  failed: "Couldn't save to this task."
};
function durationWords(seconds2) {
  if (seconds2 % 60 === 0) return seconds2 === 60 ? "1 minute" : `${seconds2 / 60} minutes`;
  return `${seconds2} seconds`;
}
function failureWords(profile, kind, timeoutSeconds) {
  return profile.words[kind].replace("{timeout}", durationWords(timeoutSeconds));
}
function goneWords(profile) {
  return GONE_WORDS.replace("{model}", profile.name);
}
function failed(action, words, detail) {
  return { kind: "failed", title: action.failureTitle, words, detail };
}

// core/application/assistant/actions/bestTask.ts
var bestTask = {
  id: "bestTask",
  places: ["more", "note"],
  labels: { idle: "Best task", running: "Stop" },
  icon: "sparkles",
  title: "Best task",
  failureTitle: "Couldn't find the best task",
  scope: { kind: "columns", columns: ["today", "soon"] },
  briefing: "candidates",
  defaultPrompt: "You help me choose the one task that matters most. Below is each thing I could start now: a task, or the next step of a bigger task, with the goals above it and, for a step, the steps after it. Pick the one whose doing would change my life the most: what becomes different for me — my relationships, health, money, work, home, freedom — once it is done. Judge by meaning, not by how the task sounds: a step is not more important because it is big, concrete, ends in a finished product or sounds responsible; a short task can matter more than a long one. Count only what this step itself gives: its goals show what it is for, but what the goals or the steps after it would give is not done by it. A due date is urgency, not impact. Don't invent what a task is for; judge by what is written. A description line that starts with «Контекст:» is context I added myself, often after an assistant misjudged that task: take it as true and weigh the task with it; it doesn't rule the task out. Answer with its ref, and in two or three short sentences in the language of my tasks, say what changes in my life when this one is done; don't speak about the other tasks.",
  answerSchema: {
    type: "object",
    properties: { taskRef: { type: "string" }, reason: { type: "string" } },
    required: ["taskRef", "reason"],
    additionalProperties: false
  },
  emptyWords: "Today and Soon have no open tasks.",
  options: [answerLabel, skipLabel],
  context: CONTEXT_WORDS,
  read(answer2, briefing, tasks) {
    const { taskRef, reason } = answer2 ?? {};
    if (typeof taskRef !== "string" || typeof reason !== "string" || !isCandidate(briefing, taskRef)) return { kind: "failed", why: "badAnswer" };
    const task = tasks.find(briefing.refs[taskRef]);
    if (!task?.open) return { kind: "failed", why: "gone" };
    return { kind: "task", taskId: task.id, note: reason };
  }
};
function isCandidate(briefing, ref) {
  return Object.prototype.hasOwnProperty.call(briefing.refs, ref);
}

// core/application/assistant/actions/findByTopic.ts
var findByTopic = {
  id: "findByTopic",
  places: ["more"],
  labels: { idle: "Find by topic", running: "Stop" },
  icon: "sparkles",
  title: "Find by topic",
  failureTitle: "Couldn't find tasks by topic",
  scope: { kind: "all" },
  briefing: "tasks",
  defaultPrompt: "You help me gather my tasks on one topic. The topic, in my words: «{topic}». Below is each of my open tasks with its ref, its list, its projects, its labels and its description; a subtask names the task it belongs to by that task's ref. Pick every task that relates to this topic by meaning, not by shared words: a task belongs when doing it serves the topic or is a part of it, even if none of the topic's words are in it. Be generous: when a task may well belong, include it — one task too many is better than one missed. Judge each task by itself: a subtask can belong while its task doesn't, and the other way round. Don't invent what a task is about; judge by what is written. A description line that starts with «Контекст:» is context I added myself: take it as true. Answer with the refs of the tasks that belong and nothing else; an empty list when none does.",
  answerSchema: {
    type: "object",
    properties: { taskRefs: { type: "array", items: { type: "string" } } },
    required: ["taskRefs"],
    additionalProperties: false
  },
  emptyWords: "There are no open tasks.",
  noneWords: "Nothing matches this topic.",
  input: { placeholder: "Topic", slot: "{topic}", label: "Topic" },
  read(answer2, briefing, tasks) {
    const { taskRefs } = answer2 ?? {};
    if (!Array.isArray(taskRefs) || !taskRefs.every((ref) => typeof ref === "string")) return { kind: "failed", why: "badAnswer" };
    if (taskRefs.length === 0) return { kind: "failed", why: "none" };
    return foundIn(taskRefs, briefing, tasks);
  }
};
function foundIn(refs, briefing, tasks) {
  const named = [...new Set(refs.filter((ref) => Object.prototype.hasOwnProperty.call(briefing.refs, ref)).map((ref) => briefing.refs[ref]))];
  if (named.length === 0) return { kind: "failed", why: "badAnswer" };
  const open = named.filter((id) => tasks.find(id)?.open === true);
  return open.length === 0 ? { kind: "failed", why: "gone" } : { kind: "tasks", taskIds: open };
}

// core/application/assistant/actions/picked.ts
function sentTasks(briefing) {
  const sent = /* @__PURE__ */ new Map();
  const { tasks } = JSON.parse(briefing.input);
  for (const task of tasks ?? []) {
    const id = Object.prototype.hasOwnProperty.call(briefing.refs, task.ref) ? briefing.refs[task.ref] : void 0;
    if (id !== void 0) sent.set(task.ref, { id, title: task.title, picked: task.picked ?? task.parent === null });
  }
  return sent;
}
function oneLine3(text) {
  return text.replace(/\s+/g, " ").trim();
}

// core/application/assistant/actions/rephrase.ts
var rephrase = {
  id: "rephrase",
  places: ["task", "selection"],
  labels: { idle: "Rephrase", running: "Stop" },
  icon: "sparkles",
  title: "Rephrase",
  failureTitle: "Couldn't rephrase",
  scope: { kind: "target" },
  briefing: "tasks",
  defaultPrompt: [
    "You help me word my tasks so that each one is clear to start and clear to finish.",
    "Below are tasks, each with its ref. The ones with «picked»: true are the ones I picked; the others are their subtasks (they name their parent), sent only so you know what a picked task is about: never rewrite a task that isn't picked.",
    "A title is clear when it starts with a concrete verb, a thing I can physically do, and the verb itself says when it is done: «Купить молоко», «Записаться к стоматологу», «Отправить Ане договор», «Продать велосипед». A meeting, call or appointment with a time is clear too. Leave clear tasks out of the answer: when in doubt, leave it out.",
    "A title is unclear when it has no verb («Отпуск», «Налоги»), when its verb is vague and never ends («Разобраться с…», «Подумать про…», «Заняться…», «Изучить…», «Поработать над…»), or when it can go on forever with no visible end.",
    "Rewrite each unclear title as a concrete verb with its object. Only when that action still doesn't show when it ends, add « → » and the result I can see or check once it's done. Examples of the form only, never copy their words: «Спортзал» → «Отменить или продлить абонемент в зал»; «Диплом» → «Написать введение диплома → черновик отправлен научнику».",
    "The result after « → » is a thing that exists or happened: a file, a message sent, a booking, a decision told to someone, a number known. Never a restatement of the action («книга дочитана», «встреча состоялась») and never a vague one («всё готово», «разобрался», «записан в заметки»): then leave the arrow out.",
    "Keep my meaning and my scope: one task stays one task, don't make it bigger or turn it into a plan. Use what the title, its description, projects, labels and subtasks say. Never invent facts that aren't written: names, places, numbers, dates, prices, shops. A description line that starts with «Контекст:» is context I added myself: take it as true.",
    "Keep it short: under 60 characters with the arrow part, fewer is better. Write in the language of the task and in my manner of writing; no full stop at the end, no quotes, no emoji, no tags or labels, no dates or times: they are kept apart from the title.",
    "Answer with only the tasks you rewrote, each with its ref and its new title; an empty list when every picked task is clear already."
  ].join("\n\n"),
  answerSchema: {
    type: "object",
    properties: {
      tasks: {
        type: "array",
        items: {
          type: "object",
          properties: { ref: { type: "string" }, title: { type: "string" } },
          required: ["ref", "title"],
          additionalProperties: false
        }
      }
    },
    required: ["tasks"],
    additionalProperties: false
  },
  emptyWords: "There is no open task to rephrase.",
  noneWords: "These tasks are clear already: nothing to rephrase.",
  read(answer2, briefing) {
    const { tasks } = answer2 ?? {};
    if (!Array.isArray(tasks)) return { kind: "failed", why: "badAnswer" };
    if (tasks.length === 0) return { kind: "failed", why: "none" };
    return rewritesOf(tasks, briefing);
  }
};
function rewritesOf(answered, briefing) {
  const sent = sentTasks(briefing);
  const rewrites = [];
  for (const each of answered) {
    const { ref, title } = each ?? {};
    if (typeof ref !== "string" || typeof title !== "string") continue;
    const task = sent.get(ref);
    const to = oneLine3(title);
    if (!task?.picked || to === "" || to === task.title || rewrites.some((rewrite) => rewrite.taskId === task.id)) continue;
    rewrites.push({ taskId: task.id, from: task.title, to });
  }
  return rewrites.length === 0 ? { kind: "failed", why: "badAnswer" } : { kind: "rewrites", rewrites };
}

// core/application/assistant/actions/split.ts
var MOST_SUBTASKS = 5;
var split2 = {
  id: "split",
  places: ["task", "selection"],
  labels: { idle: "Split into subtasks", running: "Stop" },
  icon: "sparkles",
  title: "Split into subtasks",
  failureTitle: "Couldn't split into subtasks",
  scope: { kind: "target" },
  briefing: "tasks",
  defaultPrompt: [
    "You help me turn vague tasks into concrete steps.",
    "Below are tasks, each with its ref. The ones with «picked»: true are the ones I picked; the others are subtasks they already have (each names its parent). Split only picked tasks.",
    "For each picked task, write the 3 to 5 subtasks that, done in order, get it done. Each subtask is one concrete action I can physically do in one sitting and starts with a verb; never a vague one («Подумать», «Разобраться», «Изучить вопрос»). Examples of the form only, never copy their words: «Сдать машину в сервис» → «Найти телефон сервиса», «Записаться на ближайшую дату», «Отвезти машину».",
    "The subtasks stay inside the task: once they are done, the task is done, and nothing after it is included. «Выбрать подарок» ends with the gift chosen, not bought.",
    "Its subtasks already there count: write only what is missing after them, never repeat or reword one of them. A picked task whose subtasks already cover it, or that is already one small concrete action that splitting would only make longer, is left out of the answer.",
    "Keep my meaning and my scope: use what the title, its description, projects, labels and subtasks say. Never invent facts that aren't written: names, places, numbers, dates, prices, shops. A description line that starts with «Контекст:» is context I added myself: take it as true.",
    "Keep each subtask short, under 60 characters when the meaning allows. Write in the language of the task and in my manner of writing; no full stop at the end, no numbering, no quotes, no emoji, no tags, no dates or times.",
    "Answer with only the tasks you split, each with its ref and its new subtasks in the order to do them; an empty list when none needs splitting."
  ].join("\n\n"),
  answerSchema: {
    type: "object",
    properties: {
      tasks: {
        type: "array",
        items: {
          type: "object",
          properties: { ref: { type: "string" }, subtasks: { type: "array", items: { type: "string" } } },
          required: ["ref", "subtasks"],
          additionalProperties: false
        }
      }
    },
    required: ["tasks"],
    additionalProperties: false
  },
  emptyWords: "There is no open task to split.",
  noneWords: "These tasks are concrete already: nothing to split.",
  read(answer2, briefing) {
    const { tasks } = answer2 ?? {};
    if (!Array.isArray(tasks)) return { kind: "failed", why: "badAnswer" };
    if (tasks.length === 0) return { kind: "failed", why: "none" };
    return splitsOf(tasks, briefing);
  }
};
function splitsOf(answered, briefing) {
  const sent = sentTasks(briefing);
  const { tasks: briefed } = JSON.parse(briefing.input);
  const splits = [];
  for (const each of answered) {
    const { ref, subtasks } = each ?? {};
    if (typeof ref !== "string" || !Array.isArray(subtasks)) continue;
    const task = sent.get(ref);
    if (!task?.picked || splits.some((done) => done.taskId === task.id)) continue;
    const had = new Set(briefed.filter((sub) => sub.parent === ref).map((sub) => sub.title.toLowerCase()));
    const fresh = [...new Set(subtasks.filter((sub) => typeof sub === "string").map(oneLine3))].filter((sub) => sub !== "" && !had.has(sub.toLowerCase()));
    if (fresh.length > 0) splits.push({ taskId: task.id, title: task.title, subtasks: fresh.slice(0, MOST_SUBTASKS) });
  }
  return splits.length === 0 ? { kind: "failed", why: "badAnswer" } : { kind: "splits", splits };
}

// core/application/assistant/actions/index.ts
var ASSISTANT_ACTIONS = [bestTask, findByTopic, aiFirstStep, rephrase, split2];

// core/application/assistant/briefing.ts
var NONE_KEPT = () => false;
var LIST_WORDS = { now: "today", soon: "soon", soonFar: "soon", soonNear: "soon", inbox: "inbox", backlog: "backlog", done: "done" };
function candidatesOf(tasks, kept = NONE_KEPT) {
  const found = [];
  const seen = /* @__PURE__ */ new Set();
  const add = (candidate) => {
    if (seen.has(candidate.item.id)) return;
    seen.add(candidate.item.id);
    found.push(candidate);
  };
  const walk = (item2, top, goals) => {
    if (!item2.open || kept(item2)) return;
    const step = item2.collapsed ? item2.card.step : null;
    if (step) {
      const candidate = stepOf2(item2, step, top, goals);
      if (!kept(step) && !candidate.goals.some(kept)) add(candidate);
    } else if (item2.subtasks.length === 0) add({ item: item2, top, goals, after: [] });
    else for (const sub of item2.subtasks) walk(sub, top, [...goals, item2]);
  };
  for (const item2 of tasks) walk(item2, item2, []);
  return found;
}
function stepOf2(folded2, step, top, goals) {
  const flat = [];
  const flatten2 = (item2, above) => {
    flat.push({ item: item2, above });
    for (const sub of item2.subtasks) flatten2(sub, [...above, item2]);
  };
  for (const sub of folded2.subtasks) flatten2(sub, [folded2]);
  const at = flat.findIndex((entry) => entry.item.id === step.id);
  return { item: step, top, goals: [...goals, ...flat[at].above], after: flat.slice(at + 1).map((entry) => entry.item) };
}
function briefingOf(kind, today, tasks, kept = NONE_KEPT, targetIds = []) {
  if (kind === "step") return stepBriefing(today, tasks, targetIds[0] ?? null);
  return kind === "candidates" ? candidatesBriefing(today, tasks, kept) : tasksBriefing(today, tasks, kept, targetIds.length > 0 ? new Set(targetIds) : null);
}
function stepBriefing(today, tasks, id) {
  const found = id === null ? null : withGoals(tasks, id, []);
  if (!found?.item.open) return { input: JSON.stringify({ today }), refs: {} };
  const { item: item2, goals } = found;
  const subtask = (sub) => ({ title: sub.title, done: !sub.open, subtasks: sub.allSubtasks.map(subtask) });
  const { title, description, ...marks } = briefedGoal(item2, today);
  const top = goals[0] ?? item2;
  const task = { title, description, list: LIST_WORDS[top.list], inProgress: item2.status === "inProgress", ...marks, goals: goals.map((goal) => briefedGoal(goal, today)), subtasks: item2.allSubtasks.map(subtask) };
  return { input: JSON.stringify({ today, task }), refs: { t1: item2.id } };
}
function withGoals(items, id, goals) {
  for (const item2 of items) {
    if (item2.id === id) return { item: item2, goals };
    const found = withGoals(item2.subtasks, id, [...goals, item2]);
    if (found) return found;
  }
  return null;
}
function tasksBriefing(today, tasks, kept, picked2) {
  const briefed = [];
  const refs = {};
  const seen = /* @__PURE__ */ new Set();
  const add = (item2, top, parent) => {
    if (!item2.open || kept(item2) || seen.has(item2.id)) return;
    seen.add(item2.id);
    const ref = `t${briefed.length + 1}`;
    refs[ref] = item2.id;
    const { title, description, ...marks } = briefedGoal(item2, today);
    briefed.push({ ref, title, list: LIST_WORDS[top.list], inProgress: item2.status === "inProgress", ...marks, description, parent, ...picked2 ? { picked: picked2.has(item2.id) } : {} });
    for (const sub of item2.subtasks) add(sub, top, ref);
  };
  for (const item2 of tasks) add(item2, item2, null);
  return { input: JSON.stringify({ today, tasks: briefed }), refs };
}
function candidatesBriefing(today, tasks, kept) {
  const refs = {};
  const candidates = candidatesOf(tasks, kept).map((candidate, index) => {
    const ref = `t${index + 1}`;
    refs[ref] = candidate.item.id;
    const { title, description, ...marks } = briefedGoal(candidate.item, today);
    return {
      ref,
      title,
      list: LIST_WORDS[candidate.top.list],
      inProgress: candidate.item.status === "inProgress",
      ...marks,
      description,
      goals: candidate.goals.map((goal) => briefedGoal(goal, today)),
      after: candidate.after.map((item2) => ({ title: item2.title, description: item2.description }))
    };
  });
  return { input: JSON.stringify({ today, candidates }), refs };
}
function isEmptyBriefing(briefing) {
  return Object.keys(briefing.refs).length === 0;
}
function briefedGoal(item2, today) {
  return {
    title: item2.title,
    description: item2.description,
    due: item2.dueDate,
    time: item2.slot ? `${item2.slot.date === today ? "" : `${item2.slot.date}T`}${minutesToHHMM(item2.slot.start)}` : null,
    projects: item2.projects.map((project) => project.path.join(" → ")),
    labels: item2.labels.map((label) => labelTitle(label.name))
  };
}

// core/application/assistant/ModelChoice.ts
var ModelChoice = class {
  constructor(profiles, host, settings) {
    this.profiles = profiles;
    this.host = host;
    this.settings = settings;
  }
  /** The profiles whose model this host serves, in the profiles' order. */
  available() {
    return this.profiles.filter((profile) => this.host.ids.includes(profile.id));
  }
  /** The profile the settings name; null for an id no profile has. */
  named() {
    return this.profileOf(this.settings().model);
  }
  /** The profile the settings name, if this host serves it; else null. */
  chosen() {
    const named = this.named();
    return named && this.host.ids.includes(named.id) ? named : null;
  }
  profileOf(id) {
    return this.profiles.find((profile) => profile.id === id) ?? null;
  }
  /** How this host asks the model; undefined where the host asks it itself, or doesn't serve it. */
  loader(id) {
    return this.host.ids.includes(id) ? this.host.transport?.(id) : void 0;
  }
  /** A model's settings: each field's value saved, a blank one or none its default; keys no field has kept as saved. */
  settingsOf(profile) {
    const saved = this.settings().models[profile.id] ?? {};
    return { ...saved, ...Object.fromEntries(profile.fields.map((field) => [field.key, valueOf(field, saved)])) };
  }
};
function valueOf(field, saved) {
  const value = saved[field.key];
  return value !== void 0 && value.trim() !== "" ? value : field.default;
}

// core/application/assistant/model.ts
var NO_MODELS = { ids: [] };
var StopSwitch = class {
  constructor() {
    this.reason = null;
    this.listeners = /* @__PURE__ */ new Set();
  }
  get stopped() {
    return this.reason;
  }
  onStop(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  /** The first stop counts; a later one changes nothing. */
  stop(reason) {
    if (this.reason !== null) return;
    this.reason = reason;
    for (const fn of [...this.listeners]) fn(reason);
  }
};

// core/application/assistant/models/claude.ts
var claudeProfile = {
  id: "claude",
  name: "Claude",
  fields: [
    { key: "model", label: "Model", kind: "choice", choices: ["sonnet", "opus", "haiku"], default: "sonnet" },
    { key: "path", label: "Path to claude", kind: "text", default: "", note: "Empty: found by itself" }
  ],
  words: {
    notInstalled: "Claude Code isn't installed. Install it, or set the path to `claude` in Settings → Assistant.",
    signedOut: "Claude Code isn't signed in. Run `claude` in Terminal and log in.",
    noAccess: "Claude refused: your subscription or account has no access now. Check it at claude.ai.",
    limit: "Claude's usage limit is reached. Try again when it resets.",
    busy: "Claude is overloaded. Try again in a minute.",
    offline: "Can't reach Claude. Check the network or the VPN.",
    badModel: "Claude doesn't know the model set in Settings → Assistant.",
    timeout: "Claude didn't answer in {timeout}.",
    badAnswer: "Claude's answer didn't name one of the tasks. Try again.",
    unknown: "Claude failed. The details are in the console."
  },
  unavailable: "Claude works in Obsidian on the Mac."
};

// core/application/assistant/models/index.ts
var MODEL_PROFILES = [claudeProfile];

// core/application/assistant/options/option.ts
function optionValue(option, saved, settings) {
  if (saved === void 0) return null;
  return option.choices(settings).some((choice) => choice.value === saved) ? saved : null;
}

// core/application/typedText.ts
var bare = (text) => text.replace(/️/gu, "");
var STATUS_RE = /^\s*\[.\]\s/u;
var CHECKBOX_RE = /^\s*(?:[-*+]\s+)?\[.\](?:\s|$)/u;
function typedStructure(text, settings, as) {
  if (as === "description") return text.split(/\r\n|[\r\n\p{Zl}\p{Zp}]/u).some((line) => CHECKBOX_RE.test(line)) ? "checkbox" : null;
  if (STATUS_RE.test(text)) return "status";
  const words = bare(text);
  const has2 = (marker) => marker.trim() !== "" && words.includes(bare(marker.trim()));
  if (has2(PROJECT_MARKER)) return "project";
  if (settings.labelTag.trim() !== "" && words.toLowerCase().includes(`#${settings.labelTag.trim().toLowerCase()}/`)) return "label";
  if (has2(settings.dueDateMarker)) return "date";
  if ([settings.slotMarker, settings.alarmSlotMarker, settings.liveSlotMarker, settings.silentSlotMarker].some(has2)) return "time";
  if (has2(settings.repeatMarker)) return "repeat";
  if (has2(settings.collapsedMarker)) return "fold";
  if (has2(settings.decideLaterMarker)) return "decideLater";
  return null;
}
function withoutStructure(text, settings) {
  if (typedStructure(text, settings, "title") === null) return text;
  const markers = [PROJECT_MARKER, settings.dueDateMarker, settings.slotMarker, settings.alarmSlotMarker, settings.liveSlotMarker, settings.silentSlotMarker, settings.repeatMarker, settings.collapsedMarker, settings.decideLaterMarker];
  const marks = markers.map((marker) => bare(marker.trim())).filter((marker) => marker !== "");
  const tag = settings.labelTag.trim();
  const labels = tag === "" ? [] : [`#${escaped(tag)}/\\S*`];
  const words = bare(text).replace(new RegExp([...marks.map(escaped), ...labels].join("|"), "giu"), " ");
  const plain2 = words.replace(/\s+/gu, " ").replace(/^(?:\s*\[.\]\s)+/u, "").trim();
  return plain2 === text ? plain2 : withoutStructure(plain2, settings);
}
var escaped = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

// core/application/assistant/answerWrites.ts
var KEPT_WORDS = {
  removed: "The task was deleted meanwhile.",
  closed: "The task was closed meanwhile.",
  edited: "You renamed it meanwhile: your title stays.",
  links: "Its title has a link, which a new title would lose: rename it by hand.",
  failed: "Couldn't rename it."
};
var RENAMED = "Renamed. Undo takes it back.";
var NOT_RENAMED = "Not renamed:";
async function rewritten(action, rewrites, tasks) {
  const done = [];
  const kept = [];
  const errors = [];
  for (const rewrite of rewrites) {
    const why = await renamed(rewrite, tasks).catch((error) => {
      errors.push(`${rewrite.from}: ${String(error)}`);
      return "failed";
    });
    if (why === null) done.push(rewrite);
    else kept.push({ rewrite, why });
  }
  const lines = [];
  if (done.length > 0) lines.push(RENAMED, "", ...done.map((rewrite) => item(rewrite)));
  if (kept.length > 0) lines.push(...lines.length > 0 ? [""] : [], NOT_RENAMED, "", ...kept.map(({ rewrite, why }) => item(rewrite, KEPT_WORDS[why])));
  return { kind: "note", title: action.title, note: lines.join("\n"), detail: errors.length > 0 ? errors.join("\n") : null };
}
async function renamed(rewrite, tasks) {
  const task = new TaskLookup(await tasks.listed()).find(rewrite.taskId);
  if (task === null) return "removed";
  if (!task.open) return "closed";
  if (task.title !== rewrite.from) return "edited";
  if (task.text !== task.title) return "links";
  return await tasks.rename(task.key, rewrite.to) === null ? "failed" : null;
}
var ADDED = "Subtasks added. Undo takes them back.";
var NOT_ADDED = "Not split:";
var SPLIT_KEPT = { removed: KEPT_WORDS.removed, closed: KEPT_WORDS.closed, failed: "Couldn't add its subtasks." };
var PART_ADDED = "Only {added} of {all} were added: {why}";
async function splitDone(action, splits, tasks) {
  const lines = [];
  const kept = [];
  const errors = [];
  for (const split3 of splits) {
    const { added, why, error } = await subtasksAdded(split3, tasks);
    if (error !== null) errors.push(`${split3.title}: ${error}`);
    const head = `- **${escaped2(split3.title)}**`;
    if (added === 0) {
      kept.push(`${head} ${SPLIT_KEPT[why ?? "failed"]}`);
      continue;
    }
    const part2 = why === null ? "" : ` ${PART_ADDED.replace("{added}", String(added)).replace("{all}", String(split3.subtasks.length)).replace("{why}", SPLIT_KEPT[why])}`;
    lines.push(`${head}${part2}`, ...split3.subtasks.slice(0, added).map((sub) => `  - ${escaped2(sub)}`));
  }
  const note = [...lines.length > 0 ? [ADDED, "", ...lines] : [], ...kept.length > 0 ? [...lines.length > 0 ? [""] : [], NOT_ADDED, "", ...kept] : []];
  return { kind: "note", title: action.title, note: note.join("\n"), detail: errors.length > 0 ? errors.join("\n") : null };
}
async function subtasksAdded(split3, tasks) {
  let added = 0;
  const end = (why, error = null) => ({ added, why, error });
  try {
    for (const text of split3.subtasks) {
      const task = new TaskLookup(await tasks.listed()).find(split3.taskId);
      if (task === null) return end("removed");
      if (!task.open) return end("closed");
      await tasks.addSubtasks(task.key, [text]);
      added++;
    }
    return end(null);
  } catch (error) {
    return end("failed", String(error));
  }
}
function item(rewrite, why) {
  const under = `~~${escaped2(rewrite.from)}~~${why ? ` ${why}` : ""}`;
  return `- **${escaped2(rewrite.to)}**  
  ${under}`;
}
function escaped2(text) {
  return text.replace(/[\\`*_~[\]()<>#|!]/g, (mark) => `\\${mark}`);
}

// core/application/assistant/scope.ts
var OPEN_LISTS = ["now", "soon", "soonNear", "soonFar", "inbox", "backlog"];
function tasksIn(scope, target, listed2) {
  const open = (lists) => lists.flatMap((list) => (listed2.lists[list] ?? []).filter((item2) => item2.open));
  switch (scope.kind) {
    case "columns":
      return scope.columns.flatMap((column) => listed2.columns[column].filter((item2) => item2.open));
    case "all":
      return open(OPEN_LISTS);
    case "project":
      return open(OPEN_LISTS).filter((item2) => item2.projects.some((project) => project.path.includes(target.projectId ?? "")));
    case "target":
      return targeted(open(OPEN_LISTS), target.taskIds ?? []);
  }
}
function targeted(items, ids) {
  const wanted = new Set(ids);
  const found = [];
  const walk = (item2) => {
    if (wanted.has(item2.id)) found.push(item2);
    else item2.subtasks.forEach(walk);
  };
  items.forEach(walk);
  return found;
}

// core/application/assistant/AssistantServiceImpl.ts
var TIMEOUT_GRACE_MS = 5e3;
var MORE = { place: "more" };
var AssistantServiceImpl = class {
  constructor(deps) {
    this.runs = /* @__PURE__ */ new Map();
    this.listeners = /* @__PURE__ */ new Set();
    this.unsubscribeSettings = null;
    this.tasks = deps.tasks;
    this.steps = deps.steps ?? { together: (work) => work() };
    this.settings = deps.settings;
    this.timers = deps.timers;
    this.actions = deps.actions ?? ASSISTANT_ACTIONS;
    this.choice = new ModelChoice(deps.profiles ?? MODEL_PROFILES, deps.models ?? NO_MODELS, () => this.assistant());
  }
  get busy() {
    return this.runs.size > 0;
  }
  menuRows(place, target, tasks) {
    if (!tasks.some((task) => task.open)) return [];
    return this.offers(place, target).filter((offer) => !TASK_ACTION_IDS.includes(offer.actionId));
  }
  offers(place, target = { place }) {
    if (this.choice.chosen() === null) return [];
    return this.actions.filter((action) => action.places.includes(place)).map((action) => {
      const running = this.runs.has(runKey(action.id, target));
      return { actionId: action.id, label: running ? action.labels.running : action.labels.idle, icon: action.icon, running, input: action.input ? { placeholder: action.input.placeholder } : null };
    });
  }
  press(actionId, target = MORE, input) {
    const action = this.actions.find((each) => each.id === actionId);
    if (!action) return Promise.reject(new Error(`No assistant action "${actionId}".`));
    const key = runKey(action.id, target);
    const running = this.runs.get(key)?.outcome;
    if (running) return running;
    if (!this.acceptsInput(action.id, input ?? "")) return Promise.resolve(STOPPED);
    return this.start(action, target, key, inputOf(action, input));
  }
  acceptsInput(actionId, text) {
    return this.actionOf(actionId).input === void 0 || text.trim() !== "";
  }
  tap(actionId, target = MORE, input) {
    const action = this.actions.find((each) => each.id === actionId);
    if (!action || !this.runs.has(runKey(action.id, target))) return this.press(actionId, target, input);
    this.stop(actionId, target);
    return null;
  }
  stop(actionId, target = MORE) {
    this.runs.get(runKey(this.actionOf(actionId).id, target))?.stop.stop("user");
  }
  stopAll() {
    for (const run2 of [...this.runs.values()]) run2.stop.stop("user");
  }
  onChange(listener) {
    this.listeners.add(listener);
    this.unsubscribeSettings ??= this.settings.onChange(() => this.emit());
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      this.unsubscribeSettings?.();
      this.unsubscribeSettings = null;
    };
  }
  async page() {
    const settings = this.assistant();
    const named = this.choice.named();
    const chosen = this.choice.chosen();
    const available = this.choice.available().map((profile) => ({ id: profile.id, name: profile.name, available: true }));
    const unserved = chosen ? [] : [{ id: settings.model, name: named?.name ?? settings.model, available: false }];
    return {
      models: [...available, ...unserved],
      chosen: settings.model,
      unavailable: chosen ? null : named?.unavailable ?? NO_MODEL_WORDS,
      fields: chosen ? await this.fieldsOf(chosen) : [],
      timeoutSeconds: settings.timeoutSeconds,
      words: PAGE_WORDS,
      prompts: this.actions.map((action) => {
        const saved = settings.prompts[action.id];
        const isDefault = saved === void 0 || saved.trim() === "";
        return { actionId: action.id, title: action.title, prompt: isDefault ? action.defaultPrompt : saved, isDefault, options: this.optionRows(action) };
      })
    };
  }
  async set(change2) {
    const settings = this.assistant();
    await this.settings.update({ assistant: changed3(settings, change2) });
  }
  async prepare(actionId, target = MORE, input) {
    const action = this.actionOf(actionId);
    if (!this.acceptsInput(action.id, input ?? "")) return STOPPED;
    const text = inputOf(action, input);
    const profile = this.choice.chosen();
    if (profile === null) return failed(action, this.choice.named()?.unavailable ?? NO_MODEL_WORDS, `model "${this.assistant().model}" is not served here`);
    const listed2 = await this.tasks.listed();
    const tasks = tasksIn(action.scope, target, listed2);
    const keepers = this.keepers(action);
    const briefing = briefingOf(action.briefing, listed2.today, tasks, (task) => keepers.some((keeper) => keeper.keeps(task)), target.taskIds);
    if (isEmptyBriefing(briefing)) {
      const keptAll = keepers.length > 0 && !isEmptyBriefing(briefingOf(action.briefing, listed2.today, tasks));
      return keptAll ? failed(action, keepers[0].allKeptWords, "every open task is kept back") : failed(action, action.emptyWords, "no open tasks to send");
    }
    return {
      kind: "question",
      actionId: action.id,
      modelId: profile.id,
      target,
      question: { instructions: withInput(action, this.promptOf(action), text), input: briefing.input, answerSchema: action.answerSchema },
      refs: briefing.refs,
      input: text
    };
  }
  finish(prepared, reply) {
    return this.finished(prepared, reply, null);
  }
  /**
   * The reply read; `run`, a run's: stopped before the options' part, the run ends as stopped or timed out, nothing marked.
   * Once that part has begun (`run.marking()`), a Stop or the timeout is too late: it runs to the end, the run ends with the answer.
   */
  async finished(prepared, reply, run2) {
    const action = this.actionOf(prepared.actionId);
    const profile = this.choice.profileOf(prepared.modelId);
    if (profile === null) return failed(action, NO_MODEL_WORDS, `model "${prepared.modelId}" has no profile`);
    if (!reply.ok) {
      const { kind, detail } = reply.failure;
      return kind === "stopped" ? STOPPED : failed(action, failureWords(profile, kind, this.assistant().timeoutSeconds), detail);
    }
    const listed2 = await this.tasks.listed();
    const tasks = new TaskLookup(listed2);
    const result = this.plain(action.read(reply.answer, { input: prepared.question.input, refs: prepared.refs }, tasks));
    if (result.kind !== "failed" && run2?.stop.stopped) return this.finished(prepared, stoppedReply(run2.stop.stopped), null);
    if (result.kind === "task") {
      run2?.marking();
      return this.answered(action, result.taskId, result.note, listed2);
    }
    if (result.kind === "step") {
      const task = tasks.find(prepared.target?.taskIds?.[0] ?? "");
      if (!task?.open) return failed(action, goneWords(profile), `the task is closed or gone; answer: ${JSON.stringify(reply.answer)}`);
      run2?.marking();
      await this.tasks.firstStep(task.key, result.text);
      return { kind: "stopped" };
    }
    if (result.kind === "tasks") {
      run2?.marking();
      const topic = prepared.input ?? "";
      await this.tasks.setTopicFilter(topic, result.taskIds);
      return { kind: "stopped", filtered: { title: action.title, topic, count: result.taskIds.length } };
    }
    if (result.kind === "rewrites") {
      run2?.marking();
      return this.steps.together(() => rewritten(action, result.rewrites, this.tasks));
    }
    if (result.kind === "splits") {
      run2?.marking();
      return this.steps.together(() => splitDone(action, result.splits, this.tasks));
    }
    const answer2 = `answer: ${JSON.stringify(reply.answer)}`;
    if (result.why === "none") return { kind: "failed", title: action.title, words: action.noneWords ?? failureWords(profile, "badAnswer", this.assistant().timeoutSeconds), detail: `the answer names no task; ${answer2}` };
    if (result.why === "gone") return failed(action, goneWords(profile), `the task named is closed or gone; ${answer2}`);
    return failed(action, failureWords(profile, "badAnswer", this.assistant().timeoutSeconds), `the answer names no task sent; ${answer2}`);
  }
  /** The titles an answer writes, their words alone (`withoutStructure`): one that says nothing more, or nothing new, is left out, and none left is a bad answer. */
  plain(result) {
    const words = (text) => withoutStructure(text, this.settings.get());
    const bad = { kind: "failed", why: "badAnswer" };
    if (result.kind === "step") {
      const text = words(result.text);
      return text === "" ? bad : { ...result, text };
    }
    if (result.kind === "rewrites") {
      const rewrites = result.rewrites.map((rewrite) => ({ ...rewrite, to: words(rewrite.to) })).filter(({ from, to }) => to !== "" && to !== from);
      return rewrites.length === 0 ? bad : { ...result, rewrites };
    }
    if (result.kind === "splits") {
      const splits = result.splits.map((split3) => ({ ...split3, subtasks: split3.subtasks.map(words).filter((text) => text !== "") })).filter(({ subtasks }) => subtasks.length > 0);
      return splits.length === 0 ? bad : { ...result, splits };
    }
    return result;
  }
  /**
   * A `task` answer: the action's options do their part on the card it is drawn on, all their writes one step to take back,
   * then it is drawn as the tasks then stand (as it stood, if it is gone by then). An option whose write failed leaves its
   * words under the card and its error in `detail`; the answer stays.
   */
  async answered(action, taskId, note, listed2) {
    const before = new TaskLookup(listed2);
    const drawn = drawnAnswer(before.find(taskId), before);
    const notices = [];
    const errors = [];
    const marked = await this.steps.together(async () => {
      let wrote = false;
      for (const option of action.options ?? []) {
        const value = this.valueOf(action, option);
        if (value === null || !option.afterAnswer) continue;
        wrote = true;
        try {
          const notice = await option.afterAnswer.run(value, { task: drawn.task, listed: listed2 }, this.tasks);
          if (notice !== null) notices.push(notice);
        } catch (error) {
          notices.push(option.afterAnswer.failedWords(value));
          errors.push(`${option.key}: ${String(error)}`);
        }
      }
      return wrote;
    });
    const now = marked ? new TaskLookup(await this.tasks.listed()) : before;
    const chosen = now.find(taskId);
    return {
      kind: "task",
      title: action.title,
      ...chosen ? drawnAnswer(chosen, now) : drawn,
      note,
      notice: notices.length > 0 ? notices.join("\n") : null,
      detail: errors.length > 0 ? errors.join("\n") : null,
      context: action.context ? { taskId, words: action.context } : null
    };
  }
  async addContext(taskId, text) {
    if (contextLine(text) === null) return { ok: true };
    const fail = (detail) => ({ ok: false, words: CONTEXT_WORDS.failed, detail });
    try {
      const task = new TaskLookup(await this.tasks.listed()).find(taskId);
      if (task === null) return fail(`no task "${taskId}": it was removed`);
      if (!task.open) return fail(`the task "${task.title}" is closed`);
      await this.tasks.addContext(task.key, text);
      return { ok: true };
    } catch (error) {
      return fail(String(error));
    }
  }
  /** The action's options that keep tasks from the model now, each with its value set. */
  keepers(action) {
    return (action.options ?? []).flatMap((option) => {
      const value = this.valueOf(action, option);
      if (value === null || !option.keepsBack) return [];
      const { keepsBack } = option;
      return [{ keeps: (task) => keepsBack.keeps(value, task), allKeptWords: keepsBack.allKeptWords(value) }];
    });
  }
  valueOf(action, option) {
    return optionValue(option, this.assistant().options[action.id]?.[option.key], this.settings.get());
  }
  optionRows(action) {
    const settings = this.settings.get();
    return (action.options ?? []).map((option) => ({
      key: option.key,
      label: option.label,
      choices: option.choices(settings),
      value: optionValue(option, settings.assistant.options[action.id]?.[option.key], settings)
    }));
  }
  /** A run: under way from now (the spinner), stopped by the timeout or by Max, ended once, whichever comes first. */
  start(action, target, key, input) {
    const stop2 = new StopSwitch();
    const timeoutMs = this.assistant().timeoutSeconds * 1e3;
    let grace = null;
    let settle;
    const outcome = new Promise((resolve2) => settle = resolve2);
    let ended = false;
    let marking = false;
    const end = (result) => {
      if (ended) return;
      ended = true;
      this.timers.clear(timer);
      if (grace !== null) this.timers.clear(grace);
      this.runs.delete(key);
      this.emit();
      settle(result);
    };
    const timer = this.timers.set(() => {
      stop2.stop("timeout");
      grace = this.timers.set(() => {
        if (!marking) end(this.timedOut(action));
      }, TIMEOUT_GRACE_MS);
    }, timeoutMs);
    stop2.onStop((reason) => {
      if (reason === "user" && !marking) end(STOPPED);
    });
    this.runs.set(key, { stop: stop2, outcome });
    this.emit();
    const gate = { stop: stop2, marking: () => marking = true };
    this.work(action, target, input, gate).then(end, (error) => end(failed(action, this.unknownWords(), `the run failed: ${String(error)}`)));
    return outcome;
  }
  async work(action, target, input, gate) {
    const { stop: stop2 } = gate;
    const prepared = await this.prepare(action.id, target, input ?? void 0);
    if (prepared.kind !== "question") return prepared;
    if (stop2.stopped !== null) return this.finish(prepared, stoppedReply(stop2.stopped));
    const profile = this.choice.profileOf(prepared.modelId);
    const loader = this.choice.loader(profile.id);
    if (!loader) return failed(action, profile.unavailable, `no transport for model "${profile.id}" on this host`);
    const transport = await loader();
    if (stop2.stopped !== null) return this.finish(prepared, stoppedReply(stop2.stopped));
    const reply = await transport.ask(prepared.question, this.choice.settingsOf(profile), stop2);
    return this.finished(prepared, stop2.stopped === "timeout" && !reply.ok && reply.failure.kind === "stopped" ? stoppedReply("timeout") : reply, gate);
  }
  timedOut(action) {
    const profile = this.choice.chosen() ?? this.choice.named();
    const words = profile ? failureWords(profile, "timeout", this.assistant().timeoutSeconds) : NO_MODEL_WORDS;
    return failed(action, words, "no reply after the timeout stopped the run");
  }
  unknownWords() {
    const profile = this.choice.chosen() ?? this.choice.named();
    return profile ? failureWords(profile, "unknown", this.assistant().timeoutSeconds) : NO_MODEL_WORDS;
  }
  async fieldsOf(profile) {
    const settings = this.choice.settingsOf(profile);
    const loader = this.choice.loader(profile.id);
    const transport = loader ? await loader().catch(() => null) : null;
    const hintOf = async (field) => transport?.hint ? transport.hint(field.key, settings).catch(() => null) : null;
    return Promise.all(
      profile.fields.map(async (field) => ({
        key: field.key,
        label: field.label,
        kind: field.kind,
        choices: field.choices ?? [],
        value: settings[field.key],
        note: field.note ?? null,
        hint: await hintOf(field)
      }))
    );
  }
  promptOf(action) {
    const saved = this.assistant().prompts[action.id];
    return saved !== void 0 && saved.trim() !== "" ? saved : action.defaultPrompt;
  }
  actionOf(id) {
    const action = this.actions.find((a) => a.id === id);
    if (!action) throw new Error(`no assistant action "${id}"`);
    return action;
  }
  assistant() {
    return this.settings.get().assistant;
  }
  emit() {
    for (const listener of [...this.listeners]) listener();
  }
};
function inputOf(action, text) {
  return action.input ? (text ?? "").trim() : null;
}
function withInput(action, prompt, text) {
  if (!action.input || text === null) return prompt;
  const { slot, label } = action.input;
  return prompt.includes(slot) ? prompt.split(slot).join(text) : `${prompt}

${label}: ${text}`;
}
function runKey(actionId, target) {
  return JSON.stringify([actionId, target.place, [...target.taskIds ?? []].sort(), target.projectId ?? null]);
}
function stoppedReply(reason) {
  return reason === "user" ? { ok: false, failure: { kind: "stopped", detail: "stopped by the user" } } : { ok: false, failure: { kind: "timeout", detail: "stopped by the timeout" } };
}
function changed3(settings, change2) {
  switch (change2.kind) {
    case "model":
      return { ...settings, model: change2.id };
    case "timeout":
      return { ...settings, timeoutSeconds: sizeOf(change2.seconds, ASSISTANT_TIMEOUTS, settings.timeoutSeconds) };
    case "prompt":
      return { ...settings, prompts: withKey(settings.prompts, change2.actionId, change2.value) };
    case "field":
      return { ...settings, models: { ...settings.models, [change2.modelId]: withKey(settings.models[change2.modelId] ?? {}, change2.key, change2.value) } };
    case "option":
      return { ...settings, options: withMap(settings.options, change2.actionId, withKey(settings.options[change2.actionId] ?? {}, change2.key, change2.value)) };
  }
}
function withMap(maps, key, map) {
  const { [key]: _old, ...rest } = maps;
  return Object.keys(map).length === 0 ? rest : { ...rest, [key]: map };
}
function withKey(map, key, value) {
  const { [key]: _old, ...rest } = map;
  return value === null || value.trim() === "" ? rest : { ...rest, [key]: value };
}

// core/application/discussInClaude.ts
var CLAUDE_HANDOFFS = [
  { id: "unstick", label: "Improve tasks with Claude", icon: "sparkles", command: "/unstick-tasks" },
  { id: "do", label: "Do it in Claude", icon: "sparkles", command: "/do-tasks" }
];
var DISCUSS_COMMAND = CLAUDE_HANDOFFS[0].command;
var PROMPT_LIMIT = 14e3;
var WORDS2 = {
  open: { id: "open", label: "Open in Claude", icon: "openFile" },
  copy: { id: "copy", label: "Copy prompt", icon: "description" },
  copied: "Prompt copied",
  today: "Today"
};
var INDENT = "   ";
var STEP_INDENT = "      ";
var CUT = "…";
var PLACE_ORDER = { inbox: 0, backlog: 1, soonFar: 2, soon: 3, soonNear: 4, now: 5, date: 6 };
var SECTION_ORDER = ["inbox", "backlog", "soonFar", "soon", "soonNear", "now", "done"];
function claudeLink(folder, prompt) {
  return `claude://code/new?folder=${encodeURIComponent(folder)}&q=${encodeURIComponent(prompt)}`;
}
function promptLink(folder, prompt) {
  const cut = prompt.length > PROMPT_LIMIT;
  const kept = cut ? `${prompt.slice(0, PROMPT_LIMIT - CUT.length)}${CUT}` : prompt;
  return { link: claudeLink(folder, kept), cut };
}
function whereOf(placement, places) {
  if (placement.kind === "now") return WORDS2.today;
  if (placement.kind === "date") return dayTitle(placement.date, "other", places.today);
  return places.listName(placement.kind);
}
function byFile(a, b) {
  const section = SECTION_ORDER.indexOf(a.key.section) - SECTION_ORDER.indexOf(b.key.section);
  if (section !== 0) return section;
  if (a.key.index !== b.key.index) return a.key.index - b.key.index;
  const depth = Math.min(a.key.path.length, b.key.path.length);
  for (let i = 0; i < depth; i++) if (a.key.path[i] !== b.key.path[i]) return a.key.path[i] - b.key.path[i];
  return a.key.path.length - b.key.path.length;
}
function discussTasks(items, places) {
  const open = items.filter((item2, i) => item2.open && items.findIndex((other) => other.id === item2.id) === i);
  const kept = open.filter((item2) => !open.some((other) => other !== item2 && isUnder(item2.key, other.key)));
  const placed2 = kept.map((item2) => ({ item: item2, placement: places.placement(item2) }));
  placed2.sort((a, b) => {
    const kind = PLACE_ORDER[a.placement.kind] - PLACE_ORDER[b.placement.kind];
    if (kind !== 0) return kind;
    const day = a.placement.kind === "date" && b.placement.kind === "date" ? a.placement.date < b.placement.date ? -1 : a.placement.date > b.placement.date ? 1 : 0 : 0;
    return day !== 0 ? day : byFile(a.item, b.item);
  });
  return placed2.map(({ item: item2, placement }) => ({ item: item2, where: whereOf(placement, places) }));
}
function descriptionLines2(item2) {
  return (item2.description ?? "").split("\n").filter((line) => line.trim() !== "");
}
function stepLines(item2, next, depth = 0) {
  return item2.subtasks.flatMap((sub) => [`${STEP_INDENT}${"   ".repeat(depth)}- ${sub.title}${sub.id === next?.id ? " (next)" : ""}`, ...stepLines(sub, next, depth + 1)]);
}
function taskBlock(task, n, cut) {
  const { item: item2 } = task;
  const where = [task.where, ...item2.projects.map((p) => `project ${p.name}`)];
  if (item2.labels.length > 0) where.push(`${item2.labels.length === 1 ? "label" : "labels"} ${item2.labels.map((l) => l.name).join(", ")}`);
  const lines = [`${n}. ${item2.title}`, `${INDENT}Where: ${where.join(", ")}`];
  if (item2.isSubtask && item2.parentText !== null) lines.push(`${INDENT}Part of: ${plainText(item2.parentText)}`);
  const description = descriptionLines2(item2);
  if (description.length > 0) {
    const shown3 = cut && description.length > 1 ? [`${description[0]}${CUT}`] : description;
    lines.push(`${INDENT}Description:`, ...shown3.map((line) => `${STEP_INDENT}${line}`));
  }
  const steps = stepLines(item2, item2.collapsed ? item2.card.step : null);
  if (steps.length > 0) lines.push(`${INDENT}Subtasks:`, ...steps);
  return lines.join("\n");
}
function moreLine(left) {
  return `${CUT}and ${left} more ${left === 1 ? "task" : "tasks"}`;
}
function discussPrompt(tasks, limit = PROMPT_LIMIT, command = DISCUSS_COMMAND) {
  const cut = tasks.map(() => false);
  const text = (count) => {
    const blocks = tasks.slice(0, count).map((task, i) => taskBlock(task, i + 1, cut[i]));
    const more = count < tasks.length ? [moreLine(tasks.length - count)] : [];
    return [`${command}
`, ...blocks, ...more].join("\n");
  };
  let whole2 = text(tasks.length);
  for (let i = tasks.length - 1; i >= 0 && whole2.length > limit; i--) {
    cut[i] = true;
    whole2 = text(tasks.length);
  }
  for (let count = tasks.length - 1; count >= 1 && whole2.length > limit; count--) whole2 = text(count);
  return whole2.length > limit ? `${whole2.slice(0, limit - CUT.length)}${CUT}` : whole2;
}
function menuHandoffs(items, places, host, handoffs = CLAUDE_HANDOFFS) {
  if (host === null) return [];
  const tasks = discussTasks(items, places);
  if (tasks.length === 0) return [];
  return handoffs.map(({ id, label, icon, command }) => {
    const prompt = discussPrompt(tasks, PROMPT_LIMIT, command);
    const link2 = host.folder === null ? null : claudeLink(host.folder, prompt);
    const rows = link2 === null ? [WORDS2.copy] : [WORDS2.open, WORDS2.copy];
    return { id, label, icon, prompt, link: link2, rows, copied: WORDS2.copied };
  });
}

// core/application/SettingsServiceImpl.ts
function countOf(text) {
  const n = Number(text);
  return text.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null;
}
var SECTION_ORDER2 = ["inbox", "now", "soon", "backlog", "done"];
var SOON_PART_ORDER = ["soonFar", "soonNear"];
function sameName(name) {
  return name.trim().toLowerCase();
}
function isPart(key) {
  return key === "soonFar" || key === "soonNear";
}
var NAME_WORDS = {
  blank: "A list needs a name",
  projects: "Projects already names the list of projects",
  taken: (name) => `${name.trim()} already names a list`
};
var MARKER_ORDER = ["dueDateMarker", "slotMarker", "alarmSlotMarker", "liveSlotMarker", "silentSlotMarker", "repeatMarker", "collapsedMarker", "decideLaterMarker"];
var DAY_START_HOURS = Array.from({ length: 24 }, (_, hour) => hour);
var DAY_START_CHOICES = DAY_START_HOURS.map((hour) => ({ hour, label: minutesToHHMM(hour * 60) }));
var SettingsServiceImpl = class {
  /** `file`: the tasks file, so a list, a part or a label renamed keeps its tasks; none, the setting alone (a host that renames them itself). */
  constructor(store, file = null) {
    this.store = store;
    this.file = file;
  }
  form() {
    const s = this.settings;
    return {
      tasksFile: s.tasksFile,
      sections: s.sections,
      sectionOrder: SECTION_ORDER2,
      soonSplit: s.soonSplit,
      soonPartOrder: SOON_PART_ORDER,
      markerOrder: MARKER_ORDER,
      markers: {
        dueDateMarker: s.dueDateMarker,
        slotMarker: s.slotMarker,
        alarmSlotMarker: s.alarmSlotMarker,
        liveSlotMarker: s.liveSlotMarker,
        silentSlotMarker: s.silentSlotMarker,
        repeatMarker: s.repeatMarker,
        collapsedMarker: s.collapsedMarker,
        decideLaterMarker: s.decideLaterMarker
      },
      labelTag: s.labelTag,
      labels: s.labels,
      labelSwatches: LABEL_SWATCHES,
      labelPaint: s.labelPaint,
      labelPaints: LABEL_PAINTS,
      cardHeight: s.cardHeight,
      cardGap: s.cardGap,
      cardHeights: CARD_HEIGHTS,
      cardGaps: CARD_GAPS,
      zoomLevels: formatZoomLevels(s.zoomLevels),
      presets: s.groups.presets,
      ungrouped: s.groups.ungrouped,
      longPressMs: s.longPressMs,
      dayStartHour: s.dayStartHour,
      scrollToHour: s.scrollToHour,
      staleAfterMinutes: s.staleAfterMinutes,
      googleClientId: s.google.clientId,
      refreshSeconds: s.google.refreshSeconds,
      workCalendarFile: s.workCalendarFile,
      dayStartHours: DAY_START_HOURS,
      dayStartChoices: DAY_START_CHOICES,
      googleClientReady: s.google.clientId !== "",
      googleLoggedIn: googleLoggedIn(s)
    };
  }
  setTasksFile(tasksFile) {
    return this.store.update({ tasksFile });
  }
  refusedSectionName(key, name) {
    const wanted = sameName(name);
    if (wanted === "") return { reason: "blank", by: null, words: NAME_WORDS.blank };
    if (!isPart(key) && wanted === sameName(PROJECTS_HEADING)) return { reason: "taken", by: null, words: NAME_WORDS.projects };
    const sections = this.settings.sections;
    const by = Object.keys(sections).find((other) => other !== key && sameName(sections[other]) === wanted);
    return by === void 0 ? null : { reason: "taken", by, words: NAME_WORDS.taken(sections[by]) };
  }
  async setSection(key, name) {
    if (this.refusedSectionName(key, name)) return;
    const from = this.settings.sections[key];
    const to = name.trim();
    if (to === from) return;
    const save = () => this.store.update({ sections: { ...this.settings.sections, [key]: to } });
    if (!this.file) return save();
    await (isPart(key) ? this.file.renameSoonPart(from, to, save) : this.file.renameList(from.trim(), to, save));
  }
  setSoonSplit(on) {
    return this.store.update({ soonSplit: on });
  }
  setMarker(marker, text) {
    return this.store.update({ [marker]: text });
  }
  async setCount(field, text) {
    const n = countOf(text);
    if (n === null) return;
    await this.store.update(field === "refreshSeconds" ? this.google({ refreshSeconds: n }) : { [field]: n });
  }
  setDayStartHour(dayStartHour) {
    return this.store.update({ dayStartHour });
  }
  async setLabelTag(tag) {
    const labelTag = tag.trim();
    if (usableLabelTag(labelTag)) await this.store.update({ labelTag });
  }
  async setLabelPaint(paint) {
    const labelPaint = LABEL_PAINTS.find((offered2) => offered2 === paint);
    if (labelPaint) await this.store.update({ labelPaint });
  }
  async setCardHeight(px) {
    const cardHeight = withinBounds(px, CARD_HEIGHTS);
    if (cardHeight !== null) await this.store.update({ cardHeight });
  }
  async setCardGap(px) {
    const cardGap = withinBounds(px, CARD_GAPS);
    if (cardGap !== null) await this.store.update({ cardGap });
  }
  async setZoomLevels(text) {
    const zoomLevels = parseZoomLevels(text);
    if (zoomLevels) await this.store.update({ zoomLevels });
  }
  refusedLabelName(index, title) {
    const name = labelNameOf(title);
    if (name === "") return "A label needs a name";
    if (!usableLabelName(name)) return "A label's name can't have #";
    const taken2 = this.settings.labels.find((label, i) => i !== index && label.name === name);
    return taken2 ? `${title.trim()} already names a label` : null;
  }
  async renameLabel(index, title) {
    const from = this.settings.labels[index]?.name;
    const to = labelNameOf(title);
    if (from === void 0 || to === from || this.refusedLabelName(index, title)) return;
    const renamed2 = this.file?.renameLabelTags(from, to);
    if (renamed2) await renamed2;
    const labels = this.settings.labels.map((label, i) => i === index ? { ...label, name: to } : label);
    await this.store.update({ labels, assistant: this.assistantWithLabel(from, to) });
  }
  /** The assistant's options that chose the label `from` (Best task's Label, Skip label) choosing it by its new name. */
  assistantWithLabel(from, to) {
    const assistant = this.settings.assistant;
    const options = Object.fromEntries(
      Object.entries(assistant.options).map(([action, chosen]) => [action, Object.fromEntries(Object.entries(chosen).map(([key, value]) => [key, value === from ? to : value]))])
    );
    return { ...assistant, options };
  }
  recolourLabel(index, color) {
    return this.patchLabel(index, { color });
  }
  setLabelPrefix(index, prefix) {
    return this.patchLabel(index, { titlePrefix: prefix });
  }
  removeLabel(index) {
    return this.saveLabels(this.settings.labels.filter((_, i) => i !== index));
  }
  addLabel() {
    const labels = this.settings.labels;
    let n = labels.length + 1;
    while (labels.some((l) => l.name === `Label_${n}`)) n++;
    const color = PRIORITY_COLORS.find((c) => !labels.some((l) => l.color === c)) ?? PRIORITY_COLORS[0];
    return this.saveLabels([...labels, { name: `Label_${n}`, color, titlePrefix: "" }]);
  }
  moveLabel(from, to) {
    return this.saveLabels(moved(this.settings.labels, from, to));
  }
  colourOf(text, shades) {
    const hex = hexColor(text);
    if (!hex) return null;
    return PRIORITY_COLORS.find((preset) => shades[preset].toUpperCase() === hex) ?? hex;
  }
  typedColour(index, text, shades) {
    const color = this.colourOf(text, shades);
    const own = this.settings.labels[index]?.color;
    return color === own ? null : color;
  }
  renamePreset(index, name) {
    return this.savePresets(this.presets.map((preset, i) => i === index ? name.trim() : preset));
  }
  removePreset(index) {
    return this.savePresets(this.presets.filter((_, i) => i !== index));
  }
  addPreset() {
    return this.savePresets([...this.presets, ""]);
  }
  movePreset(from, to) {
    return this.savePresets(moved(this.presets, from, to));
  }
  async setUngrouped(name) {
    const ungrouped = name.trim() || DEFAULT_SETTINGS.groups.ungrouped;
    if (ungrouped === this.settings.groups.ungrouped) return;
    const save = () => this.store.update(this.groups({ ungrouped }));
    await (this.file ? this.file.renameUngrouped(ungrouped, save) : save());
  }
  setGoogleClientId(clientId) {
    return this.store.update(this.google({ clientId }));
  }
  bindClientSecret(field) {
    field.setValue(this.settings.google.clientSecret);
    field.onChange((clientSecret) => void this.store.update(this.google({ clientSecret })));
  }
  setWorkCalendarFile(workCalendarFile) {
    return this.store.update({ workCalendarFile });
  }
  get settings() {
    return this.store.get();
  }
  get presets() {
    return this.settings.groups.presets;
  }
  patchLabel(index, patch2) {
    return this.saveLabels(this.settings.labels.map((label, i) => i === index ? { ...label, ...patch2 } : label));
  }
  saveLabels(labels) {
    return this.store.update({ labels });
  }
  savePresets(presets) {
    return this.store.update(this.groups({ presets }));
  }
  groups(patch2) {
    return { groups: { ...this.settings.groups, ...patch2 } };
  }
  google(patch2) {
    return { google: { ...this.settings.google, ...patch2 } };
  }
};
function moved(list, from, to) {
  const items = [...list];
  const [item2] = items.splice(from, 1);
  items.splice(to, 0, item2);
  return items;
}
function withinBounds(value, bounds) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const whole2 = Math.round(value);
  return whole2 >= bounds.min && whole2 <= bounds.max ? whole2 : null;
}

// core/application/dayWords.ts
var DAYS_IN_WEEK = 7;
var HOUR_MINUTES4 = 60;
var DAY_HOURS3 = MINUTES_PER_DAY / HOUR_MINUTES4;
var DATE_RE2 = /^\d{4}-\d{2}-\d{2}$/;
var SHIFT_RE = /^([+-])(\d{1,4})$/;
var NAMED = { today: 0, tomorrow: 1, yesterday: -1 };
function daysFrom(from, count) {
  return Array.from({ length: Math.max(0, Math.floor(count)) }, (_, i) => addDays(from, i));
}
function weekOf(today, which) {
  const monday = addDays(today, -weekdayOf(today) + (which === "next" ? DAYS_IN_WEEK : 0));
  return daysFrom(monday, DAYS_IN_WEEK);
}
function dayNamed(text, today) {
  const word = text.trim().toLowerCase();
  if (word in NAMED) return addDays(today, NAMED[word]);
  const shift = SHIFT_RE.exec(word);
  if (shift) return addDays(today, (shift[1] === "-" ? -1 : 1) * Number(shift[2]));
  return DATE_RE2.test(word) && isValidLocalDate(word) ? word : null;
}
function weekdayName(date) {
  return REPEAT_WORDS.weekdays[weekdayOf(date)].name;
}
function firstDueDay(today) {
  return today;
}
function daySide(date, today) {
  if (date === today) return "today";
  return date < today ? "past" : "future";
}
function clockOf(boundary, minute) {
  const clock = boundary.startHour * HOUR_MINUTES4 + Math.floor(minute);
  return minutesToHHMM((clock % MINUTES_PER_DAY + MINUTES_PER_DAY) % MINUTES_PER_DAY);
}
function hourLabels(boundary) {
  return Array.from({ length: DAY_HOURS3 }, (_, i) => String(boundary.hourAt(i)).padStart(2, "0"));
}

// core/domain/Lists.ts
var GROUPED_LISTS = ["inbox", "backlog", "now", "soon", "soonNear", "soonFar"];

// core/domain/recurrence.ts
function closedWithRepeat(entry) {
  return (entry.task.status === "done" || entry.task.status === "cancelled") && entry.task.repeat !== null;
}
function recurClosed(doc, today, boundary) {
  for (; ; ) {
    const entry = GROUPED_LISTS.flatMap((s) => doc.tasks(s)).find(closedWithRepeat);
    if (!entry || !doc.hasSection(doc.datedSoon(entry.section))) return doc;
    const { task } = entry;
    const copy = newTask(task.text, {
      labels: task.labels,
      projects: entry.projects,
      children: doc.freshChildren(entry),
      dueDate: task.repeat.next(dayOf(task, boundary), today),
      repeat: task.repeat,
      collapsed: task.collapsed
    });
    doc = intoSoon(doc.replace(entry, { ...task, repeat: null }), doc.datedSoon(entry.section), entry.group, copy);
  }
}
function intoSoon(doc, soon, name, task) {
  if (name === null) return doc.insert(soon, "end", task);
  const groups = doc.groups(soon);
  const index = groups.findIndex((g) => g.index > 0 && g.name === name);
  if (index >= 0) return doc.insert(soon, { endOf: index }, task);
  return doc.addGroup(soon, name, groups.length).insert(soon, { endOf: groups.length }, task);
}

// core/domain/normalize.ts
function untilSettled(doc, pass) {
  for (; ; ) {
    const next = pass(doc);
    if (next === doc) return doc;
    doc = next;
  }
}
function erasePastSlots(doc, today, boundary) {
  return untilSettled(doc, (d) => {
    const past = d.allTasks().filter((e) => isOpen(e.task.status) && e.task.slot !== null && boundary.dayOfSlot(e.task.slot) < today);
    return d.replaceAll(past.map((e) => [e, pastSlotSettled(e.task, e.task.slot, today, boundary)]));
  });
}
function pastSlotSettled(task, slot, today, boundary) {
  const day = boundary.dayOfSlot(slot);
  if (task.repeat !== null) return { ...task, slot: { ...slot, date: addDays(slot.date, daysBetween(day, today)) } };
  return { ...task, slot: null, dueDate: task.dueDate ?? day };
}
function pastDatesToToday(doc, today) {
  return untilSettled(doc, (d) => {
    const past = d.allTasks().filter((e) => isOpen(e.task.status) && e.task.dueDate !== null && e.task.dueDate < today);
    return d.replaceAll(past.map((e) => [e, { ...e.task, dueDate: today }]));
  });
}
function gatherAtStart(doc, target, candidate) {
  if (!doc.hasSection(target)) return doc;
  for (; ; ) {
    const all2 = doc.allTasks();
    let i = all2.length - 1;
    while (i >= 0 && (all2[i].section === target || !candidate(all2[i]))) i--;
    if (i < 0) return doc;
    const entry = all2[i];
    doc = doc.moveEntry(entry, target, "start");
  }
}
function closedToDone(doc) {
  return gatherAtStart(doc, "done", (e) => !isOpen(e.task.status));
}
function datedOutOfUndated(doc) {
  const soon = doc.datedSoon();
  if (!doc.hasSection(soon)) return doc;
  for (; ; ) {
    const entry = [...doc.tasks("inbox"), ...doc.tasks("backlog")].find((e) => isOpen(e.task.status) && (e.task.dueDate !== null || e.task.slot !== null));
    if (!entry) return doc;
    doc = doc.moveEntry(entry, soon, "end");
  }
}
function aboveIntoNear(doc, presets) {
  if (!doc.soonSplit() || !doc.hasSection("soonNear")) return doc;
  for (; ; ) {
    const entry = doc.tasks("soon").find((e) => e.group !== null);
    if (!entry?.group) return gatherAtStart(doc, "soonNear", (e) => e.section === "soon");
    doc = intoGroup2(doc, entry, "soonNear", entry.group, presets);
  }
}
function dueToNow(doc, today, boundary, presets) {
  const came2 = (e) => {
    if (!isSoon(e.section) || !isOpen(e.task.status)) return false;
    const due = e.task.dueDate !== null && e.task.dueDate <= today;
    const slotted2 = e.task.slot !== null && boundary.dayOfSlot(e.task.slot) <= today;
    return due || slotted2;
  };
  if (!doc.hasSection("now")) return doc;
  for (; ; ) {
    const entry = doc.soonKeys().flatMap((key) => doc.tasks(key)).find((e) => e.group !== null && came2(e));
    if (!entry?.group) return gatherAtStart(doc, "now", came2);
    doc = intoGroup2(doc, entry, "now", entry.group, presets);
  }
}
function intoGroup2(doc, entry, list, name, presets) {
  let index = doc.groups(list).findIndex((g) => g.index > 0 && g.name === name);
  if (index < 0) {
    const groups = doc.groups(list);
    index = presets.includes(name) ? presetPlace(groups, name, presets) : groups.length;
    doc = doc.addGroup(list, name, index);
  }
  return doc.moveEntry(doc.tasks(entry.section)[entry.index], list, { endOf: index });
}
function fitsGroup(section, task, today) {
  if (isSoon(section)) return task.slot === null;
  if (section === "now") return task.slot === null && (task.dueDate === null || task.dueDate <= addDays(today, 1));
  return true;
}
function misplacedOutOfGroups(doc, today) {
  for (const section of GROUPED_LISTS) {
    for (; ; ) {
      const entry = doc.tasks(section).find((e) => e.group !== null && !fitsGroup(section, e.task, today));
      if (!entry) break;
      doc = doc.moveEntry(entry, section, "end");
    }
  }
  return doc;
}
function mergeDuplicates(doc) {
  for (const section of GROUPED_LISTS) {
    for (; ; ) {
      const groups = doc.groups(section);
      const twin = groups.find((g, i) => i > 0 && groups.some((o) => o.index > 0 && o.index < i && o.name === g.name && doc.samePart(section, o.index, i)));
      if (!twin) break;
      const first = groups.find((o) => o.index > 0 && o.name === twin.name && doc.samePart(section, o.index, twin.index));
      doc = doc.mergeGroup(section, twin.index, first.index, "end");
    }
  }
  return doc;
}
function dropEmptyUngroupedHeading(doc) {
  for (const section of GROUPED_LISTS) {
    for (; ; ) {
      const empty = doc.groups(section).find((g) => g.index > 0 && g.name === null && g.blank);
      if (!empty) break;
      doc = doc.deleteGroup(section, empty.index);
    }
  }
  return doc;
}
function placeUngrouped(doc) {
  for (const section of GROUPED_LISTS) {
    const u = ungroupedIndex(doc.groups(section));
    if (u === 0 || !doc.samePart(section, 0, u)) continue;
    if (doc.groups(section)[0].entries.length > 0) doc = doc.mergeGroup(section, 0, u, "start");
    if (u === 1 && doc.groups(section)[0].entries.length === 0) doc = doc.mergeGroup(section, 1, 0, "end");
  }
  return doc;
}
function normalizeGroups(doc, today) {
  return placeUngrouped(dropEmptyUngroupedHeading(mergeDuplicates(misplacedOutOfGroups(doc, today))));
}
function unfoldEmpty(doc) {
  const empty = flatten(doc.allTasks()).filter((e) => e.task.collapsed && !hasOpenSubtask(e));
  if (empty.length === 0) return doc;
  return doc.replaceAll(empty.map((e) => [e, { ...e.task, collapsed: false }]));
}
function wholeTaskFields(doc) {
  return untilSettled(doc, wholeTaskFieldsOnly);
}
function normalize(doc, today, boundary = DayBoundary.MIDNIGHT, presets = []) {
  const present2 = pastDatesToToday(erasePastSlots(wholeTaskFields(doc), today, boundary), today);
  const listed2 = dueToNow(aboveIntoNear(datedOutOfUndated(closedToDone(recurClosed(present2, today, boundary))), presets), today, boundary, presets);
  const result = unfoldEmpty(normalizeGroups(listed2, today)).spacedHeadings();
  if (result === doc) return doc;
  return result.serialize() === doc.serialize() ? doc : result;
}

// core/application/documentText.ts
function markersOf(settings) {
  return {
    dueDate: settings.dueDateMarker,
    slot: settings.slotMarker,
    alarmSlot: settings.alarmSlotMarker,
    liveSlot: settings.liveSlotMarker,
    silentSlot: settings.silentSlotMarker,
    repeat: settings.repeatMarker,
    collapsed: settings.collapsedMarker,
    decideLater: settings.decideLaterMarker,
    labelTag: settings.labelTag,
    labels: usableLabels(settings.labels).map((l) => l.name)
  };
}
function tasksFilePath(settings) {
  return settings.tasksFile.trim() === "" ? null : settings.tasksFile;
}
function boundaryOf(settings) {
  return new DayBoundary(settings.dayStartHour);
}
function sectionNames(settings) {
  const s = settings.sections;
  return [s.inbox, s.now, s.soon, s.backlog, s.done];
}
function parseText(text, settings) {
  const s = settings.sections;
  const parts = settings.soonSplit ? { soonFar: s.soonFar, soonNear: s.soonNear } : { partText: [s.soonFar, s.soonNear] };
  return TaskDocument.parse(
    text,
    { inbox: s.inbox, backlog: s.backlog, now: s.now, soon: s.soon, done: s.done, ungrouped: settings.groups.ungrouped, ...parts },
    markersOf(settings)
  );
}
function readingKey(settings) {
  return JSON.stringify([settings.sections, settings.soonSplit, settings.groups.ungrouped, settings.groups.presets, markersOf(settings)]);
}

// core/application/DayServiceImpl.ts
var MINUTE_MS5 = 6e4;
function dayOpening(date, boundary, today, now, hour) {
  return date === today ? { kind: "now", minute: boundary.offsetOf(date, now) } : { kind: "hour", minute: boundary.offsetOfHour(hour) };
}
var DayServiceImpl = class {
  constructor(clock, settings, tasks, ticker, timers) {
    this.clock = clock;
    this.settings = settings;
    this.tasks = tasks;
    this.ticker = ticker;
    this.timers = timers;
    this.listeners = /* @__PURE__ */ new Map();
    /** The day the last check saw as today. */
    this.seen = null;
    /** The hour the day started at when last looked. */
    this.hour = 0;
    /** A minute's check came while a listener was not ready: it runs as soon as one catches up. */
    this.missed = false;
    this.stop = null;
  }
  wait(ms, run2) {
    const id = this.timers.set(run2, ms);
    return () => this.timers.clear(id);
  }
  onMinute(listener) {
    let stop2 = () => void 0;
    const next = () => {
      stop2 = this.wait(MINUTE_MS5 - this.clock.now().getTime() % MINUTE_MS5, () => {
        next();
        listener();
      });
    };
    next();
    return () => stop2();
  }
  today() {
    return this.boundary().dayOf(this.clock.now());
  }
  boundary() {
    return boundaryOf(this.settings.get());
  }
  relation(date) {
    return dayRelation(date, this.today());
  }
  step(date, days) {
    return addDays(date, days);
  }
  stepFunnel(from, shift) {
    return stepFunnel(from, shift, this.today(), this.settings.get().soonSplit);
  }
  funnelPlaceShowing(column, spot) {
    return funnelPlaceShowing(column, spot, this.settings.get().soonSplit);
  }
  viewEntryLists(mode, spot) {
    return viewEntryLists(mode, spot, this.settings.get().soonSplit);
  }
  openAt(date) {
    return dayOpening(date, this.boundary(), this.today(), this.clock.now(), this.settings.get().scrollToHour);
  }
  week(which) {
    return weekOf(this.today(), which);
  }
  days(from, count) {
    return daysFrom(from, count);
  }
  dayNamed(text) {
    return dayNamed(text, this.today());
  }
  weekday(date) {
    return weekdayName(date);
  }
  side(date) {
    return daySide(date, this.today());
  }
  firstDueDay() {
    return firstDueDay(this.today());
  }
  clockAt(minute) {
    return clockOf(this.boundary(), minute);
  }
  hourLabels() {
    const labels = hourLabels(this.boundary());
    return [...labels, labels[0]];
  }
  offset(from, to) {
    return daysBetween(from, to);
  }
  onDayChange(listener, ready = () => true) {
    if (this.listeners.size === 0) this.watch();
    this.listeners.set(listener, ready);
    return () => {
      if (!this.listeners.delete(listener) || this.listeners.size > 0) return;
      this.stop?.();
      this.stop = null;
    };
  }
  catchUp() {
    if (this.missed) void this.check();
  }
  watch() {
    this.seen = this.today();
    this.hour = this.settings.get().dayStartHour;
    this.missed = false;
    const stopTicks = this.ticker.every(MINUTE_MS5, () => void this.check());
    const stopSettings = this.settings.onChange(() => this.settingsChanged());
    this.stop = () => {
      stopTicks();
      stopSettings();
    };
  }
  /** The day passed: the tasks file is normalized, then the listeners hear it. A listener not ready makes the check wait. */
  async check() {
    if (![...this.listeners.values()].every((ready) => ready())) {
      this.missed = true;
      return;
    }
    this.missed = false;
    const today = this.today();
    if (today === this.seen) return;
    this.seen = today;
    try {
      await this.tasks.normalize();
    } finally {
      this.emit("passed");
    }
  }
  settingsChanged() {
    const hour = this.settings.get().dayStartHour;
    if (hour === this.hour) return;
    this.hour = hour;
    this.seen = this.today();
    this.emit("moved");
  }
  emit(change2) {
    for (const listener of [...this.listeners.keys()]) listener(change2);
  }
};

// core/application/agent/conflictWire.ts
var NO_CONFLICT_FILES = { names: async () => [], read: async () => null, versions: async () => [] };
var BASE_WINDOW_DAYS = 3;
var BASE_FAR_DAYS = 30;

// core/application/agent/AgentReads.ts
var STATUS2 = { todo: "open", inProgress: "inProgress", done: "done", cancelled: "wontDo" };
var REMINDER = { live: "lockScreen", notification: "notification", alarm: "alarm", none: "none" };
var WIRE_PLACE = { inbox: "inbox", backlog: "backlog", soon: "soon", soonFar: "soon", soonNear: "soon", today: "today", day: "day", done: "done" };
var SEARCH_LIST = { inbox: "inbox", backlog: "backlog", soon: "soon", soonFar: "soon", soonNear: "soon", now: "today", done: "done" };
var DAYS_IN_WEEK2 = 7;
var NEAR_DAYS = 3;
var DAY_MS2 = 24 * 60 * 60 * 1e3;
var MOST_DAYS = 62;
var REVIEW_DAYS = 7;
var REVIEW_CLOSED_SHOWN = 60;
var REVIEW_ADDED_SHOWN = 40;
var REVIEW_MOVED_SHOWN = 15;
var REVIEW_STUCK_SHOWN = 20;
var REVIEW_DRIFTING_SHOWN = 20;
var REVIEW_RAISED_SHOWN = 20;
var DRIFTING_FROM = 2;
var PATH_SHOWN = 12;
var NO_PROJECT2 = "no project";
var REVIEW_PLACE = { inbox: "inbox", now: "today", today: "today", soon: "soon", soonNear: "thisWeek", soonFar: "thisMonth", backlog: "backlog", done: "done" };
var HISTORY_DAYS = 60;
var MOST_HISTORY_DAYS = 400;
var DONE_LIMIT = 20;
var ROLLED_SHOWN = 10;
var NO_HISTORY = "no saved version of the tasks file in the window: the vault keeps no git history of it (its hourly backups), or none in these days";
var NO_LINE = "the task's line is not on disk yet (today's tidy or a repeat's next copy, written when Obsidian opens the file): no saved version can show it";
var PENDING_NOTE = "This line is not in the file yet: Obsidian writes it when it opens the file today (the day's tidy). Read again after that before editing.";
var PAST_NOTE = "A past day keeps no tasks: what wasn't done moved to today, and what was closed lies in Done with its day (done --since). Its meetings stay.";
var ASSISTANT_LABEL_MEANING = {
  label: "Best task puts this label on the one task it picked as worth doing now, and takes it off every other task.",
  skip: "A task with this label is one Max can't take now (waiting on someone, no access, not the season): Best task never sends it, nor anything under it."
};
var AgentReads = class {
  constructor(s) {
    this.s = s;
    /** The refs of the file's tasks, made once the file is read (`needFile`). */
    this.book = new RefBook([]);
    /** The command asked `--brief`: set by each command as it starts (`needFile`). */
    this.brief = false;
    /** Jarvis's metadata of the open top-level tasks, by ref, made once the file is read (`needFile`). */
    this.joined = /* @__PURE__ */ new Map();
    /** The histories by stored line, read once per run for the window asked (`--history`, `history`, `done`). */
    this.histories = null;
    /** The command asked `--history`: set by each command as it starts. */
    this.withHistory = false;
  }
  /** Today as Max sees it at Now–calendar. */
  async today(filter = {}) {
    await this.needFile(filter.brief, filter.history);
    return this.sourced(await this.dayOf(this.s.days.today(), await this.nodeOf(filter)));
  }
  /** The day the words name: `YYYY-MM-DD`, `today`, `tomorrow`, `yesterday`, `+N`, `-N`. */
  async day(words, filter = {}) {
    await this.needFile(filter.brief, filter.history);
    return this.sourced(await this.dayOf(this.dayNamed(words), await this.nodeOf(filter)));
  }
  /** This week or the next, Monday to Sunday; or N days (7 by default) from a day, today when none is named. */
  async week(ask = {}, filter = {}) {
    await this.needFile(filter.brief, filter.history);
    const node = await this.nodeOf(filter);
    const whole2 = ask.which === "this" || ask.which === "next";
    if (whole2 && ask.count !== void 0) throw new AgentError("badArgument", "--days goes with a day, not with this or next: a week is Monday to Sunday");
    const count = ask.count ?? DAYS_IN_WEEK2;
    if (!Number.isInteger(count) || count < 1 || count > MOST_DAYS) throw new AgentError("badArgument", `--days takes a whole number from 1 to ${MOST_DAYS}`);
    const dates = whole2 ? this.s.days.week(ask.which) : this.s.days.days(ask.which === void 0 ? this.s.days.today() : this.dayNamed(ask.which), count);
    const days = [];
    for (const date of dates) days.push(await this.dayOf(date, node));
    return this.sourced({ days });
  }
  soon(filter = {}) {
    return this.list("soon", filter);
  }
  inbox(filter = {}) {
    return this.list("inbox", filter);
  }
  backlog(filter = {}) {
    return this.list("backlog", filter);
  }
  /** Every open task once, flat, in the funnel's order. */
  async all(filter = {}) {
    await this.needFile(filter.brief, filter.history);
    const open = await this.s.tasks.openTasks(await this.nodeOf(filter));
    return this.sourced({ tasks: open.map(({ item: item2, place }) => this.wire(item2, place)) });
  }
  /**
   * The near tasks for `start`: every open task whose place is today's list or a day of the next `NEAR_DAYS` from today,
   * in `all`'s order, each whole as `task` answers it, so an assistant needs no `task` call per task before its first reply.
   */
  async near() {
    await this.needFile();
    const dates = this.s.days.days(this.s.days.today(), NEAR_DAYS);
    const open = await this.s.tasks.openTasks();
    const near = open.filter(({ place }) => place.kind === "today" || "date" in place && dates.includes(place.date));
    return { dates, tasks: near.map(({ item: item2, place }) => this.whole(item2, place)) };
  }
  /**
   * One task's history from the vault's saved versions (its hourly backups) and the file as it stands: since when it is
   * there, the days it was carried over from the day's list, the times a time it had passed, when it was closed.
   */
  async history(ref, days) {
    await this.needFile();
    const item2 = await this.itemOfRef(ref);
    const histories = await this.readHistories(days);
    const line = this.s.tasks.storedLine(item2, histories.disk)?.line;
    const found = line === void 0 ? void 0 : histories.byLine.get(line);
    const history = histories.source.none === void 0 && found !== void 0 ? this.wireHistory(found, item2.closedOn) : closedOnly(item2.closedOn);
    const note = history === null ? histories.source.none ?? NO_LINE : void 0;
    return { task: { ref: this.book.refOf(item2.key), title: item2.title, status: STATUS2[item2.status] }, history, source: histories.source, ...note !== void 0 && { note } };
  }
  /** The closed tasks of Done with when each was closed, newest first: `since` a day, at most `limit`; a close no saved version shows is counted apart. */
  async done(ask = {}) {
    await this.needFile();
    const limit = ask.limit ?? DONE_LIMIT;
    if (!Number.isInteger(limit) || limit < 1) throw new AgentError("badArgument", "--limit takes a whole number from 1");
    const today = this.s.days.today();
    const since = ask.since === void 0 ? null : this.dayNamed(ask.since);
    const reach = since === null ? void 0 : Math.max(ask.days ?? 0, daysFrom2(since, today) + 1);
    const histories = await this.readHistories(ask.days ?? reach);
    const screen = await this.s.tasks.screen(today);
    const found = [];
    let unknown = 0;
    for (const item2 of screen.done) {
      const line = this.s.tasks.storedLine(item2, histories.disk)?.line;
      const history = line === void 0 ? void 0 : histories.byLine.get(line);
      const versionsBound = history?.closed != null && !(history.closed.after === null && history.closed.by !== null);
      if (item2.closedOn === null && !versionsBound) {
        unknown++;
        continue;
      }
      const closed = item2.closedOn === null ? wireBetween(history.closed) : wholeDay(item2.closedOn);
      const by = item2.closedOn === null ? history.closed.by : dayEnd(item2.closedOn);
      if (since !== null && by !== null && localDay(by) < since) continue;
      const status = STATUS2[item2.status];
      const projects = item2.projects.map((p) => p.name);
      found.push({ task: present({ ref: this.book.refOf(item2.key), title: item2.title, status, projects, closed, closedOn: item2.closedOn, since: mapNull(history?.since ?? null, wireBetween) }), by });
    }
    found.sort((a, b) => (b.by?.getTime() ?? Number.POSITIVE_INFINITY) - (a.by?.getTime() ?? Number.POSITIVE_INFINITY));
    return { tasks: found.slice(0, limit).map((f) => f.task), more: Math.max(0, found.length - limit), source: histories.source, unknown };
  }
  /**
   * A look back over the last `days` days up to today (7 by default), counted the same way every time from the vault's
   * saved versions: what was closed (by project and label), what was added and where it first appeared, what was carried
   * over or put off (most first), and what lies in Soon's lists unchanged since before the window (longest first).
   */
  async review(days = REVIEW_DAYS) {
    if (!Number.isInteger(days) || days < 1 || days > MOST_DAYS) throw new AgentError("badArgument", `--days takes a whole number from 1 to ${MOST_DAYS}`);
    await this.needFile();
    const today = this.s.days.today();
    const from = days === 1 ? today : this.dayNamed(`-${days - 1}`);
    const inWindow = (day) => day >= from && day <= today;
    const histories = await this.readHistories(Math.max(HISTORY_DAYS, days + 1));
    const dayOf2 = (at) => at === null ? today : this.pluginDay(at);
    const screen = await this.s.tasks.screen(today);
    const open = await this.s.tasks.openTasks();
    const historyOf = (item2) => {
      const line = this.s.tasks.storedLine(item2, histories.disk)?.line;
      return line === void 0 ? void 0 : histories.byLine.get(line);
    };
    const ref = (item2) => this.book.refOf(item2.key);
    const closed = [];
    let unknownDay = 0;
    const dated = new Set(screen.done.flatMap((item2) => item2.closedOn === null ? [] : [`${item2.closedOn} ${item2.title}`]));
    for (const item2 of screen.done) {
      const history = historyOf(item2);
      const bound = history?.closed != null && history.closed.after !== null;
      const day = item2.closedOn ?? (bound ? dayOf2(history.closed.by) : null);
      if (day === null) {
        unknownDay++;
        continue;
      }
      if (!inWindow(day) || item2.closedOn === null && dated.has(`${day} ${item2.title}`)) continue;
      const status = STATUS2[item2.status];
      closed.push({ day, task: present({ ref: ref(item2), title: item2.title, status, closedOn: day, projects: item2.projects.map((p) => p.name), labels: item2.labels.map((l) => labelTitle(l.name)) }) });
    }
    closed.sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : 0);
    const counts2 = (names) => {
      const by = /* @__PURE__ */ new Map();
      for (const { task } of closed) for (const name of names(task)) {
        const count = by.get(name) ?? { done: 0, wontDo: 0 };
        count[task.status]++;
        by.set(name, count);
      }
      return [...by].map(([name, c]) => ({ name, ...c })).sort((a, b) => b.done + b.wontDo - (a.done + a.wontDo));
    };
    const everyone = [...open.map(({ item: item2, place }) => ({ item: item2, place })), ...screen.done.map((item2) => ({ item: item2, place: null }))];
    const added = [];
    let addedStillOpen = 0;
    const addedFrom = {};
    const moved4 = [];
    const stuck = [];
    const drifting = [];
    const raised = [];
    for (const { item: item2, place } of everyone) {
      const history = historyOf(item2);
      if (history === void 0) continue;
      const status = STATUS2[item2.status];
      if (history.since.after !== null && inWindow(dayOf2(history.since.by))) {
        const first = mapNull(history.firstPlace, (p) => REVIEW_PLACE[p]) ?? null;
        if (first !== null) addedFrom[first] = (addedFrom[first] ?? 0) + 1;
        added.push({ ref: ref(item2), title: item2.title, status, addedOn: dayOf2(history.since.by), from: first });
        if (item2.open) addedStillOpen++;
      }
      const { path } = history;
      const later = path.filter((stay) => stay.direction === "later");
      if (item2.open && later.length >= DRIFTING_FROM) {
        const lists = later.filter((stay) => stay.place.kind !== "day").length;
        drifting.push({ ref: ref(item2), title: item2.title, ...this.placed1(path[path.length - 1].place, path[path.length - 1].decideLater), later: later.length, lists, inPlace: this.inPlace(path), path: path.slice(-PATH_SHOWN).map((stay) => this.pathStep(stay)) });
      }
      path.forEach((stay, i) => {
        if (stay.direction === "sooner" && inWindow(dayOf2(stay.from.by))) raised.push({ ref: ref(item2), title: item2.title, status, from: this.placed1(path[i - 1].place, path[i - 1].decideLater), to: this.placed1(stay.place, stay.decideLater), on: dayOf2(stay.from.by) });
      });
      const carried2 = history.rolledDays.filter(inWindow).length;
      const postponed2 = history.postponedDays.filter(inWindow).length;
      if (carried2 + postponed2 > 0)
        moved4.push({ moves: carried2 + postponed2, task: present({ ref: ref(item2), title: item2.title, status, carried: carried2, postponed: postponed2, movesEver: history.rolledDays.length + history.postponedDays.length, since: wireBetween(history.since) }) });
      if (place !== null && (place.kind === "soon" || place.kind === "soonNear" || place.kind === "soonFar")) {
        const never = history.changed.after === null;
        const day = dayOf2(history.changed.by);
        if (day < from)
          stuck.push(present({ ref: ref(item2), title: item2.title, list: mapNull(this.s.tasks.soonPart(item2), (part2) => this.s.tasks.listName(part2)) ?? "soon", unchangedSince: never ? null : day, unchangedDays: daysFrom2(day, today), atLeast: never || void 0, since: wireBetween(history.since) }));
      }
    }
    added.sort((a, b) => a.addedOn < b.addedOn ? 1 : a.addedOn > b.addedOn ? -1 : 0);
    moved4.sort((a, b) => b.moves - a.moves || b.task.movesEver - a.task.movesEver);
    stuck.sort((a, b) => b.unchangedDays - a.unchangedDays);
    drifting.sort((a, b) => b.lists - a.lists || b.later - a.later);
    raised.sort((a, b) => a.on < b.on ? 1 : a.on > b.on ? -1 : 0);
    const closedAs = { done: 0, wontDo: 0 };
    for (const { task } of closed) closedAs[task.status]++;
    return present({
      window: { from, to: today, days },
      source: histories.source,
      closed: {
        done: closedAs.done,
        wontDo: closedAs.wontDo,
        unknownDay,
        byProject: counts2((t) => t.projects === void 0 || t.projects.length === 0 ? [NO_PROJECT2] : t.projects),
        byLabel: counts2((t) => t.labels ?? []),
        tasks: closed.slice(0, REVIEW_CLOSED_SHOWN).map((c) => c.task),
        more: Math.max(0, closed.length - REVIEW_CLOSED_SHOWN)
      },
      added: { count: added.length, from: addedFrom, stillOpen: addedStillOpen, closed: added.length - addedStillOpen, tasks: added.slice(0, REVIEW_ADDED_SHOWN), more: Math.max(0, added.length - REVIEW_ADDED_SHOWN) },
      moves: {
        carried: moved4.reduce((n, m) => n + m.task.carried, 0),
        postponed: moved4.reduce((n, m) => n + m.task.postponed, 0),
        tasks: moved4.slice(0, REVIEW_MOVED_SHOWN).map((m) => m.task),
        more: Math.max(0, moved4.length - REVIEW_MOVED_SHOWN)
      },
      stuck: { tasks: stuck.slice(0, REVIEW_STUCK_SHOWN), more: Math.max(0, stuck.length - REVIEW_STUCK_SHOWN) },
      drifting: { tasks: drifting.slice(0, REVIEW_DRIFTING_SHOWN), more: Math.max(0, drifting.length - REVIEW_DRIFTING_SHOWN) },
      raised: { tasks: raised.slice(0, REVIEW_RAISED_SHOWN), more: Math.max(0, raised.length - REVIEW_RAISED_SHOWN) },
      note: histories.source.none ?? backupGaps(histories.times, this.s.clock.now(), from)
    });
  }
  /** The whole tree: every project with its path, folder or not, its status and note, done projects last, nothing folded away. */
  async projects() {
    await this.needFile();
    const view = await this.s.tasks.projectsScreen("all");
    const none2 = view.rows.find((row) => row.kind === "none");
    return {
      projects: view.rows.flatMap((row) => mapNull(row.project, (project) => [present({ name: project.name, path: project.path, depth: project.path.length - 1, folder: project.folder, status: row.status, note: project.note })]) ?? []),
      noProject: { openTasks: none2 !== void 0 && !none2.muted }
    };
  }
  /** The project By project: its own tasks, then a part per subproject; with `done`, its closed tasks too. */
  async project(name, done = false, brief = false, withHistory = false) {
    await this.needFile(brief, withHistory);
    const node = await this.projectNode(name);
    const view = await this.s.tasks.projectsScreen(node);
    const row = view.rows.find((r) => r.node === view.selected);
    const history = done ? await this.s.tasks.projectHistory(node) : [];
    const parts = [...await this.parts(view.sections, false), ...await this.parts(history, true)];
    return this.sourced({ project: { name: view.title, folder: row?.project?.folder ?? false, status: row?.status ?? "waiting" }, parts });
  }
  /** The plugin's search, Done included, best first, each found task with where Max sees it. */
  async search(query, brief = false, history = false) {
    await this.needFile(brief, history);
    const groups = await this.s.tasks.search(query);
    const found = [];
    for (const group of groups) found.push({ list: SEARCH_LIST[group.list], tasks: await this.placed(group.hits.map((hit) => hit.item)) });
    return this.sourced({ query, groups: found });
  }
  /** One task whole: every subtask at every depth, closed ones too, and where it is stored. */
  async task(ref, history = false) {
    await this.needFile(false, history);
    const item2 = await this.itemOfRef(ref);
    return this.sourced({ task: this.whole(item2, await this.s.tasks.placeOf(item2)), stored: await this.stored(item2) });
  }
  async itemOfRef(ref) {
    const text = ref.trim();
    if (!isRef(text)) throw new AgentError("unknownTask", "not a task's ref: take one from an answer of the program");
    const key = this.book.keyOf(text);
    const item2 = key === null ? null : await this.s.tasks.find(key, "");
    if (item2 === null) throw new AgentError("staleTask", "the task is no longer where the ref says: the file or the day changed, read again");
    return item2;
  }
  /**
   * The histories of the stored file's tasks over the saved versions of the last `days` days (60 by default), read once a
   * run for the widest window asked: the versions come from the vault's git, read once (`ConflictFiles.versions`).
   */
  async readHistories(days = HISTORY_DAYS) {
    if (!Number.isInteger(days) || days < 1 || days > MOST_HISTORY_DAYS) throw new AgentError("badArgument", `--days takes a whole number from 1 to ${MOST_HISTORY_DAYS}`);
    const now = this.s.clock.now();
    const disk = await this.s.storedTasks() ?? "";
    if (this.histories !== null && this.histories.days >= days && this.histories.disk === disk) return this.histories;
    const versions = await this.s.conflictFiles.versions(new Date(now.getTime() - days * DAY_MS2), now);
    const source = versions.length === 0 ? { versions: 0, days, none: NO_HISTORY } : { from: localMoment(versions[0].at), to: localMoment(versions[versions.length - 1].at), versions: versions.length, days };
    const byLine = versions.length === 0 ? /* @__PURE__ */ new Map() : this.s.historyRules.histories(versions, { at: now, text: disk });
    this.histories = { days, disk, byLine, source, times: versions.map((v) => v.at) };
    return this.histories;
  }
  /** The task's history on the wire, for a `--history` read: none asked, undefined; no version shows it, null. */
  historyOf(item2) {
    if (!this.withHistory || this.histories === null) return void 0;
    if (this.histories.source.none !== void 0) return null;
    const line = this.s.tasks.storedLine(item2, this.histories.disk)?.line;
    const found = line === void 0 ? void 0 : this.histories.byLine.get(line);
    return found === void 0 ? closedOnly(item2.closedOn) : this.wireHistory(found, item2.closedOn);
  }
  /** An answer of a `--history` read with what the histories were read from. */
  sourced(answer2) {
    return this.withHistory ? { ...answer2, historySource: this.histories.source } : answer2;
  }
  /** A place in the words of a task's own fields: Soon's part by Max's name for it. */
  placed1(place, decideLater2 = false) {
    const part2 = place.kind === "soonNear" || place.kind === "soonFar" ? this.s.tasks.listName(place.kind) : void 0;
    return defined({ place: WIRE_PLACE[place.kind], date: place.kind === "day" ? place.date : void 0, part: part2, decideLater: decideLater2 || void 0 });
  }
  pathStep(stay) {
    return defined({ ...this.placed1(stay.place, stay.decideLater), from: stay.came === null ? wireBetween(stay.from) : wholeDay(stay.came), how: stay.how === "dayCame" || stay.how === "timePassed" ? stay.how : void 0, moved: stay.direction ?? void 0 });
  }
  /** Since when the task is in its present place, the path's last: the whole days from the backup that first shows it there. */
  inPlace(path) {
    const { from, came: came2 } = path[path.length - 1];
    const today = this.s.days.today();
    if (came2 !== null) return { since: wholeDay(came2), days: daysFrom2(came2, today) };
    const by = from.by === null ? today : this.pluginDay(from.by);
    const atLeast = from.after === null || daysFrom2(this.pluginDay(from.after), by) > 1;
    return defined({ since: wireBetween(from), days: daysFrom2(by, today), atLeast: atLeast || void 0 });
  }
  /** The plugin's day of a moment: before the day's start it is still the day before. */
  pluginDay(at) {
    return this.s.days.boundary().dayOf(at);
  }
  /** The history the versions give, its close the day the line says when it says one. */
  wireHistory(history, closedOn) {
    const rolled = history.rolledDays;
    const { path, postponedDays } = history;
    return {
      since: wireBetween(history.since),
      inPlace: this.inPlace(path),
      path: path.slice(-PATH_SHOWN).map((stay) => this.pathStep(stay)),
      ...path.length > PATH_SHOWN && { pathMore: path.length - PATH_SHOWN },
      later: path.filter((stay) => stay.direction === "later").length,
      sooner: path.filter((stay) => stay.direction === "sooner").length,
      postponed: postponedDays.length,
      ...postponedDays.length > 0 && { postponedDays: postponedDays.slice(-ROLLED_SHOWN) },
      changed: wireBetween(history.changed),
      rolled: rolled.length,
      ...rolled.length > 0 && { rolledDays: rolled.slice(-ROLLED_SHOWN) },
      slotPassed: history.slotPassed,
      closed: closedOn === null ? mapNull(history.closed, wireBetween) ?? null : wholeDay(closedOn),
      ...closedOn !== null && { closedOn },
      ...history.firstPlanned !== null && { firstPlanned: history.firstPlanned }
    };
  }
  /**
   * The conflict copies Sync left beside the tasks file, oldest first: each with the saved version it started from, and
   * its own changes, to apply where the file left the task alone, to ask about where the file changed it too.
   */
  async conflicts() {
    await this.needFile();
    const tasksFile = this.s.screenSettings.get().tasksFile;
    const now = await this.s.storedTasks() ?? "";
    const named = (await this.s.conflictFiles.names()).flatMap((file) => this.s.conflictRules.copyNamed(file, tasksFile) ?? []);
    const copies = [];
    for (const copy of [...named].sort((a, b) => a.at.getTime() - b.at.getTime() || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0))) {
      const text = await this.s.conflictFiles.read(copy.file);
      if (text !== null) copies.push(await this.conflictCopy(copy, text, now));
    }
    return { tasksFile, copies };
  }
  /** The `claude://` link opening a new Claude Code dialog in the vault with `prompt` in its composer; `cut` when it was too long. */
  claudeLink(prompt, vault) {
    if (prompt.trim() === "") throw new AgentError("blank", "the prompt is blank: pipe the brief on the standard input");
    const { link: link2, cut } = this.s.promptLink(vault, prompt.trim());
    return { link: link2, ...cut && { cut: true } };
  }
  /** The tasks file is there (`tasksFileMissing` without it), its refs made. */
  ready() {
    return this.needFile();
  }
  /**
   * The key a ref names in the file as it reads now: `unknownTask` for text not of a ref's shape, `staleTask` for a ref of
   * no task of the file (its line, its section or a parent's line changed since the read).
   */
  async keyOfRef(ref) {
    await this.needFile();
    const text = ref.trim();
    if (!isRef(text)) throw new AgentError("unknownTask", `not a task's ref: ${JSON.stringify(ref)}; take one from an answer of the program`);
    const key = this.book.keyOf(text);
    const item2 = key === null ? null : await this.s.tasks.find(key, "");
    if (item2 === null) throw new AgentError("staleTask", "the task is no longer where the ref says: the file or the day changed, read again");
    return item2.key;
  }
  /** The task the key names, whole, as `task` answers it; null when there is none. */
  async taskAt(key) {
    await this.needFile();
    const item2 = await this.s.tasks.find(key, "");
    if (item2 === null) return null;
    return this.whole(item2, await this.s.tasks.placeOf(item2));
  }
  /** The task stored at that line of the text read, whole, as `task` answers it; null when there is none. */
  async taskStored(line) {
    await this.needFile();
    const disk = await this.s.storedTasks();
    if (disk === null) return null;
    const raw = disk.split(/\r?\n/)[line];
    const items = [...(await this.s.tasks.openTasks()).map((t) => t.item), ...(await this.s.tasks.screen(this.s.days.today())).done];
    for (const item2 of [...items.filter((i) => i.key.raw === raw), ...items.filter((i) => i.key.raw !== raw)]) {
      if (this.s.tasks.storedLine(item2, disk)?.line === line) return this.whole(item2, await this.s.tasks.placeOf(item2));
    }
    return null;
  }
  async conflictCopy(copy, text, now) {
    const before = (days) => this.s.conflictFiles.versions(new Date(copy.at.getTime() - days * DAY_MS2), copy.at);
    const base = this.s.conflictRules.baseOf(text, await before(BASE_WINDOW_DAYS)) ?? this.s.conflictRules.baseOf(text, await before(BASE_FAR_DAYS));
    const all2 = this.s.conflictRules.changes(base?.text ?? null, text, now);
    const later = base !== null && all2.some((c) => c.verdict === "ask") ? await this.s.conflictFiles.versions(base.at, this.s.clock.now()) : [];
    const changes = [];
    const changedAt = /* @__PURE__ */ new Map();
    for (const change2 of all2) {
      if (change2.verdict === "ask" && base !== null) {
        const file = this.s.conflictRules.fileChange(change2, base, later);
        if (file.before >= copy.at) continue;
        changedAt.set(change2, file.changedAt);
      }
      changes.push(change2);
    }
    const readers = { base: base === null ? null : this.s.readerOf(base.text, base.at), copy: this.s.readerOf(text, copy.at) };
    const wired = [];
    for (const change2 of changes) {
      const wire = await this.conflictChange(change2, readers);
      wired.push(changedAt.has(change2) ? { ...wire, nowChangedAt: mapNull(changedAt.get(change2), localMoment) ?? null } : wire);
    }
    return {
      file: copy.file,
      device: copy.device,
      at: localMoment(copy.at),
      base: base === null ? null : localMoment(base.at),
      stale: base !== null && this.s.conflictRules.apart(base.text, text) === 0,
      apply: wired.filter((_, i) => changes[i].verdict === "apply"),
      ask: wired.filter((_, i) => changes[i].verdict === "ask")
    };
  }
  async conflictChange(change2, readers) {
    const side = async (reader, task, own) => {
      if (reader === null || task === null) return null;
      const found = own ? await reader.taskAt(task.key) : task.line === null ? null : await reader.taskStored(task.line);
      const wire = found ?? present({ ref: "", title: task.title, status: STATUS2[task.status] });
      return own ? wire : withoutRefs(wire);
    };
    return {
      title: (change2.copy ?? change2.now ?? change2.base).title,
      change: change2.kinds.length === 1 ? change2.kinds[0] : change2.kinds,
      base: await side(readers.base, change2.base, false),
      copy: await side(readers.copy, change2.copy, false),
      now: await side(this, change2.now, true),
      ...change2.lines !== null && { lines: change2.lines }
    };
  }
  /** Where the task is on disk now: its line before the tidy the reads make in memory. */
  async stored(item2) {
    const disk = await this.s.storedTasks();
    const line = disk === null ? null : this.s.tasks.storedLine(item2, disk);
    if (line !== null) return { section: this.s.tasks.listName(line.section), line: line.raw };
    return { section: this.s.tasks.listName(item2.key.section), line: item2.key.raw, pending: true, note: PENDING_NOTE };
  }
  /** The commands, the words, and Max's labels in their order. */
  async help() {
    const page = await this.s.assistant.page();
    const assistantLabels = page.prompts.flatMap(
      (prompt) => prompt.options.flatMap((row) => {
        const means = ASSISTANT_LABEL_MEANING[row.key];
        const chosen = row.choices.find((choice) => choice.value !== null && choice.value === row.value);
        return means === void 0 ? [] : [{ action: prompt.title, option: row.label, label: chosen === void 0 ? null : chosen.title, means }];
      })
    );
    return {
      program: "obsidian-task-calendar: Max's tasks as the Task Calendar screen shows them, read and written through the plugin's own core. Every answer is one JSON object; a failure is { error: { code, message, candidates?, item?, step? } } with exit code 1.",
      commands: HELP_COMMANDS,
      options: HELP_OPTIONS,
      places: HELP_PLACES,
      statuses: HELP_STATUSES,
      labels: this.s.tasks.labelLevels().map((label) => labelTitle(label.name)),
      assistantLabels,
      notes: HELP_NOTES
    };
  }
  /** The day's answer: its list and timeline (none for a past day), its meetings and the calendars' sources. */
  async dayOf(date, node) {
    const side = this.s.days.side(date);
    const relation = this.s.days.relation(date);
    const events = await this.eventsOf(date);
    const head = {
      date,
      weekday: this.s.days.weekday(date),
      relation: relation === "other" ? side : relation,
      dayStart: clockTime(this.s.days.boundary().startHour * 60),
      now: side === "today" ? localMoment(this.s.clock.now()) : void 0
    };
    const meetings2 = { events: this.events(events), calendars: this.calendars(events) };
    const past = side === "past" ? { past: true, note: PAST_NOTE } : {};
    const screen = await this.s.tasks.screen(date, node);
    const list = this.s.tasks.columnView(screen, "day");
    return defined({ ...head, ...past, list: { sections: await this.sections(list.groups) }, timeline: await this.placed(screen.day.slotted, date), ...meetings2 });
  }
  /** A list in its sections; Soon split in its parts, the far one first, each in its sections. */
  async list(list, filter) {
    await this.needFile(filter.brief, filter.history);
    const screen = await this.s.tasks.screen(this.s.days.today(), await this.nodeOf(filter));
    const funnel = this.s.tasks.funnel();
    if (list !== "soon" || !funnel.split) return this.sourced({ list, sections: await this.sections(this.s.tasks.columnView(screen, list).groups) });
    const parts = [];
    for (const part2 of ["soonFar", "soonNear"]) parts.push({ name: funnel.names[part2], sections: await this.sections(this.s.tasks.columnView(screen, part2).groups) });
    return this.sourced({ list, parts });
  }
  async sections(groups) {
    const sections = [];
    for (const group of groups) {
      const tasks = await this.placed(group.items);
      sections.push(group.kind === "decideLater" ? { name: group.title, decideLater: true, tasks } : { name: group.name, tasks });
    }
    return sections;
  }
  async parts(sections, done) {
    const parts = [];
    for (const section of sections) {
      const kind = done ? "done" : section.header ? "subproject" : "own";
      parts.push(defined({ kind, title: section.title, path: section.path, tasks: await this.placed(section.cards.map((card) => card.item)) }));
    }
    return parts;
  }
  /** A task at its place with every subtask at every depth, closed ones too. */
  whole(item2, place) {
    return present({ ...this.wire(item2, place), subtasks: this.subtask(item2, item2.card.step, true, "date" in place ? place.date : void 0).subtasks });
  }
  /** Tasks with where Max sees each (`placeOf`); `ridesOn`, the day whose timeline they are drawn on. */
  async placed(items, ridesOn) {
    const tasks = [];
    for (const item2 of items) tasks.push(this.wire(item2, await this.s.tasks.placeOf(item2), ridesOn));
    return tasks;
  }
  /** A task in the program's words, at its place. */
  wire(item2, place, ridesOn) {
    const date = "date" in place ? place.date : null;
    const step = item2.card.step;
    const { ref, title, text, status, ...own } = this.subtask(item2, step, false, ridesOn ?? date ?? void 0, true);
    const { description: _description, descHash: _descHash, subtasks: _subtasks, ...brief } = own;
    return present({
      ref,
      title,
      text,
      status,
      place: WIRE_PLACE[place.kind],
      date,
      due: cardDue(item2, date)?.date,
      ...this.brief ? brief : own,
      part: mapNull(this.s.tasks.soonPart(item2), (part2) => this.s.tasks.listName(part2)),
      projects: item2.projects.map((project) => project.name),
      nextStep: mapNull(step, (s) => ({ ref: this.book.refOf(s.key), title: s.title, path: pathTo(item2.subtasks, s.id) })),
      meta: this.joined.get(ref),
      history: this.historyOf(item2)
    });
  }
  /**
   * A task's own fields, a subtask's all of them: `step`, the open subtask its card shows; `all`, closed subtasks too;
   * `top`, a task, whose section it names (a subtask stands in its task's).
   */
  subtask(item2, step, all2, ridesOn, top = false) {
    const subs = all2 ? item2.allSubtasks : item2.subtasks;
    return present({
      ref: this.book.refOf(item2.key),
      title: item2.title,
      text: item2.text === item2.title ? void 0 : item2.text,
      status: STATUS2[item2.status],
      closedOn: item2.closedOn,
      time: mapNull(
        item2.slot,
        (slot) => defined({
          start: clockTime(slot.start),
          end: mapNull(slot.end, clockTime),
          startsAt: `${slot.date}T${clockTime(slot.start)}`,
          durationMin: item2.durationMin,
          passed: this.s.tasks.ridesNow(item2, ridesOn ?? slot.date)
        })
      ),
      reminder: mapNull(item2.slot, () => REMINDER[item2.reminder]),
      section: top ? item2.group : null,
      labels: item2.labels.map((label) => labelTitle(label.name)),
      repeat: mapNull(item2.repeat, repeatSentence),
      decideLater: item2.decideLater,
      description: item2.description,
      trace: mapNull(this.s.traceOf(item2.description), (trace) => trace),
      descHash: descHash(item2.description ?? void 0),
      progress: item2.progress,
      collapsed: item2.collapsed,
      subtasks: subs.map((sub) => present({ ...this.subtask(sub, step, all2, ridesOn), next: mapNull(step, (s) => s.id === sub.id) }))
    });
  }
  events(day) {
    const timed = (e) => ({
      title: e.title,
      start: clockTime(e.start.getHours() * 60 + e.start.getMinutes()),
      end: clockTime(e.end.getHours() * 60 + e.end.getMinutes()),
      startsAt: localMoment(e.start),
      endsAt: localMoment(e.end),
      calendar: e.calendar,
      passed: this.s.calendars.isPast(e)
    });
    return { allDay: day.allDay.map((e) => ({ title: e.title, calendar: e.calendar })), timed: day.timed.map(timed) };
  }
  calendars(day) {
    return { alert: day.alert, sources: day.statuses.map((s) => ({ source: s.source, tone: s.tone, words: s.words.sub, ...s.words.time === "" ? {} : { updated: s.words.time } })) };
  }
  /** The day's meetings: in a fresh run nothing is cached, so the files are read now; Google is never asked. */
  async eventsOf(date) {
    const ask = this.s.calendars.events(date, "open");
    return ask.fresh ? ask.fresh() : ask.cached ?? NO_DAY_EVENTS;
  }
  dayNamed(words) {
    const date = this.s.days.dayNamed(words);
    if (date === null) throw new AgentError("badArgument", `not a day: ${JSON.stringify(words)}; give YYYY-MM-DD, today, tomorrow, yesterday, +N or -N`);
    return date;
  }
  async nodeOf(filter) {
    if (filter.project !== void 0 && filter.noProject) throw new AgentError("badArgument", "--project and --no-project together");
    if (filter.noProject) return "none";
    return filter.project === void 0 ? null : this.projectNode(filter.project);
  }
  async projectNode(name) {
    const match = await this.s.tasks.projectNodeNamed(name);
    if (match.node === null) throw new AgentError("unknownProject", `no project named ${JSON.stringify(name)}`, match.candidates);
    return match.node;
  }
  /** The tasks file is there: without it, every command says so (an empty file is no error). */
  async needFile(brief = false, history = false) {
    this.brief = brief;
    this.withHistory = history;
    if (history) await this.readHistories();
    const screen = await this.s.tasks.screen(this.s.days.today());
    if (screen.missing) throw new AgentError("tasksFileMissing", `no tasks file at ${JSON.stringify(this.s.screenSettings.get().tasksFile)} in the vault`);
    const placed2 = await this.s.tasks.openTasks();
    const open = placed2.map((t) => t.item);
    this.book = new RefBook(readTasks([...open, ...screen.done]));
    this.joined = /* @__PURE__ */ new Map();
    const meta2 = await this.metaFile();
    if (meta2 !== null) this.joined = new AgentMeta(meta2, this.s.titleKey).joined(placed2.map(({ item: item2, place }) => this.wire(item2, place)));
  }
  /** The metadata as stored; none without the file, or when it is broken (the next `meta` command sets it aside). */
  async metaFile() {
    try {
      return metaFrom(await this.s.metaText?.() ?? null);
    } catch {
      return null;
    }
  }
};
function backupGaps(times, now, from) {
  const moments = [...times, now];
  const gaps = [];
  for (let i = 1; i < moments.length; i++) {
    const [a, b] = [moments[i - 1], moments[i]];
    if (b.getTime() - a.getTime() <= DAY_MS2 || localDay(b) < from) continue;
    gaps.push(i === moments.length - 1 ? `none since ${localMoment(a)}` : `none from ${localMoment(a)} to ${localMoment(b)}`);
  }
  if (gaps.length === 0) return void 0;
  return `the vault's backups of the tasks file have gaps in the window (${gaps.join("; ")}): what changed in a gap is seen only in one step, so the days of adds, closes and moves there are rough, and a day carried over inside it is not seen`;
}
function wireBetween(between) {
  return { after: mapNull(between.after, localMoment) ?? null, by: mapNull(between.by, localMoment) ?? null };
}
function closedOnly(closedOn) {
  if (closedOn === null) return null;
  return { since: { after: null, by: null }, rolled: 0, slotPassed: 0, closed: wholeDay(closedOn), closedOn };
}
function wholeDay(day) {
  return { after: `${day}T00:00`, by: `${day}T23:59` };
}
function dayEnd(day) {
  return new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), 23, 59);
}
function localDay(at) {
  return localMoment(at).slice(0, 10);
}
function daysFrom2(from, to) {
  const [a, b] = [from, to].map((d) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))));
  return Math.max(0, Math.round((b - a) / DAY_MS2));
}
function withoutRefs(task) {
  const { ref: _ref, nextStep: nextStep2, subtasks, ...rest } = task;
  return present({
    ...rest,
    nextStep: mapNull(nextStep2, ({ ref: _step, ...step }) => step),
    subtasks: subtasks?.map(withoutRefs)
  });
}
function readTasks(items, parents = []) {
  return items.flatMap((item2) => [{ key: item2.key, parents }, ...readTasks(item2.allSubtasks, [...parents, item2.key.raw])]);
}
function pathTo(subtasks, id) {
  for (const sub of subtasks) {
    if (sub.id === id) return [sub.title];
    const below = pathTo(sub.subtasks, id);
    if (below.length > 0) return [sub.title, ...below];
  }
  return [];
}
var HELP_COMMANDS = [
  {
    command: "start [--done]",
    answers: "the opening read of a conversation in one answer, fast (no git): date and now (the plugin's day and the moment), today (as today --brief), all (as all --brief), near: dates (today, tomorrow, the day after) and tasks, every open task dated on one of them or in Today's list, each whole as task <ref> gives it, its full description and every step included (no task call needed before a first reply); memory: Jarvis's files in the vault's Jarvis/ as text, folder (false: no Jarvis/ yet, the first run), profile, now, words (what his own words mean), archive (null when missing), log (the newest file of Jarvis/log/: name and text; null without one), earlierLogs (the other logs of the 14 days before date, newest first); done: null with doneLeftOut saying why (the closed tasks' dates come from git); --done: done as done --since -14 --limit 200 answers it (reads git, about a second or more). Writes nothing"
  },
  { command: "today", answers: "the day as Max sees it at Now–calendar: the day's list in its sections (last, decideLater: true, the tasks put off to this day), the timeline, the day's meetings" },
  { command: "day <date>", answers: "the same for one day; <date>: YYYY-MM-DD, today, tomorrow, yesterday, +N, -N" },
  { command: "week [this | next | <date>] [--days N]", answers: "day for each day: this / next = Monday to Sunday of this / next week (no --days); a date = N days from it (7 by default); nothing = 7 days from today" },
  { command: "soon", answers: "the Soon column in its sections; with Soon split in two (Max's setting), parts instead: This month then This week (their names as Max set them), each in its sections" },
  { command: "inbox", answers: "Inbox in its sections" },
  { command: "backlog", answers: "Backlog in its sections" },
  { command: "all", answers: "every open task exactly once, flat, in funnel order: Inbox, Backlog, Soon, today, then later days by date" },
  { command: "projects", answers: "the whole tree: every project with its path, folder or not, status, attached note" },
  { command: "project <name> [--no-subprojects] [--done]", answers: "the project By project, exactly as the Projects screen orders it: its own tasks, then a part per subproject; in a part Inbox, Backlog, Soon (dated ones among them), Now, file order inside; each task with its place; --done: also its history, the closed tasks" },
  { command: "search <text>", answers: "the plugin's search, Done included, best first" },
  { command: "task <ref> [--history]", answers: "one task whole: description, every subtask at every depth (closed ones too), where it is stored" },
  {
    command: "history <ref> [--days N]",
    answers: "the task's history from the vault's git (its hourly backups of the tasks file), the last N days (60; at most 400): since (when it first appears: the task's AGE, never how long it lies in its present place), inPlace (since when it is in the place it is in now: since, days as whole days, atLeast: true when days is a lower bound: it already lay there in the first backup read, or the backups bounding the move are more than a day apart), path (every place it lay in, oldest first, the last one its place now: place, date for a later day, part for a list of Soon, decideLater: true when it waited there by Decide later, from = when it got there, how: dayCame when its day came and nobody moved it (from is then that day whole), timePassed when the time it had passed undone and it went to its due day or Today by itself, moved: later or sooner against the place before; farther is today, This week, This month, Backlog, and a later day by how far off it is (nearer than a week is sooner than This week, nearer than a month sooner than This month); a repeating task's day moving on to its next occurrence is no move; being carried over on Today is no move; at most the last 12, pathMore counts the rest; a subtask's path is its task's), later and sooner (how many moves of each kind), postponed (times it was put off; postponedDays, the last 10), changed (its last change of status, place, day, title or steps), rolled (how many days it stood open on the day's list and was carried over to the next; rolledDays, the last 10), slotPassed (times a time it had passed undone), closed (when it was done or Won't do; null while open; the day its line says, closedOn, whole when it says one), firstPlanned (the first day it was planned for). A moment is { after, by }: between two saved versions; after null: already so in the first version read (at least since by); by null: only in the file as it stands, after the last backup. source: the versions read; history null with note when the vault keeps no history or no version shows the task"
  },
  { command: "done [--since <day>] [--limit N] [--days N]", answers: "the closed tasks of Done with when each was closed (closed, since as history gives them; closedOn, the day its line says, before git), newest first, at most N (20), closed on or after <day> (YYYY-MM-DD, yesterday, -N); unknown: how many closed with no day on the line before the history read begins (left out)" },
  {
    command: "review [--days N]",
    answers: "a look back over the last N days up to today (7), from the vault's git, counted the same way every time: window (from, to, days); closed: done and wontDo counts, byProject and byLabel ({ name, done, wontDo }, most first), tasks (newest first, closedOn), unknownDay (closed with no known day, not counted); added: count, from (where each first appeared: inbox, today = straight onto the day's list, thisWeek, thisMonth, soon, backlog), stillOpen, closed, tasks (addedOn, from); moves: carried (days tasks stood open on the day's list and went on to the next) and postponed (a day moved later, a later list: This week to This month to Backlog, or taken off the day's list), tasks most moves first, each with carried, postponed, movesEver (over the whole history read); stuck: open tasks of This week / This month (or Soon) not moved (status, place or day, title, steps; labels, projects and headings inside a list don't count) since before the window, longest first: list, unchangedSince, unchangedDays (atLeast: no move in the history read); drifting: open tasks moved to later twice or more over the whole history read (not only the window), most first: later, lists (how many of those moves were to a farther list, not to a later day), where it is now (place, date, part), inPlace and path as history gives them; raised: tasks moved to sooner in the window (out of Backlog, This month to This week, onto a day), newest first: from, to, on. Lists are cut, more counts the rest; note: a stretch of more than a day in the window without a backup. Writes nothing"
  },
  {
    command: "conflicts",
    answers: "the conflict copies Obsidian Sync left beside the tasks file, oldest first: each with its device and time (at), the saved version it started from (base, null without a history), stale when it changed nothing since; apply: its changes to tasks the file left alone since the base, ask: its changes to tasks the file changed too, or every difference when base is null; each change with the task's title, what changed (added, removed, done, reopened, moved, edited, subtasks), the task in base, copy and now (the tasks file) as task answers it or null, and the copy's lines"
  },
  { command: "add <text…> [--to <place>] [--section <name>] [--under <ref>] [--time HH:MM[-HH:MM]] [--project <name>]… [--label <name>]… [--note <markdown>]", answers: "a new task where the quick entry puts it: the end of Inbox by default, of a section with --section; --under: the last subtask of a task; --time: on the timeline of --to's day (today when left out); the text is only text: a field's mark in it (a project, a label tag, a date, a time, a repeat, the fold mark, a leading checkbox) is refused, naming the option to use; --note takes no checkbox line" },
  { command: "rename <ref> <text…>", answers: "the title as typed, labels kept; give text (the title with its links whole) to keep a link" },
  { command: "first-step <ref> <text…>", answers: "a new first subtask; the task folds to show it" },
  { command: "subtasks <ref> <text> [<text>…]", answers: "new last subtasks in order, each argument one; a folded task stays folded" },
  { command: "fold <ref> / unfold <ref>", answers: "the card shows its next step / all its subtasks" },
  { command: "move <ref> <place> [--section <name>]", answers: "a list (inbox, backlog, soon, soon-far, soon-near, a Soon part's name): there as it is, never a task on a time (time <ref> none first); a day: due that day, no time; --section: into that section's end" },
  { command: "time <ref> HH:MM[-HH:MM] [--day <day>] / time <ref> none", answers: "on the timeline (the task's own day, else today; a time before dayStart is that day's night, after midnight) / off it, its date kept" },
  { command: "undate <ref>", answers: "the due date goes (not today's)" },
  { command: "status <ref> open|in-progress|done|wont-do", answers: "the status of exactly that task (a folded task's step: its nextStep.ref); a repeat's done writes its next copy" },
  { command: "section <ref> <name>|none [--new]", answers: "into a section of its own list, or out of every one; a name the list lacks only with --new, which takes the section of that name in any case when there is one" },
  { command: "label <ref> <name> [--off]", answers: "the label on / off" },
  { command: "assign <ref> <project> [--off] [--new] / assign <ref> none", answers: "a project added / taken off / made and given / every one taken off" },
  { command: "describe <ref> <markdown> --desc <hash>", answers: "the task's own description lines replaced (the work trace and Контекст lines kept); --desc: its descHash as last read" },
  { command: "note <ref> <text…> [--desc <hash>]", answers: "one point added after the task's own description lines; a text of several lines (a block of code) stays one point with its lines as typed, blank ones left out" },
  { command: "context <ref> <text…> [--desc <hash>]", answers: "a Контекст line, last" },
  { command: "trace <ref> [--dialog <link>] [--result <note>] [--stopped <text> --desc <hash>]", answers: "the work trace of work-on-task-with-agent: a dialog link, a result note, where the work stopped" },
  {
    command: "nest <ref> <parent-ref> [--before <step-ref>]",
    answers: "the task, with its subtasks and description, becomes a step of the parent: last, or right before one of the parent's steps (--before); the screen's drag into a card, its check and its write. The core takes the task's own projects off its line (a step's projects are its task's: give a result task its project on add) and opens a folded parent (fold it after, in the same pack, to keep it folded); its date stays on its line. A step put under its own task again is a reorder. Refused (notAllowed) where the screen refuses: under itself or its own step, a closed task, a task on a time (time <ref> none first), a parent in Inbox or Backlog for a dated task, a closed parent. The answer carries the parent after it (parent) and effects: projectsRemoved, parentUnfolded, repeatRemoved (a step has no repeat of its own)"
  },
  {
    command: "lift <step-ref> <place> [--section <name>]",
    answers: "a step taken out of its task to a list or a day (<place> as move), at the end of the part without a section or of --section: the screen's drag of a step out of a card; it keeps its subtasks and description and takes its task's projects; refused (notAllowed) for a task (move it), a closed or timed step, or a list the screen refuses (Inbox and Backlog take only a step of a task in Inbox, Backlog or undated Soon)"
  },
  {
    command: "repeat <ref> <rule> / repeat <ref> none",
    answers: "the task menu's Repeat page: the task repeats by the rule (set or replaced), or no more; only a whole task repeats: on a step the rule is written to the task it belongs to, which the answer is then about (before, after, effects.wholeTask its title); a closed task doesn't repeat (notAllowed). The rule in the product's words: every day, every 3 days, every week, every week on Mon, Wed, every 2 weeks on Mon, Fri, every month, every month on the 5th, every 2 months on the 5th, every 3 days when done (after done: counted from the day it is done), daily, weekly, monthly, or as a task's repeat is answered (On the 5th, Every 3 weeks after done); a week or a month without its days takes the task's day's. The core anchors it at the task's day and dates an undated task to its first day. In a pack: { do: repeat, task, rule }, rule null to take it off. The answer's after.repeat says the rule; anything else is badArgument listing the forms"
  },
  {
    command: "decide-later <ref> [<day>]",
    answers: "the task menu's Decide later: a task Max can't decide about now is put off, out of sight until its day, then stands in that day's Decide later section, last. Without a day the core picks it: about 3 days away, then 7, then 14 (from the task's last interval), a little chance in each run, so a dry run's day is not the real run's; <day>: tomorrow or later, that very day. The whole task goes, a step named or not (effects.wholeTask); its time and section are left. Any move, time, section or date set ends it. Refused (notAllowed): a closed or a repeating task. In a pack: { do: decide-later, task, to? }"
  },
  { command: "apply <file | -> [--skip-stale]", answers: "a pack: { steps: [ { do, task?, item?, as?, …the command's options by name } ] }, all written at once or not at all, one undo step; --skip-stale leaves out the items whose task changed since the read" },
  { command: "undo <pack>", answers: "takes back that pack (the id a write answered), whatever came since kept; undoConflict when its lines changed since: nothing written" },
  { command: "journal [--limit N]", answers: "the last packs the program wrote, newest first: id, time, what each item did, undone" },
  { command: "meta sync [--limit N]", answers: "Jarvis's metadata brought up to the open tasks (Jarvis/meta.json): new titles registered (seen today), entries of titles no open task has removed; the tasks whose estimates are missing or stale (set for another step), at most N (15), in all's order; duplicates: titles two open tasks share, which get none" },
  {
    command: "meta set <ref> [--minutes N|unknown] [--energy low|medium|high|unknown] [--place home|computer|phone|city|anywhere|unknown] [--who max|agent|unknown] [--by max|jarvis] / meta set -",
    answers: "the next step's estimates on an open task, only the fields given (- reads a JSON list [{ task, minutes?, energy?, place?, who?, by? }], one save); unknown (null in the list) records that the field is not known: reads list it under meta.unknown, and meta sync no longer lists the task as missing for it. --by: who gave the values, jarvis (a guess, by default) or max (his word); a guess never replaces a value Max gave while it is fresh (not stale): the answer names those fields under kept; reads list Max's fields under meta.byMax"
  },
  { command: "meta clear <ref>", answers: "the task's estimates gone, seen kept" },
  { command: "claude-link", answers: "{ link, cut? }: the claude:// link that opens a new Claude Code dialog in this vault with the prompt read from the standard input; cut when the prompt was over the link's limit (shorten it and ask again)" },
  { command: "help", answers: "this" }
];
var HELP_OPTIONS = [
  { option: "--vault <path>", means: "the vault; by default the one the program sits in, else ~/Obsidian; the tasks file and calendars are found from the plugin's settings there" },
  { option: "--project <name>", means: "on today, day, week, soon, inbox, backlog, all: the screen's project filter, subprojects included; an unknown name is unknownProject with the closest names" },
  { option: "--no-subprojects", means: "with --project or project: the project's own tasks alone" },
  { option: "--no-project", means: "the panel's No project: the tasks without a project" },
  { option: "--brief", means: "on today, day, week, soon, inbox, backlog, all, project, search: each task without description and subtasks (labels, nextStep, progress, trace and meta stay)" },
  { option: "--history", means: "on every read that lists tasks (today, day, week, soon, inbox, backlog, all, project, search, task): each task with its history (history <ref> says what it holds) and the answer with historySource (none: why there is no history; a task no saved version shows has no history field); it reads the vault's git, so ask it only when the age, the time in a place, the path or the carrying over matters" },
  { option: "--dry-run", means: "on every write, apply and undo: answers what it would write, writes nothing" },
  { option: "--pretty", means: "indented JSON" }
];
var HELP_PLACES = [
  { place: "inbox", means: "Inbox" },
  { place: "backlog", means: "Backlog" },
  { place: "soon", means: "the Soon column: tasks without a date; with Soon split, the task's part names which of the two columns" },
  { place: "today", means: "today's list or timeline (the screen's header says Today)" },
  { place: "day", means: "a later day, given in date: Max sees the task only in that day's column, never in Soon; say «на четверг», not «в Soon»" },
  { place: "done", means: "Done" }
];
var HELP_STATUSES = [
  { status: "open", means: "to do" },
  { status: "inProgress", means: "in progress" },
  { status: "done", means: "done" },
  { status: "wontDo", means: "given up (Won't do)" }
];
var HELP_NOTES = [
  "date is the day the task stands on: its slot's day, else today for Now, else its due date; due is its due date, only when it differs. A date is a plan, not a deadline: nothing is overdue.",
  "A task with a due date and a slot on another day shows on both days, as the screen shows it: in the due day's list and on the slot day's timeline (date is the slot's day in both), so week lists it twice.",
  "time.startsAt is the full moment: a day runs from dayStart to dayStart next morning, so a slot after midnight belongs to the night before. time.passed: the task rides the now line (an open task of today whose start has passed).",
  "decideLater on a task: Max put the decision about it off, the last interval in days; it waits for its day and is seen there in the section Decide later. The days it waits or stands there are not carried or postponed in the history and the review.",
  "A folded task (collapsed) shows its nextStep on its card and its timeline block, the task's own title small above it; Done closes the step. subtasks lists the open subtasks, the step marked next.",
  "With Soon split in two, every task lying in Soon has part: This month (later, the left column) or This week (sooner, the right one), a dated one too; a task the plugin dates into Soon goes to This week unless it is in This month.",
  "A ref names a task by its line, its section and its parents' lines: it survives other tasks' changes and goes stale when its own task (or a parent) changed: read again.",
  "Never parse or edit the tasks file: read and write by the program. A write answers pack (the id undo takes), and for each step what changed with the task before and after (after carries the fresh ref).",
  "In a pack, each step finds its task by the step before: one task may be named in any number of steps; @name names a task an earlier add made (as).",
  "Every write writes today's tidy too (tidied), as the plugin does.",
  "How long a task has been around, since when it lies where it lies and where it lay before, how often it was carried over and when it was closed: the tasks file keeps only the close's day (closedOn, written by the plugin since 0.4.247; none on older lines) and nothing else (no creation date, the day's tidy moves a past date to today); history, done and --history read them from the vault's git (its hourly backups), bounded by two backups, never guessed. history.since is the task's age; how long it has been in Backlog (or any place) is history.inPlace, and where it came from is history.path: never say the age as the time in a place. Without a git history they answer null and say so; a title rewritten by hand while the task moved starts a new history. meta.seen is only the day meta sync first registered the title: never an age."
];

// core/application/ScreenSettingsImpl.ts
function screenSettingsOf(settings) {
  return {
    longPressMs: settings.longPressMs,
    scrollToHour: settings.scrollToHour,
    tasksFile: settings.tasksFile,
    sections: settings.sections,
    ungrouped: settings.groups.ungrouped,
    labels: settings.labels,
    labelPaint: settings.labelPaint,
    cardHeight: settings.cardHeight,
    cardGap: settings.cardGap,
    zoomLevels: settings.zoomLevels
  };
}
var ScreenSettingsImpl = class {
  constructor(store) {
    this.store = store;
    this.source = null;
    this.shown = null;
  }
  get() {
    const settings = this.store.get();
    if (settings !== this.source || !this.shown) {
      this.source = settings;
      this.shown = screenSettingsOf(settings);
    }
    return this.shown;
  }
  onChange(listener) {
    return this.store.onChange(listener);
  }
};

// core/application/ports.ts
var systemClock = { now: () => /* @__PURE__ */ new Date() };
var systemRandom = { next: () => Math.random() };
var NO_PROJECTS = { list: () => [], onChange: () => () => void 0 };
function memoryProjectsScreen(start3 = {}) {
  let state = start3;
  return { get: () => state, set: (next) => state = next };
}

// core/application/syncConflicts.ts
var COPY_NAME = / \(Conflicted copy (.+?) +(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})\)\.md$/;
var ASPECTS = ["status", "place", "text", "labels", "projects", "repeat", "decideLater", "reminder", "collapsed", "nested"];
var SyncConflicts = class {
  constructor(rules) {
    this.rules = rules;
    this.read = /* @__PURE__ */ new Map();
    /** The tasks a change was made of, by the change. */
    this.made = /* @__PURE__ */ new WeakMap();
    this.lineCount = (unit) => this.lines.get(unit) ?? 0;
    this.lines = /* @__PURE__ */ new WeakMap();
  }
  copyNamed(file, tasksFile) {
    const base = tasksFile.slice(tasksFile.lastIndexOf("/") + 1).replace(/\.md$/, "");
    if (!file.startsWith(base)) return null;
    const m = COPY_NAME.exec(file.slice(base.length));
    if (m === null || m.index !== 0) return null;
    const [, device, y, mo, d, h, mi] = m;
    return { file, device: device.trim(), at: new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi)) };
  }
  apart(a, b) {
    const one3 = this.units(a);
    const two = this.units(b);
    const pairs = pair(one3, two);
    const unlike = [...pairs].filter(([x, y]) => x.whole !== y.whole).length;
    return one3.length - pairs.size + (two.length - pairs.size) + unlike;
  }
  baseOf(copy, versions) {
    let best = null;
    let fewest = Number.POSITIVE_INFINITY;
    for (const version of versions) {
      const apart2 = this.apart(version.text, copy);
      if (apart2 <= fewest) [best, fewest] = [version, apart2];
    }
    return best;
  }
  changes(base, copy, now) {
    const c = this.units(copy);
    const n = this.units(now);
    return base === null ? this.unbased(c, n) : this.based(this.units(base), c, n);
  }
  /** Each task the copy changed from the base, and each it added: to apply where the file left it as the base had it. */
  based(b, c, n) {
    const bc = pair(b, c);
    const bn = pair(b, n);
    const cn = pair(c, n);
    const changes = [];
    for (const was of b) {
      const copy = bc.get(was) ?? null;
      if (copy?.whole === was.whole) continue;
      const now = closer(copy ?? was, bn.get(was) ?? null, copy === null ? null : cn.get(copy) ?? null);
      if (now === null ? copy === null : copy !== null && has(now, was, copy)) continue;
      changes.push(this.change(now?.whole === was.whole ? "apply" : "ask", was, copy, now));
    }
    const based = new Set(bc.values());
    for (const copy of c) {
      if (based.has(copy)) continue;
      const now = sameTask2(copy, cn.get(copy) ?? null);
      if (now !== null && (now.whole === copy.whole || now.name === copy.name && now.aspects.status === copy.aspects.status)) continue;
      changes.push(this.change(now === null ? "apply" : "ask", null, copy, now));
    }
    return changes;
  }
  /** Every difference of the copy from the file, all to ask: whose change it is can't be told. */
  unbased(c, n) {
    const cn = pair(c, n);
    const changes = [];
    for (const copy of c) {
      const now = cn.get(copy) ?? null;
      if (now?.whole !== copy.whole) changes.push({ ...change("ask", now, copy, now, this.lineCount), base: null });
    }
    const paired = new Set(cn.values());
    for (const now of n) if (!paired.has(now)) changes.push({ ...change("ask", now, null, now, this.lineCount), base: null });
    return changes;
  }
  fileChange(change2, base, later) {
    const made = this.made.get(change2);
    const baseUnits = this.units(base.text);
    const asNow = (version) => {
      const units = this.units(version.text);
      if (made?.now) return units.some((u) => u.whole === made.now.whole);
      return made?.base ? !pair(baseUnits, units).has(made.base) : false;
    };
    const versions = [...later].filter((v) => v.at > base.at).sort((a, b) => a.at.getTime() - b.at.getTime());
    for (let i = versions.length - 1; i >= 0; i--) {
      if (!asNow(versions[i])) return { before: versions[i].at, changedAt: versions[i + 1]?.at ?? null };
    }
    return { before: base.at, changedAt: versions[0]?.at ?? null };
  }
  change(verdict, base, copy, now) {
    const made = change(verdict, base, copy, now, this.lineCount);
    this.made.set(made, { base, now });
    return made;
  }
  units(text) {
    const known = this.read.get(text);
    if (known) return known;
    const today = this.rules.today();
    const units = this.rules.read(text).doc.allTasks().map((entry) => unitOf2(entry, today));
    const count = text.split("\n").length;
    for (const unit of units) this.lines.set(unit, count);
    this.read.set(text, units);
    return units;
  }
};
function unitOf2(entry, today) {
  const { task } = entry;
  const lines = [entry.raw, ...task.children];
  const aspects = {
    status: task.statusChar,
    place: JSON.stringify([entry.section, entry.group, ...when(task, today)]),
    text: task.text,
    labels: JSON.stringify(task.labels),
    projects: JSON.stringify(task.projects),
    repeat: task.repeat?.format() ?? "",
    decideLater: String(task.decideLater ?? ""),
    reminder: task.reminder,
    collapsed: String(task.collapsed),
    nested: JSON.stringify(task.children)
  };
  return { entry, name: task.text, whole: JSON.stringify(ASPECTS.map((k) => aspects[k])), aspects, lines, today };
}
function when(task, today) {
  const due = task.dueDate !== null && task.dueDate < today ? today : task.dueDate;
  const slot = task.slot !== null && task.slot.date < today ? null : task.slot;
  return [due, slot];
}
function pair(one3, two) {
  const pairs = /* @__PURE__ */ new Map();
  const taken2 = /* @__PURE__ */ new Set();
  const by = (key) => {
    const waiting = /* @__PURE__ */ new Map();
    for (const u of two) if (!taken2.has(u)) waiting.set(key(u), [...waiting.get(key(u)) ?? [], u]);
    for (const u of one3) {
      if (pairs.has(u)) continue;
      const all2 = waiting.get(key(u)) ?? [];
      const candidates = all2.filter((c) => !passedCopy(u, c) && !passedCopy(c, u));
      if (candidates.length === 0) continue;
      const match = candidates.reduce((best, c) => kinship(u, c) > kinship(u, best) ? c : best);
      all2.splice(all2.indexOf(match), 1);
      pairs.set(u, match);
      taken2.add(match);
    }
  };
  by((u) => u.whole);
  by((u) => u.name);
  const free = (b, a) => !pairs.has(one3[b]) && !taken2.has(two[a]);
  for (const [b, a] of matchLines(
    one3.map((u) => u.entry.raw),
    two.map((u) => u.entry.raw),
    free
  )) {
    if (free(b, a)) {
      pairs.set(one3[b], two[a]);
      taken2.add(two[a]);
    }
  }
  return pairs;
}
function passedCopy(repeating, other) {
  const a = repeating.entry.task;
  const b = other.entry.task;
  return a.repeat !== null && isOpen(a.status) && !isOpen(b.status) && b.repeat === null;
}
function kinship(a, b) {
  const open = isOpen(a.entry.task.status) === isOpen(b.entry.task.status) ? 2 : 0;
  return open + (a.entry.section === b.entry.section ? 1 : 0);
}
function closer(to, fromBase, fromCopy) {
  if (fromBase === null || fromCopy === null) return fromBase ?? fromCopy;
  return kinship(to, fromCopy) > kinship(to, fromBase) ? fromCopy : fromBase;
}
function sameTask2(copy, now) {
  if (now === null || now.name === copy.name) return now;
  const [a, b] = [copy.name.toLowerCase(), now.name.toLowerCase()];
  if (a.startsWith(b) || b.startsWith(a)) return now;
  const words = new Set(wordsOf(a));
  return wordsOf(b).some((word) => words.has(word)) ? now : null;
}
function wordsOf(title) {
  return title.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2);
}
function has(now, was, copy) {
  return ASPECTS.every((k) => was.aspects[k] === copy.aspects[k] || now.aspects[k] === copy.aspects[k]);
}
function change(verdict, base, copy, now, lineCount) {
  const side = (unit) => sideOf(unit, lineCount);
  return { verdict, kinds: kindsOf(base, copy), base: side(base), copy: side(copy), now: side(now), lines: copy?.lines ?? null };
}
function sideOf(unit, lineCount) {
  if (unit === null) return null;
  const { entry } = unit;
  const tag = Number(entry.id.slice(1));
  const line = Number.isInteger(tag) && tag < lineCount(unit) ? tag : null;
  return { key: { section: entry.section, index: entry.index, path: [], raw: entry.raw }, line, title: plainText(entry.task.text), status: entry.task.status };
}
function kindsOf(from, to) {
  if (from === null) return ["added"];
  if (to === null) return ["removed"];
  const a = from.entry.task;
  const b = to.entry.task;
  const kinds = [];
  if (isOpen(a.status) && !isOpen(b.status)) kinds.push("done");
  if (!isOpen(a.status) && isOpen(b.status)) kinds.push("reopened");
  if (moved2(from, to)) kinds.push("moved");
  if (edited(a, b)) kinds.push("edited");
  if (!same(a.children, b.children)) kinds.push("subtasks");
  return kinds.length > 0 ? kinds : ["edited"];
}
function moved2(from, to) {
  const a = from.entry;
  const b = to.entry;
  const [dueA, slotA] = when(a.task, from.today);
  const [dueB, slotB] = when(b.task, to.today);
  const dated = dueA !== dueB || slotA?.date !== slotB?.date || slotA?.start !== slotB?.start || slotA?.end !== slotB?.end;
  const placed2 = a.section !== "done" && b.section !== "done" && (a.section !== b.section || a.group !== b.group);
  return dated || placed2 || isOpen(a.task.status) && isOpen(b.task.status) && a.task.decideLater !== b.task.decideLater;
}
function edited(a, b) {
  const status = isOpen(a.status) === isOpen(b.status) && a.status !== b.status;
  return status || a.text !== b.text || !same(a.labels, b.labels) || !same(a.projects, b.projects) || (a.repeat?.format() ?? null) !== (b.repeat?.format() ?? null) || a.reminder !== b.reminder || a.collapsed !== b.collapsed;
}
function same(a, b) {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

// core/application/taskHistory.ts
var TaskHistories = class {
  constructor(rules) {
    this.rules = rules;
  }
  histories(versions, now) {
    const { settings, boundary } = this.rules.moment();
    const all2 = [...versions.map((v) => ({ ...v, saved: true })), { ...now, saved: false }];
    let units = [];
    let doc = parseText("", settings);
    let lives = [];
    let text = null;
    let at = null;
    for (const version of all2) {
      const day = boundary.dayOf(version.at);
      const same3 = version.text === text;
      if (!same3) doc = parseText(version.text, settings);
      const next = same3 ? units : flatten(doc.allTasks()).map((entry) => unitOf2(entry, day));
      const paired = same3 || text === null ? null : outlinePaired(units, text, next, version.text, pair(units, next));
      const byUnit = new Map(units.map((u, i) => [u, lives[i]]));
      const from = new Map([...paired ?? []].map(([one3, two]) => [two, one3]));
      const nextLives = next.map((unit, i) => {
        if (same3) return lives[i];
        const before = from.get(unit);
        const since = { after: at, by: version.saved ? version.at : null };
        return (before && byUnit.get(before)) ?? { since, closed: null, slotPassed: 0, firstPlanned: null, onToday: /* @__PURE__ */ new Set(), lastOpen: null, postponedDays: [], changed: since, first: null, last: null, path: [] };
      });
      next.forEach((unit, i) => {
        const whole2 = wholeTaskOf(doc, unit.entry);
        const planned = whole2.task.dueDate ?? (whole2.task.slot === null ? null : boundary.dayOfSlot(whole2.task.slot));
        const place = seenOn(placeOfTask(whole2.section, whole2.task, isOpen(whole2.task.status), day, boundary), whole2.task.dueDate, planned, day);
        live(nextLives[i], stateOf(unit, isPutOff(doc, unit.entry), place, whole2.task.repeat !== null, version, day, boundary.dayOfSlot.bind(boundary)), at);
      });
      units = next;
      lives = nextLives;
      text = version.text;
      at = version.saved ? version.at : at;
    }
    const today = boundary.dayOf(now.at);
    const histories = /* @__PURE__ */ new Map();
    const wholes = new Map(units.flatMap((u, i) => u.entry.path.length === 0 ? [[`${u.entry.section}:${u.entry.index}`, lives[i]]] : []));
    units.forEach((unit, i) => {
      const line = Number(unit.entry.id.slice(1));
      const life = lives[i];
      const rolledDays = [...life.onToday].filter((d) => d < today && life.lastOpen !== null && d < life.lastOpen).sort();
      histories.set(line, {
        since: life.since,
        rolledDays,
        slotPassed: life.slotPassed,
        closed: life.last?.open === false ? life.closed : null,
        firstPlanned: life.firstPlanned,
        firstPlace: life.since.after === null || life.first === null ? null : life.first.today ? "today" : life.first.section,
        postponedDays: life.postponedDays,
        changed: life.changed,
        path: (wholes.get(`${unit.entry.section}:${unit.entry.index}`) ?? life).path
      });
    });
    return histories;
  }
};
function outlinePaired(one3, oneText, two, twoText, pairs) {
  const taken2 = new Set(pairs.values());
  const a = outline(one3, oneText);
  const b = outline(two, twoText);
  const free = (x, y) => {
    const u = a[x].unit;
    const v = b[y].unit;
    return u === null ? v === null : v !== null && !pairs.has(u) && !taken2.has(v);
  };
  const all2 = new Map(pairs);
  for (const [x, y] of matchLines(
    a.map((l) => l.raw),
    b.map((l) => l.raw),
    free
  )) {
    const u = a[x].unit;
    const v = b[y].unit;
    if (u !== null && v !== null && free(x, y)) {
      all2.set(u, v);
      taken2.add(v);
    }
  }
  return all2;
}
function outline(units, text) {
  const byLine = new Map(units.map((u) => [Number(u.entry.id.slice(1)), u]));
  return text.split(/\r?\n/).flatMap((raw, line) => {
    const unit = byLine.get(line);
    if (unit !== void 0) return [{ raw, unit }];
    return raw.startsWith("#") ? [{ raw, unit: null }] : [];
  });
}
function isPutOff(doc, entry) {
  const whole2 = wholeTaskOf(doc, entry);
  return whole2.task.decideLater !== null && keepsDecideLater(whole2);
}
function stateOf(unit, putOff2, place, repeats, version, day, dayOfSlot) {
  const { task, section } = unit.entry;
  const open = isOpen(task.status);
  const slotDay = task.slot === null ? null : dayOfSlot(task.slot);
  const today = open && (section === "now" || task.dueDate !== null && task.dueDate <= day || slotDay !== null && slotDay <= day);
  return { at: version.at, saved: version.saved, day, open, due: task.dueDate, slot: task.slot, today, putOff: putOff2, section, place, repeats, look: JSON.stringify([unit.aspects.status, task.dueDate !== null && task.dueDate < day ? day : task.dueDate, slotDay !== null && slotDay < day ? null : task.slot, unit.aspects.text, unit.aspects.nested, unit.aspects.decideLater]) };
}
function live(life, state, before) {
  const last = life.last;
  life.first ??= state;
  if (last !== null && moved3(last, state)) life.changed = { after: before, by: state.saved ? state.at : null };
  if (last !== null && last.open && state.open && postponed(last, state)) life.postponedDays.push(state.day);
  const by = state.saved ? state.at : null;
  if (last !== null && last.open && !state.open) life.closed = { after: last.at, by };
  if (last === null && !state.open) life.closed = { after: life.since.after, by };
  if (state.open) life.closed = null;
  if (last !== null && last.open && state.open && last.slot !== null && state.slot === null && slotDayBefore(last, state.day)) life.slotPassed++;
  if (!state.putOff) life.firstPlanned ??= state.due ?? state.slot?.date ?? null;
  if (last !== null && !last.putOff && state.putOff) life.onToday.delete(state.day);
  if (state.today && !state.putOff) life.onToday.add(state.day);
  if (state.open) life.lastOpen = state.day;
  life.last = state;
  const stay = life.path[life.path.length - 1];
  if (stay === void 0) life.path.push({ place: state.place, decideLater: state.putOff, from: life.since, how: "first", direction: null, came: null });
  else if (samePlace3(stay, state)) life.path[life.path.length - 1] = { ...stay, place: state.place };
  else {
    const came2 = stay.place.kind === "day" && state.place.kind === "today" && stay.place.date <= state.day && stay.decideLater === state.putOff ? stay.place.date : null;
    const passed = came2 === null && last !== null && slotDayBefore(last, state.day) && last.due === state.due && last.section === state.section;
    const direction = came2 !== null || passed || stay.decideLater || state.putOff ? null : directionOf(stay.place, state.place, state.day);
    life.path.push({ place: state.place, decideLater: state.putOff, from: { after: before, by }, how: came2 !== null ? "dayCame" : passed ? "timePassed" : "moved", direction, came: came2 });
  }
}
function seenOn(place, due, planned, day) {
  const seen = (place.kind === "inbox" || place.kind === "backlog") && planned !== null ? { kind: "day", date: planned } : place;
  if (seen.kind !== "day" || seen.date > day) return seen;
  return due !== null && due > day ? { kind: "day", date: due } : { kind: "today", date: day };
}
function samePlace3(stay, state) {
  if (stay.decideLater !== state.putOff) return false;
  const [was, is] = [stay.place, state.place];
  if (state.repeats && DAYS.has(was.kind) && DAYS.has(is.kind)) return true;
  if (was.kind === "day" && is.kind === "day") return was.date === is.date;
  if (was.kind === is.kind) return true;
  return isSoon(was.kind) && isSoon(is.kind) && (was.kind === "soon" || is.kind === "soon");
}
var DAYS = /* @__PURE__ */ new Set(["today", "day"]);
var WEEK_OFF = 7;
var MONTH_OFF = 30;
function farOf(place, day) {
  if (place.kind === "today") return 0;
  if (place.kind === "day") return Math.max(1, daysBetween(day, place.date));
  if (place.kind === "soonNear") return WEEK_OFF;
  if (place.kind === "soon" || place.kind === "soonFar") return MONTH_OFF;
  return place.kind === "backlog" ? Number.POSITIVE_INFINITY : null;
}
function directionOf(was, is, day) {
  const [from, to] = [farOf(was, day), farOf(is, day)];
  if (from === null || to === null || from === to) return null;
  return to > from ? "later" : "sooner";
}
function slotDayBefore(last, day) {
  return last.slot !== null && last.slot.date < day;
}
function postponed(last, state) {
  if (state.putOff) return false;
  const from = LATER[last.section];
  const to = LATER[state.section];
  if (from !== void 0 && to !== void 0 && to > from) return true;
  if (state.repeats) return false;
  const was = last.due ?? last.slot?.date ?? null;
  const is = state.due ?? state.slot?.date ?? null;
  if (was !== null && is !== null && is > was && is > state.day) return true;
  return last.today && !state.today && state.section !== "done";
}
var LATER = { now: 0, soonNear: 1, soon: 2, soonFar: 2, backlog: 3 };
function moved3(last, state) {
  if (last.look !== state.look) return true;
  if (last.section === state.section) return false;
  return !(isSoon(last.section) && isSoon(state.section) && (last.section === "soon" || state.section === "soon"));
}

// core/application/agentDrops.ts
var AGENT_DROPS = {
  nestRefusal(item2, parent) {
    if (parent.id === item2.id || holds2(item2, parent.id)) return "inside";
    return carried(item2);
  },
  liftRefusal(item2) {
    if (!item2.isSubtask) return "notStep";
    return carried(item2);
  },
  timeRefusal: (item2) => item2.isSubtask && !item2.open ? "closed" : null,
  topLevel: (item2) => !item2.isSubtask,
  openStepTitles: (tasks) => tasks.flatMap((task) => stepTitles(task.allSubtasks)),
  nestEffects(item2, parent) {
    const own = item2.isSubtask ? [] : item2.projects.map((project) => project.name);
    const effects = { ...own.length > 0 && { projectsRemoved: own }, ...parent.collapsed && { parentUnfolded: true }, ...item2.repeat !== null && { repeatRemoved: true } };
    return Object.keys(effects).length > 0 ? effects : void 0;
  }
};
function carried(item2) {
  if (!item2.open) return "closed";
  return item2.slot !== null ? "timed" : null;
}
function stepTitles(items) {
  return items.flatMap((item2) => [...item2.open ? [item2.title] : [], ...stepTitles(item2.allSubtasks)]);
}
function holds2(item2, id) {
  return item2.allSubtasks.some((sub) => sub.id === id || holds2(sub, id));
}

// core/domain/EntryTags.ts
var MARK = 57344;
var FIRST = 57345;
var EntryTags = class _EntryTags {
  constructor(asRead) {
    this.asRead = asRead;
  }
  /** Tags `entries` in their order: the n-th is found again as `find(doc, n)`. */
  static tag(doc, entries) {
    const asRead = entries.map((entry) => doc.find(entry.section, entry.index, entry.path));
    const tagged = doc.replaceAll(asRead.map((same3, n) => [same3, { ...same3.task, text: same3.task.text + markOf(n) }]));
    return { doc: tagged, tags: new _EntryTags(asRead) };
  }
  /** `text` with the n-th mark: written in place of a tagged task's text, it keeps the task tagged. */
  static marked(text, n) {
    return text + markOf(n);
  }
  /** The n-th tagged task where it stands now; null once it is gone. */
  find(doc, n) {
    const mark = markOf(n);
    const search = (entries) => {
      for (const entry of entries) {
        if (entry.task.text.endsWith(mark)) return entry;
        const inside = search(entry.subtasks);
        if (inside) return inside;
      }
      return null;
    };
    return search(doc.allTasks());
  }
  /** Takes every mark off: a task the operations left as it was gets its line back as it was read, wherever it now stands. */
  untag(doc) {
    const changes = [];
    this.asRead.forEach((asRead, n) => {
      const entry = this.find(doc, n);
      if (entry) changes.push([entry, { ...entry.task, text: entry.task.text.slice(0, -markOf(n).length) }, asRead]);
    });
    return doc.replaceAll(changes);
  }
};
function markOf(n) {
  return String.fromCharCode(MARK, FIRST + n);
}

// core/application/TaskRules.ts
var MOVES = /* @__PURE__ */ new Set(["place", "postpone", "moveBefore", "moveToList", "moveToSoon", "moveToEnd", "moveToGroup", "createGroup", "nest", "reorder"]);
function refsOf(change2) {
  if (change2.kind === "moveBefore" || change2.kind === "moveToGroup" || change2.kind === "reorder") return [change2.before];
  if (change2.kind === "nest") return [change2.parent, change2.before];
  return [];
}
function freshChange(change2, fresh) {
  if (change2.kind === "moveBefore" || change2.kind === "moveToGroup" || change2.kind === "reorder") return { ...change2, before: fresh(change2.before) };
  if (change2.kind === "nest") return { ...change2, parent: fresh(change2.parent), before: fresh(change2.before) };
  return change2;
}
function sameKey2(a, b) {
  return samePlace(a, b) && sameLine(a, b);
}
function columnOfPlace(place, today) {
  if (place.kind === "day") return { kind: "day", date: place.date };
  if (place.list === "now") return { kind: "day", date: place.date ?? today };
  if (isSoon(place.list) && place.date !== void 0 && place.date > today) return { kind: "day", date: place.date };
  return { kind: place.list };
}
function blankName(name) {
  return name.trim() === "";
}
function movedTask(doc, base, subtask) {
  const alike = flatten(doc.allTasks()).filter((e) => e.path.length > 0 === subtask && e.task.text === base.task.text && sameSet(e.projects, base.projects));
  return alike.length === 1 ? alike[0] : void 0;
}
function mergedEdit(entry, base, draft, today, boundary) {
  const { task } = entry;
  const now = placementOfEntry(entry, today, boundary);
  const placed2 = draft.placement && isOpen(task.status) === isOpen(base.task.status) && !samePlacement(draft.placement, base.placement);
  return {
    text: draft.text === base.task.text ? task.text : draft.text,
    placement: placed2 ? draft.placement : now,
    ...draft.repeat !== void 0 && isOpen(task.status) && { repeat: draft.repeat },
    ...draft.labels && { labels: mergedNames(base.task.labels, draft.labels, task.labels) },
    ...draft.projects && { projects: mergedNames(base.projects, draft.projects, task.projects) },
    ...draft.description !== void 0 && { description: mergedText(base.description ?? "", draft.description, descriptionMarkdown(entry) ?? "") }
  };
}
function mergedNames(was, typed2, now) {
  return [...now.filter((name) => namesProject(typed2, name) || !namesProject(was, name)), ...typed2.filter((name) => !namesProject(was, name) && !namesProject(now, name))];
}
function mergedText(was, typed2, now) {
  if (now === was || now.trim() === "") return typed2;
  const known = /* @__PURE__ */ new Set([...was.split("\n"), ...now.split("\n")]);
  return [now, ...typed2.split("\n").filter((line) => !known.has(line))].join("\n");
}
function sameSet(a, b) {
  return a.length === b.length && a.every((name) => namesProject(b, name));
}
var TaskRules = class {
  /**
   * `keysById`: the ids in the keys the UI hands back are those of this identity, kept since they were given (the
   * service's; the door's when the host hands its ids back), so a key's task is found by its id. Otherwise an id means
   * nothing here and a key names its task by place and line alone.
   */
  constructor(settings, clock, identity = null, keysById = identity !== null, legacy = { list: () => [], ready: () => true }) {
    this.settings = settings;
    this.clock = clock;
    this.identity = identity;
    this.keysById = keysById;
    this.legacy = legacy;
  }
  moment() {
    const settings = this.settings.get();
    const boundary = boundaryOf(settings);
    return { settings, boundary, today: boundary.dayOf(this.clock.now()), reading: JSON.stringify([readingKey(settings), settings.dayStartHour, this.legacy.ready()]) };
  }
  today() {
    return this.moment().today;
  }
  /** No title is left of `text` once it is cleaned as a task line takes it: nothing typed, or a lone quote marker. */
  isBlank(text) {
    return taskTitle(text) === "";
  }
  read(text, at = this.moment()) {
    const { settings } = at;
    const parsed = parseText(text, settings);
    const whole2 = parsed.ensureSections(sectionNames(settings));
    const doc = this.tidied(whole2, at);
    const changed4 = whole2 === parsed ? doc !== whole2 : this.tidied(parsed, at) !== parsed;
    return { doc: this.identified(text, doc, () => doc), changed: changed4 };
  }
  /** The text after `operation` on the document read and normalized; the result is normalized again. */
  change(text, operation, at = this.moment()) {
    const doc = this.tidied(parseText(text, at.settings).ensureSections(sectionNames(at.settings)), at);
    return this.written(this.identified(text, doc, () => doc), operation, at);
  }
  /**
   * The text after `operation` on the file as it is, before today's normalizing: for a task that normalizing would change,
   * such as yesterday's slot, which the next day erases. The result is normalized as usual.
   */
  changeAsRead(text, operation, at = this.moment()) {
    return this.written(this.asRead(text, at), operation, at);
  }
  /** The document as the file has it, with every section, not normalized. */
  asRead(text, at = this.moment()) {
    const whole2 = parseText(text, at.settings).ensureSections(sectionNames(at.settings));
    return this.identified(text, whole2, () => this.tidied(whole2, at));
  }
  /** The text as the file has it, unnormalized and without the sections it lacks: where a line stands in it. */
  parse(text) {
    const at = this.moment();
    const parsed = parseText(text, at.settings);
    return this.identified(text, parsed, () => this.tidied(parsed.ensureSections(sectionNames(at.settings)), at));
  }
  /** The text with a heading renamed as the settings are about to name it, nothing tidied: only the new settings read it right. */
  renamed(text, rename3) {
    const doc = parseText(text, this.settings.get());
    const after = rename3(doc);
    return after === doc ? text : after.serialize();
  }
  /** Who the tasks and headings of `text` are, by its lines: every id of its tidied reading the rules keep. */
  idsOf(text) {
    return this.idsFor(text)?.known ?? /* @__PURE__ */ new Map();
  }
  /** `doc`, read from `text` with each line tagged by its line, tagged by who its lines are; `reading`, the text tidied for today. */
  identified(text, doc, reading) {
    const ids = this.identity?.of(text, reading);
    return ids ? doc.retagged(ids) : doc;
  }
  idsFor(text) {
    return this.identity?.of(text, () => this.tidied(parseText(text, this.settings.get()).ensureSections(sectionNames(this.settings.get())), this.moment()));
  }
  /**
   * A document as today's tidying leaves it: the one move to projects first while the file awaits it and the host's notes
   * are complete, so it is written as soon as the file is read once they are (a tidy, no step of undo) and every action
   * runs on a moved file.
   */
  tidied(doc, at) {
    const notes = this.legacy.list();
    const mark = at.settings.resultMark;
    const moved4 = this.legacy.ready() && awaitsMove(doc, notes, mark) ? withTasksInTree(movedToProjects(doc, notes, mark)) : doc;
    return normalize(moved4, at.today, at.boundary, usablePresets(at.settings.groups.presets));
  }
  /** The document after `operation` on `doc`, already read and normalized at `at`, normalized again. */
  changeOf(doc, operation, at = this.moment()) {
    return this.written(doc, operation, at);
  }
  /** What `changeOf` writes, without it being written: a trial, which the tasks' identity does not take as a write. */
  trial(doc, operation, at = this.moment()) {
    return this.written(doc, operation, at, false);
  }
  emptyFile() {
    return TaskDocument.empty(sectionNames(this.settings.get()));
  }
  /**
   * The task a key names in `doc`: by its id wherever writes since moved it, when the key has one the rules keep; else at
   * its place with its line. Throws StaleTaskError when it is gone, or no longer the task it was.
   */
  entryOf(doc, key) {
    const entry = this.found(doc, key);
    if (!entry) throw new StaleTaskError();
    return entry;
  }
  /** The task a key names in `doc`, as `entryOf` finds it; null when it is gone, or no longer the task it was. */
  found(doc, key) {
    const byId = this.named(doc, key);
    return (byId === void 0 ? this.atPlace(doc, key) : byId) ?? null;
  }
  /**
   * The task a key names by its id, when the rules find keys by id: the task with that id wherever writes took it, when its
   * line is the key's or one this identity's own writes rewrote the key's into. Else the key is stale (its line changed
   * elsewhere: a fresh key comes with the redraw) or another reading's, whose ids mean nothing here, and is found at its
   * place with its line. Null when it is not found that way either; undefined when keys are found by place.
   */
  named(doc, key) {
    if (!this.keysById || key.id === void 0) return void 0;
    const entry = doc.byId(key.id);
    if (entry && (entry.raw === key.raw || this.identity?.held(key.id, key.raw))) return entry;
    return this.atPlace(doc, key) ?? null;
  }
  /** The key of the task a key names, as `doc` has it now: what keys handed in earlier are compared by. */
  freshKey(doc, key) {
    return keyOf(this.entryOf(doc, key));
  }
  atPlace(doc, key) {
    const entry = doc.find(key.section, key.index, key.path);
    return entry?.raw === key.raw ? entry : void 0;
  }
  /**
   * The list whose section the UI names: `list`; for Soon's near part, the far one when only that has it, for a later
   * day's column shows the far part's tasks in their own sections. It must still be in the file, as a task must.
   */
  listOfGroup(doc, list, group) {
    const found = (list === "soonNear" && doc.soonSplit() ? [list, "soonFar"] : [list]).find((part2) => groupIndex(doc, part2, group) >= 0);
    if (found === void 0) throw new StaleTaskError();
    return found;
  }
  /**
   * Where a place in a section of `list` really is, the section still in the file: Decide later takes nothing, so what is
   * put in it, or before a task put off, goes to the end; in Decide later, to the end of the last section the day shows above
   * it (`shows`: the tasks its filter does).
   */
  realPlace(doc, at, today, boundary, shows = () => true) {
    if (at.group !== DECIDE_LATER_GROUP) {
      this.listOfGroup(doc, at.list, at.group);
      const before = at.before ? this.entryOf(doc, at.before) : null;
      return { group: at.group, before: before?.task.decideLater === null ? before : null };
    }
    const column = columnOfPlace({ kind: "list", list: at.list, group: null, before: null, ...at.date && { date: at.date } }, today);
    const groups = columnGroups(doc, column, today, boundary).filter((g) => g.index >= 0 && (g.entries.length === 0 || g.entries.some(shows)));
    return { group: groups[groups.length - 1]?.name ?? null, before: null };
  }
  /** Section `name` of the task's list, null outside any; a task of Soon keeps its due date. A task of Done goes nowhere, nor one already there: a task in Decide later is in no section yet, No section too. Nothing is put in Decide later by its name. */
  sectionChange(entry, typed2) {
    const list = entry.section;
    const name = typed2 === null ? null : typed2.trim();
    if (list === "done" || name === "" || typed2 === DECIDE_LATER_GROUP || entry.group === name && entry.task.decideLater === null) return null;
    const date = (isSoon(list) ? entry.task.dueDate : null) ?? void 0;
    return name === null ? { kind: "moveToGroup", list, group: null, before: null, date } : { kind: "createGroup", list, name, date };
  }
  createInList(date, text) {
    if (this.isBlank(text)) return null;
    return (doc, today) => createInList(doc, date, today, text);
  }
  createInSoon(text) {
    if (this.isBlank(text)) return null;
    return (doc) => createInSoon(doc, text);
  }
  createAtTime(date, start3, text) {
    if (this.isBlank(text)) return null;
    return (doc, today, _settings, boundary) => createAtTime(doc, date, today, start3, text, boundary);
  }
  /** `project`, the task's own whatever the place's (one name, or several), which then only places it; a subtask takes none. */
  createInPlace(text, place, repeat, labels = [], project) {
    if (this.isBlank(text)) return null;
    return this.placeNew(text, place, repeat, labels, project);
  }
  /** A new task where `place` says, whatever its title: `createInPlace` without its check for a blank one. */
  placeNew(text, place, repeat, labels = [], project) {
    return (doc, today, _settings, boundary) => {
      const named = project === void 0 ? void 0 : project === null ? [] : typeof project === "string" ? [project] : project;
      const own = named?.filter((name) => !isFolder(doc, name));
      return createInPlace(doc, text, this.resolve(doc, place, today, boundary), today, boundary, repeat, labels, own);
    };
  }
  /** `operation`, then the task it made gets `description` (none: nothing more): one write. */
  withDescription(operation, description) {
    if (!operation || !description || description.trim() === "") return operation;
    return (doc, today, settings, boundary) => {
      const after = operation(doc, today, settings, boundary);
      const made = after.insertedSince(doc);
      return made ? setDescription(after, made, description) : after;
    };
  }
  create(draft, slot) {
    if (this.isBlank(draft.text)) return null;
    return (doc, today, _settings, boundary) => placeTask(doc, null, draft, today, slot, boundary);
  }
  createSubtask(parent, draft) {
    if (this.isBlank(draft.text)) return null;
    return (doc, today, _settings, boundary) => createSubtask(doc, this.entryOf(doc, parent), draft, today, boundary);
  }
  /** First step: `text` the task's first subtask, the task folded; null for a blank text. */
  firstStep(key, text) {
    if (this.isBlank(text)) return null;
    return (doc) => firstStep(doc, this.entryOf(doc, key), text);
  }
  /** New last subtasks of the task, in order, the task folded again when it was; null when every text is blank. */
  addSubtasks(key, texts) {
    const typed2 = texts.filter((text) => !this.isBlank(text));
    if (typed2.length === 0) return null;
    return (doc, today) => addSubtasks(doc, this.entryOf(doc, key), typed2, today);
  }
  /** Subtask on a folded card: `text` the last subtask of the step it shows, the card still folded; null for a blank text. */
  stepSubtask(key, text) {
    if (this.isBlank(text)) return null;
    return (doc) => stepSubtask(doc, this.entryOf(doc, key), text);
  }
  /** The task sheet's edit, and where the task stands after it (null before it ran); null for a blank title. */
  edit(key, draft) {
    if (this.isBlank(draft.text)) return null;
    let place = null;
    const operation = (doc, today, _settings, boundary) => {
      const edited2 = this.edited(doc, this.entryOf(doc, key), draft, today, boundary);
      place = edited2.place;
      return edited2.doc;
    };
    return { operation, place: () => place };
  }
  /** `entry` as the draft says, and where it then stands. */
  edited(doc, asRead, draft, today, boundary) {
    const { doc: tagged, tags } = EntryTags.tag(doc, [asRead]);
    const entry = tags.find(tagged, 0);
    const placed2 = placeTask(tagged, entry, { ...draft, text: EntryTags.marked(taskTitle(draft.text), 0) }, today, void 0, boundary);
    const written = tags.find(placed2, 0);
    const edited2 = written && draft.description !== void 0 ? setDescription(placed2, written, draft.description) : placed2;
    const moved4 = tags.find(edited2, 0);
    return { doc: tags.untag(edited2), place: moved4 && { section: moved4.section, index: moved4.index, path: moved4.path, raw: "" } };
  }
  /**
   * `edit` of a task changed elsewhere since `key` was read, so that neither what was typed nor the other edit is lost:
   * only what the field changed is written, over the task as it now is (`mergedEdit`). A title changed on both sides, or a
   * title or notes typed for a task that is gone, become a new task at the end of where the task was (a subtask's beside
   * it), the other one left as it is. `was`: the task as the field opened on it (none: its line alone, as the small line
   * of a folded card has it). With nothing typed and the task gone it writes nothing.
   */
  keepTyped(key, draft, was) {
    if (this.isBlank(draft.text)) return null;
    return (doc, today, settings, boundary) => {
      const before = parseTaskLine(key.raw, markersOf(settings))?.task;
      if (!before) throw new StaleTaskError();
      const base = { task: before, projects: was ? was.projects.map((p) => p.name) : before.projects, description: was?.description ?? null, placement: placementOfTask(key.section, before, today, boundary) };
      const text = taskTitle(draft.text);
      const retitled = text !== before.text;
      const own = this.found(doc, key);
      const entry = own ?? (this.keysById && key.id !== void 0 ? doc.byId(key.id) : void 0) ?? movedTask(doc, base, key.path.length > 0);
      if (entry && (own || !retitled || entry.task.text === before.text || entry.task.text === text)) return this.edited(doc, entry, mergedEdit(entry, base, { ...draft, text }, today, boundary), today, boundary).doc;
      const described = draft.description !== void 0 && draft.description.trim() !== "";
      if (!retitled && !described) {
        if (draft.labels === void 0 && draft.projects === void 0 && draft.repeat === void 0 && (!draft.placement || samePlacement(draft.placement, base.placement))) return doc;
        throw new StaleTaskError();
      }
      const parent = entry && entry.path.length > 0 ? doc.find(entry.section, entry.index, entry.path.slice(0, -1)) : void 0;
      const anew = { ...draft, text, labels: draft.labels ?? before.labels };
      const made = parent ? createSubtask(doc, parent, { ...anew, placement: placementOfEntry(parent, today, boundary) }, today, boundary) : placeTask(doc, null, { ...anew, placement: draft.placement ?? base.placement, projects: draft.projects ?? base.projects }, today, void 0, boundary);
      const task = described ? made.insertedSince(doc) : void 0;
      return task ? setDescription(made, task, draft.description) : made;
    };
  }
  /** Whether `edit` writes anything on the snapshot `s`: not for a blank title, nor for the task as it stands and where. */
  editChanges(s, key, draft) {
    const edit = this.edit(key, draft);
    return edit !== null && edit.operation(s.doc, s.today, this.settings.get(), s.boundary).serialize() !== s.doc.serialize();
  }
  setStatus(key, status) {
    return (doc, today) => setStatus(doc, this.entryOf(doc, key), status, today);
  }
  /** A menu's status tile on one task (`ops.pickStatus`): the status it is closed with opens it again. */
  pickStatus(key, status) {
    return (doc, today) => pickStatus(doc, this.entryOf(doc, key), status, today);
  }
  setDueDate(key, date) {
    return (doc) => setDueDate(doc, this.entryOf(doc, key), date);
  }
  /** Each step's labels on its task; `places` gives, after the operation ran, where each task then is (null for one gone). */
  setLabelsAll(steps) {
    let places = [];
    const operation = (doc) => {
      const { doc: tagged, tags } = EntryTags.tag(doc, steps.map((step) => this.entryOf(doc, step.key)));
      let current = tagged;
      steps.forEach((step, n) => {
        const entry = tags.find(current, n);
        if (entry) current = setLabels(current, entry, step.labels);
      });
      places = steps.map((_, n) => {
        const entry = tags.find(current, n);
        return entry ? { section: entry.section, index: entry.index, path: entry.path, raw: "" } : null;
      });
      return tags.untag(current);
    };
    return { operation, places: () => places };
  }
  /** Each task's projects become `project` alone (null: none); a subtask's line is left alone; a folder: nothing. */
  setProject(keys, project) {
    if (keys.length === 0) return null;
    return (doc) => isFolder(doc, project) ? doc : this.rewrite(doc, this.holders(doc, keys), () => project === null ? [] : [project]);
  }
  /** `name` put last on every task that lacks it (a folder: nothing), or taken off them all when all have it; a subtask's key names its top task. */
  toggleProject(keys, name) {
    if (keys.length === 0) return null;
    return (doc) => {
      const holders = this.holders(doc, keys);
      const on = !holders.every((entry) => namesProject(entry.task.projects, name));
      if (on && isFolder(doc, name)) return doc;
      return this.rewrite(doc, holders, (projects) => withProject(projects, name, on));
    };
  }
  /** «New project…»: the project made at the tree's top when it lacks it, and put on every task (`keys` may be none) unless it is a folder. */
  newProject(name, keys) {
    const clean = this.cleanName(name);
    if (clean === null) return null;
    return (doc) => {
      const holders = this.holders(doc, keys);
      const named = addProject(doc, clean, { parent: null, before: null });
      const found = named.projectTree().find(clean).node.name;
      if (isFolder(named, found)) return named;
      const moved4 = holders.map((entry) => named.byId(entry.id));
      return this.rewrite(named, moved4, (projects) => withProject(projects, found, true));
    };
  }
  /** Cards let go on the tree: each one's `from` gives way to `to` (null: taken off), the others kept; a task's cards in turn; a folder: nothing. */
  dropOnProject(cards, to) {
    if (cards.length === 0) return null;
    return (doc) => {
      if (isFolder(doc, to)) return doc;
      const changed4 = /* @__PURE__ */ new Map();
      for (const card of cards) {
        const entry = wholeTaskOf(doc, this.entryOf(doc, card.key));
        const projects = changed4.get(entry.id)?.projects ?? entry.task.projects;
        changed4.set(entry.id, { entry, projects: swappedProjects(projects, card.from, to) });
      }
      return doc.replaceAll([...changed4.values()].map(({ entry, projects }) => [entry, { ...entry.task, projects: uniqueNames(projects) }]));
    };
  }
  /** A project made at `place` of the tree; null for a name of nothing. */
  createProject(name, place) {
    const clean = this.cleanName(name);
    if (clean === null) return null;
    return (doc) => addProject(doc, clean, place);
  }
  moveProject(name, place) {
    return (doc) => moveProject(doc, name, place);
  }
  /** A project's name as typed, cleaned by the settings' field marks (`cleanProjectName`); null for a name of nothing. */
  cleanName(typed2) {
    return cleanProjectName(typed2, fieldStops(markersOf(this.settings.get())));
  }
  /** Null for a name of nothing. */
  renameProject(from, to) {
    const clean = this.cleanName(to);
    if (clean === null || clean === from) return null;
    return (doc) => renameProject(doc, from, clean);
  }
  deleteProject(name) {
    return (doc) => deleteProject(doc, name);
  }
  /** The project made a folder, or a project again (`setProjectFolder`). */
  setProjectFolder(name, folder) {
    return (doc) => setProjectFolder(doc, name, folder);
  }
  setProjectNote(name, link2) {
    const note = link2 === null ? null : link2.replace(/^\[\[|\]\]$/g, "").trim() || null;
    return (doc) => setProjectNote(doc, name, note);
  }
  rewrite(doc, holders, change2) {
    return doc.replaceAll(holders.map((entry) => [entry, { ...entry.task, projects: uniqueNames(change2(entry.task.projects)) }]));
  }
  /**
   * Decide later on the whole tasks the keys name that may be put off, each once, in the file's order: until `date`, or
   * (null) Automatically, each by its own of `draws`, one a key. A day before tomorrow puts nothing off.
   */
  decideLater(keys, date, draws) {
    if (keys.length === 0) return null;
    return (doc, today) => {
      const wholes = this.holders(doc, keys).filter(canDecideLater).sort((a, b) => doc.lineOf(a) - doc.lineOf(b));
      return wholes.reduce((current, whole2, i) => {
        const deferral = date === null ? automaticDeferral(whole2.task.decideLater, today, draws[i]) : deferralTo(date, today);
        return deferral ? decideLater(current, current.byId(whole2.id), deferral) : current;
      }, doc);
    };
  }
  /** The keys of the whole tasks the keys name, each once. */
  wholeKeys(doc, keys) {
    return this.holders(doc, keys).map(keyOf);
  }
  /** The top tasks the keys name, each once. */
  holders(doc, keys) {
    const seen = /* @__PURE__ */ new Set();
    return keys.map((key) => wholeTaskOf(doc, this.entryOf(doc, key))).filter((entry) => !seen.has(entry.id) && (seen.add(entry.id), true));
  }
  setReminder(key, reminder) {
    return (doc) => setReminder(doc, this.entryOf(doc, key), reminder);
  }
  /** The task's slot moved to `minutes` from now, keeping its length. */
  snooze(key, minutes) {
    const now = this.clock.now();
    return (doc, today, _settings, boundary) => {
      const entry = this.entryOf(doc, key);
      return setSlot(doc, entry, snoozedSlot(entry.task.slot, now, minutes), today, boundary);
    };
  }
  setCollapsed(key, collapsed) {
    return (doc) => setCollapsed(doc, this.entryOf(doc, key), collapsed);
  }
  toggleCollapsed(key) {
    return (doc) => {
      const entry = this.entryOf(doc, key);
      return setCollapsed(doc, entry, !entry.task.collapsed);
    };
  }
  unfoldAbove(key) {
    return (doc) => unfoldAbove(doc, this.entryOf(doc, key));
  }
  setRepeat(key, rule) {
    return (doc, today, _settings, boundary) => setRepeat(doc, this.entryOf(doc, key), rule, today, boundary);
  }
  stop(key) {
    return (doc, today) => stop(doc, this.entryOf(doc, key), today);
  }
  /** The title as typed (`ops.rename`); null for a blank one. */
  rename(key, text) {
    if (this.isBlank(text)) return null;
    return (doc) => rename(doc, this.entryOf(doc, key), text);
  }
  /** Whether `rename` writes anything on `doc`: not for a blank text, nor for the task's own title and marks. */
  renameChanges(doc, key, text) {
    return !this.isBlank(text) && rename(doc, this.entryOf(doc, key), text) !== doc;
  }
  /** The circle of a task: done when it is open in the file, else open again. */
  toggleDone(key) {
    return (doc, today) => toggleDone(doc, this.entryOf(doc, key), today);
  }
  setDescription(key, markdown) {
    return (doc) => setDescription(doc, this.entryOf(doc, key), markdown);
  }
  /** A context line added at the end of an open task's description: `editDescription`'s context case. */
  addContext(key, text) {
    return this.editDescription(key, { kind: "context", text });
  }
  /** The description edited by kind (`ops.editDescription`); a point, a context line or the trace only on an open task, a closed one refuses them. */
  editDescription(key, edit) {
    return (doc) => {
      const entry = this.entryOf(doc, key);
      if (edit.kind !== "own" && !isOpen(entry.task.status)) throw new Error("the task is closed");
      return editDescription(doc, entry, edit);
    };
  }
  remove(key) {
    return (doc) => remove(doc, this.entryOf(doc, key));
  }
  moveBefore(key, before, date) {
    return (doc, today) => moveBefore(doc, this.entryOf(doc, key), before ? this.entryOf(doc, before) : null, date, today);
  }
  nest(key, parent, before) {
    return (doc) => nest(doc, this.entryOf(doc, key), this.entryOf(doc, parent), before ? this.entryOf(doc, before) : null);
  }
  setSlot(key, slot) {
    return (doc, today, _settings, boundary) => setSlot(doc, this.entryOf(doc, key), slot, today, boundary);
  }
  clearSlot(key, place) {
    return (doc, today) => {
      const entry = this.entryOf(doc, key);
      const before = place?.before ? this.entryOf(doc, place.before) : null;
      const cleared2 = clearSlot(doc, entry);
      return place ? moveBefore(cleared2, cleared2.tasks(entry.section)[entry.index], before && cleared2.tasks(before.section)[before.index], place.date, today) : cleared2;
    };
  }
  moveToList(key, date) {
    return (doc, today) => moveToList(doc, this.entryOf(doc, key), date, today);
  }
  moveToSoon(key, date) {
    return (doc, today) => moveToSoon(doc, this.entryOf(doc, key), date, today);
  }
  postpone(key, date) {
    return (doc, today) => postpone(doc, this.entryOf(doc, key), date, today);
  }
  moveToEnd(key, section) {
    return (doc) => moveToEnd(doc, this.entryOf(doc, key), section);
  }
  moveToGroup(key, list, group, before, date) {
    return (doc, today, _settings, boundary) => {
      const at = this.realPlace(doc, { list, group, before, date }, today, boundary);
      return moveToGroup(doc, this.entryOf(doc, key), list, at.group, at.before, today, date ?? null);
    };
  }
  createGroup(key, list, name, date) {
    if (blankName(name) || name === DECIDE_LATER_GROUP) return null;
    return (doc, today, settings) => createGroup(doc, this.entryOf(doc, key), list, name, settings.groups, today, date ?? null);
  }
  /** Null for Decide later, which stands last whatever moves; a section put before it goes last. */
  moveGroup(list, group, asked) {
    if (group === DECIDE_LATER_GROUP) return null;
    const place = asked !== "end" && asked.before === DECIDE_LATER_GROUP ? "end" : asked;
    return (doc) => {
      const own = this.listOfGroup(doc, list, group);
      if (place !== "end" && groupIndex(doc, own, place.before) < 0) throw new StaleTaskError();
      return moveGroupTo(doc, own, group, place);
    };
  }
  /** Null for a blank name, the section's own, or Decide later's section: nothing to write. */
  renameGroup(list, group, name, day) {
    if (blankName(name) || name.trim() === group || group === DECIDE_LATER_GROUP) return null;
    return (doc, today, settings, boundary) => this.listsOfGroup(doc, list, group, day, today, boundary).reduce((d, part2) => renameGroup(d, part2, group, name, settings.groups.ungrouped), doc);
  }
  /** Null for Decide later, which is no section of the file. */
  removeGroup(list, group, day) {
    if (group === DECIDE_LATER_GROUP) return null;
    return (doc, today, _settings, boundary) => this.listsOfGroup(doc, list, group, day, today, boundary).reduce((d, part2) => removeGroup(d, part2, group), doc);
  }
  /**
   * The lists whose section `group` a column shows as one: the one `listOfGroup` finds; in the column of a later `day` with
   * Soon split, the far part's too when the day shows a task of it (#194).
   */
  listsOfGroup(doc, list, group, day, today, boundary) {
    const own = this.listOfGroup(doc, list, group);
    if (own !== "soonNear" || day === void 0 || day <= today) return [own];
    const far = dayList(doc, day, today, boundary).some((entry) => entry.section === "soonFar" && entry.group === group);
    return far ? [own, "soonFar"] : [own];
  }
  /**
   * A new section `name` at `place`, and the list it goes in; null when the name can't make one there.
   */
  createSection(name, place) {
    const group = name.trim();
    const today = this.today();
    const column = columnOfPlace(place, today);
    const list = columnList(column, today, this.settings.get().soonSplit ? "soonNear" : "soon");
    if (list === null || group === "" || group === this.settings.get().groups.ungrouped || group === place.group) return null;
    const operation = (doc, today2, settings, boundary) => {
      const at = this.realPlace(doc, { list, group: place.group, before: place.before, date: column.kind === "day" ? column.date : null }, today2, boundary);
      const { before } = at;
      const shown3 = columnGroups(doc, column, today2, boundary).find((g) => g.name === at.group)?.entries ?? [];
      if (before && !shown3.some((e) => e.section === before.section && e.index === before.index && e.path.length === 0)) throw new StaleTaskError();
      return createSection(doc, column, at.group, before, group, settings.groups, today2, boundary);
    };
    return { operation, list, group };
  }
  /** The steps in the file's order, each on its task wherever the earlier ones took it; a move under a task moved too goes along with it. */
  applyAll(steps) {
    if (steps.length === 0) return null;
    return (doc, today, settings, boundary) => {
      const fresh = (key) => key === null ? null : this.freshKey(doc, key);
      const now = steps.map((step) => ({ key: fresh(step.key), change: freshChange(step.change, fresh) }));
      const named = [];
      const tagOf = (key) => {
        const at = named.findIndex((k) => sameKey2(k, key));
        return at >= 0 ? at : named.push(key) - 1;
      };
      const lineOf2 = (key) => doc.lineOf(this.entryOf(doc, key));
      const plan = now.filter((step) => !(MOVES.has(step.change.kind) && now.some((other) => MOVES.has(other.change.kind) && isUnder(step.key, other.key)))).sort((a, b) => lineOf2(a.key) - lineOf2(b.key)).map((step) => ({ change: step.change, own: tagOf(step.key), refs: refsOf(step.change).map((ref) => ref === null ? null : tagOf(ref)) }));
      const { doc: tagged, tags } = EntryTags.tag(doc, named.map((key) => this.entryOf(doc, key)));
      let current = tagged;
      for (const { change: change2, own, refs } of plan) {
        const entry = tags.find(current, own);
        if (!entry) continue;
        const [first, second] = refs.map((ref) => ref === null ? null : tags.find(current, ref));
        current = this.step(current, entry, change2, first ?? null, second ?? null, today, settings, boundary);
      }
      return tags.untag(current);
    };
  }
  /** One step of `applyAll`; `first` and `second` are the tasks its change names, in the order `refsOf` gives them. */
  step(doc, entry, change2, first, second, today, settings, boundary) {
    switch (change2.kind) {
      case "status":
        return setStatus(doc, entry, change2.status, today);
      case "labels":
        return setLabels(doc, entry, change2.labels);
      case "project":
        return isFolder(doc, change2.project) ? doc : setProjects(doc, entry, change2.project === null ? [] : [change2.project]);
      case "reorder":
        return reorder(doc, entry, change2.group, first);
      case "swapProject": {
        if (isFolder(doc, change2.to)) return doc;
        const holder = wholeTaskOf(doc, entry);
        return doc.replace(holder, { ...holder.task, projects: swappedProjects(holder.task.projects, change2.from, change2.to) });
      }
      case "dueDate":
        return setDueDate(doc, entry, change2.date);
      case "postpone":
        return postpone(doc, entry, change2.date, today);
      case "remove":
        return remove(doc, entry);
      case "stop":
        return stop(doc, entry, today);
      case "moveBefore":
        return moveBefore(doc, entry, first, change2.date, today);
      case "moveToList":
        return moveToList(doc, entry, change2.date, today);
      case "moveToSoon":
        return moveToSoon(doc, entry, change2.date, today);
      case "moveToEnd":
        return moveToEnd(doc, entry, change2.section);
      case "moveToGroup": {
        const at = this.realPlace(doc, { list: change2.list, group: change2.group, before: null, date: change2.date }, today, boundary);
        return moveToGroup(doc, entry, change2.list, at.group, change2.group === at.group && first?.task.decideLater === null ? first : null, today, change2.date ?? null);
      }
      case "createGroup":
        return blankName(change2.name) || change2.name === DECIDE_LATER_GROUP ? doc : createGroup(doc, entry, change2.list, change2.name, settings.groups, today, change2.date ?? null);
      case "nest":
        return first ? nest(doc, entry, first, second) : doc;
      case "place":
        return sendTo(doc, entry, change2.placement, today, boundary);
      case "repeat":
        return setRepeat(doc, entry, change2.rule, today, boundary);
    }
  }
  resolve(doc, place, today, boundary) {
    const before = (key) => key ? this.entryOf(doc, key) : null;
    switch (place.kind) {
      case "list":
        return { kind: "list", list: place.list, ...this.realPlace(doc, place, today, boundary), date: place.date ?? null };
      case "day": {
        const { list, date } = dayColumn(place.date, today, doc.daySoon());
        return { kind: "list", list, ...this.realPlace(doc, { list, group: place.group, before: place.before, date: place.date }, today, boundary), date };
      }
      case "subtask":
        return { kind: "subtask", parent: this.entryOf(doc, place.parent), before: before(place.before) };
      case "slot":
        return place;
      case "projects":
        throw new StaleTaskError();
    }
  }
  /**
   * A written document with its projects in its tree: when the file as read still awaited the move to projects (old
   * fields, the result mark, or no `## Projects`), the move first, whatever the write did; then every project a task names.
   * While the host's notes are not complete, a file that awaits the move is written without either: the move comes
   * once they are.
   */
  projected(before, after, settings) {
    const notes = this.legacy.list();
    const mark = settings.resultMark;
    if (!this.legacy.ready()) return awaitsMove(after, notes, mark) ? after : withTasksInTree(after);
    const moved4 = awaitsMove(before, notes, mark) ? movedToProjects(after, notes, mark) : after;
    return withTasksInTree(moved4);
  }
  written(doc, operation, at, writes = true) {
    const { settings, today, boundary } = at;
    const changed4 = operation(doc, today, settings, boundary);
    const projected = changed4 === doc ? changed4 : this.projected(doc, changed4, settings);
    const after = normalize(projected, today, boundary, usablePresets(settings.groups.presets));
    const text = after.serialize();
    if (writes) this.identity?.wrote(text, after);
    return { text, before: doc, after };
  }
};

// core/application/TextTaskFile.ts
var TextTaskFile = class {
  constructor(text) {
    this.text = text;
  }
  async read() {
    return this.text;
  }
  async write(fn) {
    this.text = fn(this.text);
  }
  async create(text) {
    this.text = text;
  }
  onChange() {
    return () => void 0;
  }
};

// core/application/firstStepTyping.ts
var FIELD_BLOCK = { text: "", title: "", step: null };
function typing(item2, under) {
  return { ...item2, collapsed: true, card: under && item2.stepSubtaskCard || item2.firstStepCard, block: FIELD_BLOCK };
}
function typedIn(items, id, under) {
  let changed4 = false;
  const next = items.map((item2) => {
    const drawn = typedItem(item2, id, under);
    if (drawn !== item2) changed4 = true;
    return drawn;
  });
  return changed4 ? next : items;
}
function typedItem(item2, id, under) {
  if (keyId(item2.key) === id) return typing(item2, under);
  const subtasks = typedIn(item2.subtasks, id, under);
  const allSubtasks = typedIn(item2.allSubtasks, id, under);
  return subtasks === item2.subtasks && allSubtasks === item2.allSubtasks ? item2 : { ...item2, subtasks, allSubtasks };
}
function firstStepScreen(view, key, under = false) {
  const id = keyId(key);
  const list = typedIn(view.day.list, id, under);
  const slotted2 = typedIn(view.day.slotted, id, under);
  const soon = typedIn(view.soon, id, under);
  const inbox = typedIn(view.inbox, id, under);
  const backlog = typedIn(view.backlog, id, under);
  const same3 = list === view.day.list && slotted2 === view.day.slotted && soon === view.soon && inbox === view.inbox && backlog === view.backlog;
  return same3 ? view : { ...view, day: { ...view.day, list, slotted: slotted2 }, soon, inbox, backlog };
}
function typedRows(rows, id, under) {
  const out = [];
  let inside = null;
  for (const row of rows) {
    if (inside !== null && row.level > inside) continue;
    inside = null;
    if (keyId(row.item.key) !== id) {
      out.push(row);
      continue;
    }
    inside = row.level;
    out.push({ ...row, item: typing(row.item, under), card: row.card && { ...row.card, item: typing(row.card.item, under) } });
  }
  return out.length === rows.length && out.every((row, i) => row === rows[i]) ? rows : out;
}
function typedSection(section, id, under) {
  const rows = typedRows(section.rows, id, under);
  if (rows === section.rows) return section;
  return { ...section, rows, cards: section.cards.map((card) => keyId(card.item.key) === id ? { ...card, item: typing(card.item, under) } : card) };
}
function firstStepProjects(view, key, under = false) {
  const id = keyId(key);
  const sections = view.sections.map((section) => typedSection(section, id, under));
  return sections.every((section, i) => section === view.sections[i]) ? view : { ...view, sections };
}

// core/application/writeNotice.ts
var REPEAT_REMOVED = "Repeat removed";
function writeNotice({ before, after }) {
  const repeating = before.allTasks().filter((entry) => entry.task.repeat !== null);
  if (repeating.length === 0) return null;
  return after.movedSince(before, repeating).some((entry) => entry !== void 0 && entry.path.length > 0) ? REPEAT_REMOVED : null;
}

// core/application/readingSettings.ts
function readsAnew(before, after) {
  return before.tasksFile !== after.tasksFile || readingKey(before) !== readingKey(after) || !sameLabels(before.labels, after.labels);
}
var same2 = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function shownChange(before, after) {
  const change2 = {
    tasks: readsAnew(before, after),
    drawn: before.tasksFile !== after.tasksFile || !same2(before.sections, after.sections) || before.soonSplit !== after.soonSplit || before.groups.ungrouped !== after.groups.ungrouped || !same2(before.groups.presets, after.groups.presets) || !sameLabels(before.labels, after.labels) || before.labelPaint !== after.labelPaint,
    cards: before.cardHeight !== after.cardHeight || before.cardGap !== after.cardGap,
    timeline: before.dayStartHour !== after.dayStartHour || before.scrollToHour !== after.scrollToHour || !same2(before.zoomLevels, after.zoomLevels),
    gestures: before.longPressMs !== after.longPressMs,
    calendars: !same2(before.hiddenCalendars, after.hiddenCalendars) || before.workCalendarFile !== after.workCalendarFile || before.staleAfterMinutes !== after.staleAfterMinutes
  };
  return Object.values(change2).some(Boolean) ? change2 : null;
}

// core/application/TimelineSpans.ts
function droppedSpan(start3, durationMin) {
  return clampSlot(start3, durationMin === null ? null : start3 + durationMin);
}
var TimelineSpans = class {
  constructor(boundary, now) {
    this.boundary = boundary;
    this.now = now;
  }
  /** On today, an open task whose start has passed rides the now line, its duration kept; the file keeps its time. */
  shown(task, day) {
    const own = this.boundary.spanOf(task.slot, day);
    const now = this.nowOn(day);
    if (now === null || !task.open || own.start >= now) return own;
    return { start: now, end: own.end === null ? null : now + own.end - own.start };
  }
  /** On today, an open task whose start has passed: its card rides the now line, off its own start (`shown`). */
  ridesNow(task, day) {
    return this.shown(task, day).start !== this.boundary.spanOf(task.slot, day).start;
  }
  /**
   * The card while a dot is held at `minute`: the end no earlier than the start nor past the day; the start no earlier
   * than the day nor past the end, and on a task without a duration no later than its start, which becomes the end.
   */
  stretched(task, day, edge, minute) {
    const shown3 = this.shown(task, day);
    if (edge === "end") return { start: shown3.start, end: Math.min(MINUTES_PER_DAY, Math.max(shown3.start, minute)) };
    const end = shown3.end ?? shown3.start;
    return { start: Math.max(0, Math.min(minute, end)), end };
  }
  /**
   * The slot a dot let go at `minute` writes, null when nothing changes. A span no longer than `minDurationMin` loses
   * its duration and stands at its start; a task without one whose start dot was pulled keeps its start. The bottom dot
   * changes only how long the task lasts, so a card riding the now line ends where the finger let go while the file keeps
   * its own start; the top dot is a new start and writes it.
   */
  resized(task, day, edge, minute, minDurationMin) {
    const shown3 = this.shown(task, day);
    const held = this.stretched(task, day, edge, minute);
    const keepsDuration = held.end - held.start > minDurationMin;
    const unmoved = edge === "start" && shown3.end === null;
    const next = keepsDuration ? held : { start: unmoved ? shown3.start : held.start, end: null };
    if (next.start === shown3.start && next.end === shown3.end) return null;
    if (edge === "start") return this.boundary.slotAt(day, next.start, next.end);
    const start3 = this.boundary.spanOf(task.slot, day).start;
    return this.boundary.slotAt(day, start3, next.end === null ? null : start3 + next.end - next.start);
  }
  /** Minutes from the start of `day` to now; null on another day than today. */
  nowOn(day) {
    return this.boundary.dayOf(this.now) === day ? this.boundary.offsetOf(day, this.now) : null;
  }
};

// core/application/projectFilter.ts
function filterTest(node, tree, doc, subprojects) {
  if (node === "all") return () => true;
  if (node === "none") return (entry) => entry.task.projects.length === 0;
  const names = node === "done" ? doneNames(tree, doc) : shownNames(node, tree, doc, subprojects);
  return (entry) => names.some((name) => namesProject(entry.task.projects, name));
}
function hasSubprojects(node, tree, doc) {
  const name = node === null || node === void 0 ? null : projectOfNode(node);
  const found = name === null ? null : tree.find(name);
  if (found === null || found.node.children.length === 0) return false;
  if (doc === null) return true;
  const statuses = projectStatuses(tree, doc);
  const done = (project) => statuses.get(projectKey(project)) === "done";
  return done(found.node.name) || found.node.children.some((child) => !done(child.name));
}
function shownNames(node, tree, doc, subprojects) {
  if (subprojects || !hasSubprojects(node, tree, doc)) return branchNames(node, tree);
  const found = tree.find(projectOfNode(node) ?? "");
  return found ? [found.node.name] : [];
}
function branchNames(node, tree) {
  const found = tree.find(projectOfNode(node) ?? "");
  if (!found) return [];
  return tree.all().filter((p) => p.path.length >= found.path.length && p.path.slice(0, found.path.length).every((n, i) => projectKey(n) === projectKey(found.path[i]))).map((p) => p.node.name);
}
function doneNames(tree, doc) {
  const statuses = projectStatuses(tree, doc);
  return tree.all().filter((p) => statuses.get(projectKey(p.node.name)) === "done").map((p) => p.node.name);
}
function afterShown(doc, list, group, shows, carried2 = /* @__PURE__ */ new Set()) {
  const tasks = doc.tasks(list).filter((entry) => entry.group === group);
  let last = -1;
  tasks.forEach((entry, i) => {
    if (!carried2.has(entry.id) && shows(entry)) last = i;
  });
  const next = last < 0 ? void 0 : tasks.slice(last + 1).find((entry) => !carried2.has(entry.id));
  return next ? keyOf(next) : null;
}
function shownUnder(entry, node, tree, doc, subprojects) {
  const projects = entry.task.projects;
  const name = node === null ? null : projectOfNode(node);
  const branch = name === null ? [] : shownNames(projectNodeOf(name), tree, doc, subprojects);
  const own = branch.length > 0 ? projects.find((p) => namesProject(branch, p)) : void 0;
  const first = own ?? projects[0];
  return first === void 0 ? null : tree.find(first)?.node.name ?? first;
}
function noteProject(path, tree) {
  const file = path.replace(/\.md$/i, "").toLowerCase();
  const found = tree.all().find(({ node }) => {
    if (node.note === null) return false;
    const link2 = node.note.split("|")[0].split("#")[0].trim().replace(/\.md$/i, "").toLowerCase();
    return link2 !== "" && (file === link2 || file.endsWith(`/${link2}`));
  });
  return found ? found.node.name : null;
}

// core/application/funnelModel.ts
var FUNNEL_WORDS = { calendar: "Calendar" };
var STOP_COLUMNS = {
  inbox: (split3) => ["inbox", split3 ? "soonFar" : "soon"],
  soon: () => ["soon", "day"],
  soonFar: () => ["soonFar", "soonNear"],
  soonNear: () => ["soonNear", "day"],
  calendar: () => ["day", "timeline"]
};
function funnelModel(settings) {
  const split3 = settings.soonSplit;
  const s = settings.sections;
  const names = { inbox: s.inbox, backlog: s.backlog, soon: s.soon, soonFar: s.soonFar, soonNear: s.soonNear, now: s.now, done: s.done };
  const places = funnelPlaces(split3);
  const soon = soonColumns(split3);
  const stops = places.map((place) => ({ place, columns: STOP_COLUMNS[place](split3), lists: shownLists(place, split3), halves: place !== "calendar" }));
  const wheel = [
    { key: "inbox", name: names.inbox, shows: "inbox" },
    ...soon.map((list) => ({ key: list, name: names[list], shows: list })),
    { key: "now", name: names.now, shows: "day" },
    { key: "calendar", name: FUNNEL_WORDS.calendar, shows: null }
  ];
  return { split: split3, places, strip: ["inbox", ...soon, "day", "timeline"], stops, wheel, names, calendar: FUNNEL_WORDS.calendar };
}

// core/application/TaskReads.ts
var NO_PROJECT_SOURCE = { tree: () => ProjectTree.EMPTY, screen: () => ({}) };
function sectionsOf3(doc, list) {
  return doc.groups(list).filter((g) => g.heading || g.entries.length > 0).map((g) => ({ id: g.name === null || g.id === null ? NO_SECTION_ID : g.id, name: g.name, empty: g.name !== null && g.entries.length === 0 }));
}
var OPEN_ORDER = ["inbox", "backlog", "now", "soon", "soonFar", "soonNear"];
var MOST_CANDIDATES = 5;
var MOST_TYPOS = 2;
var TYPO_SHARE = 4;
function prefixedParts(labels, parts) {
  const prefix = labelsPrefix(labels);
  return prefix === "" ? parts : [{ text: prefix, match: false }, ...parts];
}
var SEARCH_ORDER = ["inbox", "backlog", "soon", "soonFar", "soonNear", "now", "done"];
function byQuality(a, b) {
  if (a.title === null !== (b.title === null)) return a.title ? -1 : 1;
  return (b.title ?? b.description).score - (a.title ?? a.description).score;
}
function slotted(item2) {
  if (!item2.slot) throw new Error("Task Calendar: the task has no slot on the timeline");
  return { slot: item2.slot, open: item2.open };
}
var TaskReads = class {
  constructor(rules, settings, clock, source = NO_PROJECT_SOURCE, rows, labelPrefixes = true, assistant = () => false, discussHost = () => null) {
    this.rules = rules;
    this.settings = settings;
    this.clock = clock;
    this.source = source;
    this.rows = rows;
    this.labelPrefixes = labelPrefixes;
    this.assistant = assistant;
    this.discussHost = discussHost;
    /** A funnel list's column title: its name; the day's list draws the day's own. */
    this.columnTitle = (list) => list === "day" ? null : this.listName(list);
  }
  /** The projects of the tree read last, in its order: the Project page and the quick entry's Project button. */
  projects() {
    return new ProjectIndex(this.source.tree()).known();
  }
  /** The Projects screen as this device shows it, or `node`'s by project; without a file, the tree's fixed rows alone. */
  projectsScreenRead(node) {
    return { reads: true, tidies: true, missing: () => this.projectsScreen(null, node), answer: (s) => this.projectsScreen(s, node) };
  }
  projectsScreen(s, node) {
    const tree = s ? projectTreeOf(s.doc) : ProjectTree.EMPTY;
    const levels = this.itemLevels(new ProjectIndex(tree), false);
    const today = s?.today ?? this.today();
    const boundary = s?.boundary ?? this.rules.moment().boundary;
    const found = topicFound(node, this.source.screen());
    return projectsView({
      doc: s?.doc ?? null,
      tree,
      today,
      boundary,
      state: this.source.screen(),
      item: (entry) => toItem(entry, today, levels, null, boundary),
      listName: (list) => this.listName(list),
      ...node !== void 0 && { node },
      ...found !== null && { shows: topicShows(found) }
    });
  }
  /** The funnel's view as this device shows it; without a file, no filter and the panel's fixed rows. */
  funnelViewRead(wide) {
    return { reads: true, tidies: true, missing: () => this.funnelView(null, wide), answer: (s) => this.funnelView(s, wide) };
  }
  funnelView(s, wide) {
    const state = this.source.screen();
    const tree = s ? projectTreeOf(s.doc) : ProjectTree.EMPTY;
    const node = chosenNode(state, tree);
    const context = state.topic ? topicNode(state.topic, node) : node;
    const filter = context === null ? null : this.filterOf(context, tree, s?.doc ?? null, true);
    const closed = node !== null && nodeHeader(node, tree, s?.doc ?? null).closed;
    const view = viewChoice(state, { node: context, closed, wide, note: false, title: this.columnTitle, branches: hasSubprojects(node, tree, s?.doc ?? null), rows: this.rows, split: this.split() });
    const reason = panelReason(state);
    return {
      filter,
      view,
      panel: { rows: panelRows(tree, s?.doc ?? null, state), open: reason !== null, reason, docked: wide, dimCloses: reason === "button" && !wide, missing: s === null },
      plus: plusOf(view.mode, reason !== null),
      topRow: context !== null || view.mode !== "twoColumns",
      searchPaths: searchShowsPaths(context),
      place: funnelPlaceOf(state.place, this.split())
    };
  }
  /**
   * The main screen's view under `node` (null: no filter), whatever node the device chose, or with `note` a project
   * note's block's: a screen drawn in its own context reads its view in it. Without a file, the unfiltered view.
   */
  viewInRead(node, wide, note = false) {
    const view = (s, at) => {
      const tree = s ? projectTreeOf(s.doc) : ProjectTree.EMPTY;
      const closed = at !== null && nodeHeader(at, tree, s?.doc ?? null).closed;
      return viewChoice(this.source.screen(), { node: at, closed, wide, note, title: this.columnTitle, branches: hasSubprojects(at, tree, s?.doc ?? null), rows: this.rows, split: this.split() });
    };
    return { reads: true, tidies: true, missing: () => view(null, null), answer: (s) => view(s, node) };
  }
  /** The block at the end of the note at `path`: null for a note no project has, and without a file. */
  projectNoteViewRead(path, wide) {
    return { reads: true, tidies: true, missing: () => null, answer: (s) => this.projectNoteView(s, path, wide) };
  }
  projectNoteView(s, path, wide) {
    const tree = projectTreeOf(s.doc);
    const name = noteProject(path, tree);
    if (name === null) return null;
    const node = projectNodeOf(name);
    const closed = nodeHeader(node, tree, s.doc).closed;
    const view = viewChoice(this.source.screen(), { node, closed, wide, note: true, title: this.columnTitle, branches: hasSubprojects(node, tree, s.doc), rows: this.rows, split: this.split() });
    return { filter: this.filterOf(node, tree, s.doc, false), view, panel: null, plus: plusOf(view.mode, false), topRow: false, searchPaths: searchShowsPaths(node), place: funnelPlaceOf(this.source.screen().place, this.split()) };
  }
  /** The view before the first read: the device's state alone (`firstViewOf`). */
  firstView(wide, note) {
    const state = this.source.screen();
    return firstViewOf(state, wide, note, this.columnTitle, hasSubprojects(state.selected, this.source.tree(), null), this.rows, this.split());
  }
  /** The device's Subprojects setting (`subprojectsOn`): what every filtered read and write goes by. */
  subprojects() {
    return subprojectsOn(this.source.screen());
  }
  /** Whether `filter` hides `item`'s task from the screen: a subtask goes by its top task. */
  filterHidesRead(item2, filter) {
    return { reads: filter !== null, tidies: true, missing: () => false, answer: (s) => s ? this.filterHides(s, item2, filter) : false };
  }
  /** Where a found task is shown in `at`'s view (`TaskService.foundAt`). */
  foundAtRead(item2, at) {
    return { reads: true, tidies: true, answer: (s) => this.foundAt(s, item2, at) };
  }
  foundAt(s, item2, at) {
    const screen = this.screenOf(s, item2);
    const tree = projectTreeOf(s.doc);
    const closed = at.node !== null && nodeHeader(at.node, tree, s.doc).closed;
    const view = viewChoice(this.source.screen(), { node: at.node, closed, wide: at.wide, note: at.note, title: this.columnTitle, branches: hasSubprojects(at.node, tree, s.doc), rows: this.rows, split: this.split() });
    if (screen.kind === "list" && screen.list === "done" && !view.ribbon) return { kind: "full" };
    return { kind: "screen", screen, clearsFilter: this.filterHides(s, item2, at.node) };
  }
  filterHides({ doc }, item2, filter) {
    const shows = this.shownTest(filter, doc);
    const entry = this.rules.named(doc, item2.key) ?? doc.find(item2.key.section, item2.key.index, item2.key.path);
    if (shows === null || !entry) return false;
    const top = entry.path.length === 0 ? entry : doc.find(entry.section, entry.index, []);
    return top !== void 0 && !shows(top);
  }
  /**
   * Which tasks at the top of their trees `filter` lets through, each with its whole tree: the node's (`filterTest`), and
   * under a topic's context only the trees holding a task of the topic (`topicShows`), both at once; null: every one.
   */
  shownTest(filter, doc) {
    const tree = projectTreeOf(doc);
    const node = filterNode(filter, tree);
    const found = topicFound(filter, this.source.screen());
    const byNode = node === null ? null : filterTest(node, tree, doc, this.subprojects());
    const byTopic = found === null ? null : topicShows(found);
    if (byNode === null || byTopic === null) return byNode ?? byTopic;
    return (entry) => byNode(entry) && byTopic(entry);
  }
  filterOf(node, tree, doc, clearable) {
    const { title, menu, project } = nodeHeader(node, tree, doc);
    const topic = topicFound(node, this.source.screen()) === null ? null : this.source.screen().topic;
    return { node, title: topic?.text ?? title, menu: topic ? null : menu, clearable, project, emptyLabel: PROJECTS_WORDS.noTasks };
  }
  labelLevels() {
    return usableLabels(this.settings.get().labels);
  }
  draftMarks(labels) {
    return draftMarksOf(labels, this.labelLevels());
  }
  isBlank(text) {
    return this.rules.isBlank(text);
  }
  /** The screen of `date`, under `filter`: the file tidied for today first; without a file, the empty screen. */
  screenRead(date, filter) {
    return { reads: true, tidies: true, missing: () => this.missingScreen(date), answer: (s) => this.screen(s, date, filter) };
  }
  /** The screen of `date`, only the tasks `filter` lets through (`TaskService.screen`). */
  screen(s, date, filter) {
    const { doc, today, boundary } = s;
    const { shows, item: item2 } = this.filtered(s, filter);
    const shown3 = (entries) => entries.filter(shows).map(item2);
    const day = { date, list: shown3(dayList(doc, date, today, boundary)), slotted: shown3(slottedOn(doc, date, boundary)) };
    const sections = this.listSections(s);
    const parts = doc.soonSplit() ? { soonFar: shown3(soonWithoutDate(doc, "soonFar")), soonNear: shown3(soonWithoutDate(doc, "soonNear")) } : {};
    const view = { soon: shown3(soonWithoutDate(doc)), ...parts, inbox: shown3(inboxList(doc)), backlog: shown3(backlogList(doc)) };
    return {
      day,
      ...view,
      done: shown3(doc.tasks("done")),
      sections,
      offer: this.offerOf(s, date, sections),
      missing: false,
      calendars: true,
      projectTree: new ProjectIndex(projectTreeOf(doc)).known(),
      titleDrops: this.titleDrops(date)
    };
  }
  /**
   * What a drop on each column's title means: into its list; a day without sections, its end. A Soon the screen does not
   * draw (a part while Soon is whole, Soon while it is split) means the Soon drawn in its place: Soon, or the near part.
   */
  titleDrops(date) {
    const title = (list, day2) => ({ kind: "title", list, date: day2 });
    const day = this.columnSections("day", date);
    const split3 = this.split();
    return {
      day: day ? title(day.list, day.date) : { kind: "list", column: "day", before: null },
      soon: title(split3 ? "soonNear" : "soon", null),
      soonFar: title(split3 ? "soonFar" : "soon", null),
      soonNear: title(split3 ? "soonNear" : "soon", null),
      inbox: title("inbox", null),
      backlog: title("backlog", null)
    };
  }
  /** The screen without a tasks file: nothing in any list, and no calendars beside nothing. */
  missingScreen(date) {
    const parts = this.split() ? { soonFar: [], soonNear: [] } : {};
    const none2 = { inbox: [], backlog: [], soon: [], ...parts, now: [] };
    return {
      day: { date, list: [], slotted: [] },
      soon: [],
      ...parts,
      inbox: [],
      backlog: [],
      done: [],
      sections: none2,
      offer: { lists: none2, ungrouped: this.settings.get().groups.ungrouped },
      missing: true,
      calendars: false,
      projectTree: [],
      titleDrops: this.titleDrops(date)
    };
  }
  /** The day's list and timeline, only the tasks `filter` lets through: `screen(s, date, filter).day`. */
  dayView(s, date, filter) {
    return this.screen(s, date, filter).day;
  }
  /** Every task of each list, each with its subtasks, Today's and Soon's columns as `screen` draws them on today but for the tasks put off (Decide later), and today, the file tidied first: what the assistant reads. No file: everything empty. */
  listedRead() {
    const lists = (of) => Object.fromEntries(this.searchOrder().map((key) => [key, of(key)]));
    return {
      reads: true,
      tidies: true,
      missing: () => ({ today: this.today(), lists: lists(() => []), columns: { today: [], soon: [] } }),
      answer: (s) => {
        const item2 = this.itemOf(s.today, s.doc);
        const screen = this.screen(s, s.today);
        const columns = { today: [...screen.day.list.filter((task) => task.decideLater === null), ...screen.day.slotted], soon: [...screen.soon, ...screen.soonFar ?? [], ...screen.soonNear ?? []] };
        return { today: s.today, lists: lists((key) => s.doc.tasks(key).map(item2)), columns };
      }
    };
  }
  /** Soon's tasks without a date; split, the far part's then the near part's. */
  soonWithoutDateView({ doc, today }) {
    const parts = doc.soonSplit() ? ["soonFar", "soonNear"] : [];
    return [...soonWithoutDate(doc), ...parts.flatMap((part2) => soonWithoutDate(doc, part2).filter((e) => e.section === part2))].map(this.itemOf(today, doc));
  }
  inboxView({ doc, today }) {
    return inboxList(doc).map(this.itemOf(today, doc));
  }
  backlogView({ doc, today }) {
    return backlogList(doc).map(this.itemOf(today, doc));
  }
  doneView({ doc, today }) {
    return doc.tasks("done").map(this.itemOf(today, doc));
  }
  sectionOffer(s, date) {
    return this.screen(s, date).offer;
  }
  /** The sections the menus offer on the screen. */
  offerOf({ doc, today, boundary }, date, sections) {
    const { presets, ungrouped } = this.settings.get().groups;
    const parts = doc.soonSplit() ? ["soonFar", "soonNear"] : [];
    const shown3 = [...dayList(doc, date, today, boundary), ...soonWithoutDate(doc), ...parts.flatMap((part2) => soonWithoutDate(doc, part2)), ...inboxList(doc), ...backlogList(doc)].filter((entry) => entry.task.decideLater === null);
    const names = (list) => offeredNames(shownSections(shown3.filter((entry) => entry.section === list).map((entry) => entry.group), sections[list] ?? []), presets, ungrouped);
    const partNames = Object.fromEntries(parts.map((part2) => [part2, names(part2)]));
    return { lists: { now: names("now"), soon: names("soon"), ...partNames, inbox: names("inbox"), backlog: names("backlog") }, ungrouped };
  }
  /** Each list's sections; Soon's parts' only while it is split. */
  listSections({ doc }) {
    const lists = GROUPED_LISTS.filter((list) => doc.soonSplit() || list !== "soonFar" && list !== "soonNear");
    return Object.fromEntries(lists.map((list) => [list, sectionsOf3(doc, list)]));
  }
  /** The lists a search walks and the assistant reads: Soon's parts only while it is split. */
  searchOrder() {
    return this.split() ? SEARCH_ORDER : SEARCH_ORDER.filter((key) => key !== "soonFar" && key !== "soonNear");
  }
  /** A query that finds nothing reads no file. */
  searchRead(query) {
    return { reads: FuzzyQuery.of(query) !== null, answer: (s) => this.search(s, query) };
  }
  /** Every task the query finds, each with its project's path. */
  search(s, query) {
    const fuzzy = FuzzyQuery.of(query);
    if (!fuzzy || !s) return [];
    const { doc, today } = s;
    const item2 = this.itemOf(today, doc);
    const ranked = [];
    const visit = (entry) => {
      const titleText = plainText(entry.task.text);
      const title = fuzzy.match(titleText);
      const markdown = descriptionMarkdown(entry);
      const descriptionText = markdown === null ? "" : plainDescription(markdown);
      const description = descriptionText === "" ? null : fuzzy.matchWords(descriptionText);
      const found = item2(entry);
      const named = entry.path.length > 0 ? [] : found.projects.map((p) => ({ text: p.name, match: fuzzy.matchWords(p.name) }));
      const hitProject = named.find((p) => p.match !== null) ?? null;
      const projectText = hitProject?.text ?? "";
      const project = hitProject?.match ?? null;
      if (title || description || project) {
        const hit = {
          item: { ...found, card: ownCard(found) },
          title: title ? prefixedParts(found.labels, matchParts(titleText, title.found)) : [],
          project: project ? matchParts(projectText, project.found) : null,
          projectPath: found.project?.path ?? null,
          description: description ? snippetParts(descriptionText, description.found) : null
        };
        ranked.push({ hit, title, description: description ?? project });
      }
      for (const sub of entry.subtasks) if (isOpen(sub.task.status)) visit(sub);
    };
    const groups = [];
    for (const list of SEARCH_ORDER) {
      ranked.length = 0;
      for (const entry of doc.tasks(list)) visit(entry);
      if (ranked.length > 0) groups.push({ list, hits: ranked.sort(byQuality).map((r) => r.hit) });
    }
    return groups;
  }
  screenOf({ doc, today, boundary }, item2) {
    const top = item2.isSubtask ? doc.find(item2.key.section, item2.key.index, []) : void 0;
    return top ? taskScreen(top.section, dayOfTask(top.section, top.task, today, boundary)) : taskScreen(item2.list, item2.day);
  }
  findIn(items, key) {
    for (const item2 of items) {
      if (key.id !== void 0 && item2.id !== void 0 ? item2.id === key.id : samePlace(item2.key, key)) return item2;
      const inner = this.findIn(item2.subtasks, key);
      if (inner) return inner;
    }
    return null;
  }
  find({ doc, today }, key, text) {
    const named = this.rules.named(doc, key);
    if (named !== void 0) return named ? this.itemAt(doc, named, today) : null;
    const atPlace = doc.find(key.section, key.index, key.path);
    const alike = flatten(doc.allTasks()).filter((entry2) => entry2.raw === key.raw);
    const entry = atPlace?.raw === key.raw ? atPlace : alike.length === 1 ? alike[0] : atPlace?.task.text === text ? atPlace : void 0;
    return entry ? this.itemAt(doc, entry, today) : null;
  }
  /** The tasks the keys name as the file has them, in their order; throws StaleTaskError when one is gone. */
  itemsAt({ doc, today, boundary }, keys) {
    const levels = this.itemLevels(new ProjectIndex(projectTreeOf(doc)));
    return keys.map((key) => {
      const entry = this.rules.entryOf(doc, key);
      const parent = entry.path.length > 0 ? doc.find(entry.section, entry.index, entry.path.slice(0, -1)) ?? null : null;
      return toItem(entry, today, levels, parent, boundary, null, wholeTaskOf(doc, entry));
    });
  }
  /** The task at `place` in `doc` as the UI sees it, with the task it sits under; null when none stands there. */
  itemAt(doc, place, today) {
    const entry = doc.find(place.section, place.index, place.path);
    if (!entry) return null;
    const parent = place.path.length > 0 ? doc.find(place.section, place.index, place.path.slice(0, -1)) ?? null : null;
    return toItem(entry, today, this.itemLevels(new ProjectIndex(projectTreeOf(doc))), parent, this.rules.moment().boundary, null, wholeTaskOf(doc, entry));
  }
  /** The task's line in the file once tidied for today, from 0. */
  lineOfRead(key) {
    return { reads: true, tidies: true, answer: (s) => this.lineOf(s.text, key) };
  }
  /** Where the task stands in `text` as it is, untidied: the line its id has there (`TaskService.storedLine`). */
  storedLine(item2, text) {
    const doc = this.rules.parse(text);
    const entry = flatten(doc.allTasks()).find((e) => e.id === item2.id);
    return entry ? { section: entry.section, line: doc.lineOf(entry), raw: entry.raw } : null;
  }
  /** The task's line in the file as it stands, unnormalized, from 0. */
  lineOf(text, key) {
    const doc = this.rules.parse(text);
    return doc.lineOf(this.rules.entryOf(doc, key));
  }
  placementOf(item2) {
    const { today, boundary } = this.rules.moment();
    return placementOfTask(item2.key.section, item2, today, boundary);
  }
  dayColumn(date) {
    return dayColumn(date, this.today(), this.split() ? "soonNear" : "soon");
  }
  columnSections(column, date) {
    if (column !== "day") return { list: column, date: null };
    const { list, date: day, sections } = this.dayColumn(date);
    return sections ? { list, date: day } : null;
  }
  placementOfDay(date) {
    return placementOfDay(date, this.today());
  }
  placementOfColumn(column, date) {
    return column === "day" ? this.placementOfDay(date) : { kind: column };
  }
  /** The list `column` of `screen` draws: its tasks as the screen read them, in the sections it shows on the screen's day. */
  columnView(screen, column) {
    const sections = this.columnSections(column, screen.day.date);
    const items = column === "day" ? screen.day.list : screen[column] ?? [];
    return { sections, ...listView(items, sections !== null, sections ? screen.sections[sections.list] ?? [] : [], this.settings.get().groups.ungrouped) };
  }
  /** Where Max sees the task, a subtask's its task's (`placeOfTask`), as the screens and By project's stage mark say it. */
  placeOf({ doc, today, boundary }, item2) {
    const top = item2.isSubtask ? doc.find(item2.key.section, item2.key.index, []) : void 0;
    if (top) return placeOfTask(top.section, top.task, isOpen(top.task.status), today, boundary);
    return placeOfTask(item2.list, item2, item2.open, today, boundary);
  }
  /** A block of `day`'s timeline rides the now line. */
  ridesNow(item2, day) {
    return this.timeline().ridesNow(slotted(item2), day);
  }
  /**
   * The node of the project `name` names; none with the closest names: those the search's match finds, best first, then
   * those a typo or two apart (`lettersApart`), nearest first.
   */
  projectNodeNamed({ doc }, name) {
    const tree = projectTreeOf(doc);
    const found = tree.find(name);
    if (found) return { node: projectNodeOf(found.node.name), candidates: [] };
    const query = FuzzyQuery.of(name);
    const names = tree.all().map((p) => p.node.name);
    const matched = query === null ? [] : names.map((n) => ({ name: n, match: query.match(n) })).filter((s) => s.match !== null);
    const fuzzy = matched.sort((a, b) => b.match.score - a.match.score).map((s) => s.name);
    const typos = names.map((n) => ({ name: n, apart: lettersApart(name, n) })).filter((t) => t.apart <= Math.max(MOST_TYPOS, Math.floor(name.length / TYPO_SHARE)) && !fuzzy.includes(t.name)).sort((a, b) => a.apart - b.apart).map((t) => t.name);
    return { node: null, candidates: [...fuzzy, ...typos].slice(0, MOST_CANDIDATES) };
  }
  /** Every open task once, under `filter`, in the funnel's order, each with its place. */
  openTasksRead(filter) {
    return { reads: true, tidies: true, missing: () => [], answer: (s) => this.openTasks(s, filter) };
  }
  openTasks(s, filter) {
    const { doc, today, boundary } = s;
    const { shows, item: item2 } = this.filtered(s, filter);
    const open = OPEN_ORDER.flatMap((list) => doc.tasks(list)).filter((entry) => isOpen(entry.task.status) && shows(entry));
    const placed2 = open.map((entry) => ({ item: item2(entry), place: placeOfTask(entry.section, entry.task, true, today, boundary) }));
    return placed2.map((p, i) => ({ p, i, rank: funnelRank(p.place) })).sort((a, b) => a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.i - b.i).map(({ p }) => p);
  }
  /** A live project's closed tasks By project; none for a done project or a name the tree lacks. */
  projectHistoryRead(node) {
    return { reads: true, tidies: true, missing: () => [], answer: (s) => this.projectHistory(s, node) };
  }
  projectHistory(s, node) {
    const { doc, today, boundary } = s;
    const tree = projectTreeOf(doc);
    const levels = this.itemLevels(new ProjectIndex(tree), false);
    return projectHistory({ doc, tree, today, boundary, state: this.source.screen(), item: (entry) => toItem(entry, today, levels, null, boundary), listName: (list) => this.listName(list), node }, node);
  }
  /** Soon is split in two parts. */
  split() {
    return this.settings.get().soonSplit;
  }
  soonPart(item2) {
    return item2.list === "soonFar" || item2.list === "soonNear" ? item2.list : null;
  }
  /** The funnel as the screens draw it under the settings (`TaskService.funnel`). */
  funnel() {
    return funnelModel(this.settings.get());
  }
  listName(list) {
    return this.settings.get().sections[list];
  }
  placementTitle(placement) {
    return placement.kind === "date" ? dayMonth(placement.date) : this.listName(placement.kind);
  }
  dayOfPlacement(placement) {
    return dayOfPlacement(placement, this.today());
  }
  menu(item2, from, screen) {
    const offer = menuOffer([from], screen, (column, date) => this.columnSections(column, date));
    return oneTaskMenu(item2, screen.today, this.labelLevels(), offer, from, this.projectChoices(screen), this.placementOf(item2), entryPlaces(this.split()), this.assistant(), this.handoffs([item2], screen.today));
  }
  bulkMenu(picked2, screen) {
    const offer = menuOffer(picked2.map((p) => p.from), screen, (column, date) => this.columnSections(column, date));
    return bulkMenuOf(picked2.map((p) => p.item), screen.today, this.labelLevels(), offer, this.projectChoices(screen), picked2.map((p) => p.from), picked2.map((p) => this.placementOf(p.item)), entryPlaces(this.split()), this.handoffs(picked2.map((p) => p.item), screen.today));
  }
  /** A menu's hand-offs to Claude for its own tasks (a folded card's whole task), their places named as Max sees them. */
  handoffs(items, today) {
    return menuHandoffs(items, { placement: (item2) => this.placementOf(item2), listName: (list) => this.listName(list), today }, this.discussHost());
  }
  carried(lifted2, picked2) {
    return carriedWith(lifted2, picked2);
  }
  fullTree(item2) {
    return fullTree(item2);
  }
  shownSpan(item2, day) {
    return this.timeline().shown(slotted(item2), day);
  }
  dropSpan(item2, from, start3) {
    return droppedSpan(start3, from === "timeline" ? item2?.durationMin ?? null : null);
  }
  newSlot(day, start3) {
    return this.rules.moment().boundary.slotAt(day, droppedSpan(start3, null).start, null);
  }
  stretch(item2, day, edge, minute) {
    return this.timeline().stretched(slotted(item2), day, edge, minute);
  }
  resizedSlot(item2, day, edge, minute, minDurationMin) {
    return this.timeline().resized(slotted(item2), day, edge, minute, minDurationMin);
  }
  /** Whether `to` takes the tasks carried from `origins` (`takesDrop`); a place under a task reads that task. */
  takesRead(origins, to) {
    return { reads: to.kind === "nest", missing: () => false, answer: (s) => this.takes(s, origins, to) };
  }
  takes(s, origins, to) {
    return takesDrop(origins, to, (parent) => s ? this.originAt(s.doc, parent) : null);
  }
  /** Whether `column` on `day` opens a gap for every task carried from `origins` (`placesInGap`). */
  opensGaps(origins, column, day) {
    const grouped = this.columnSections(column, day) !== null;
    return origins.every((from) => placesInGap(column, from, grouped));
  }
  /** Every task of the file, its subtasks at every depth, as `screen` under `filter` draws it, by its id. */
  itemsRead(filter) {
    return { reads: true, missing: () => /* @__PURE__ */ new Map(), answer: (s) => this.itemsById(s, filter) };
  }
  itemsById(s, filter) {
    const { item: item2 } = this.filtered(s, filter);
    const byId = /* @__PURE__ */ new Map();
    const visit = (found) => {
      byId.set(found.id, found);
      found.allSubtasks.forEach(visit);
    };
    for (const list of SEARCH_ORDER) s.doc.tasks(list).forEach((entry) => visit(item2(entry)));
    return byId;
  }
  originAt(doc, key) {
    const entry = this.rules.found(doc, key);
    return entry ? originOf({ list: entry.section, slot: entry.task.slot, dueDate: entry.task.dueDate }) : null;
  }
  /** The timeline's rules by the clock and the day's boundary now. */
  timeline() {
    return new TimelineSpans(this.rules.moment().boundary, this.clock.now());
  }
  /**
   * What a read under `filter` shows (`TaskService.screen`'s filter): which tasks the node lets through, a subtask with its
   * task, and how each is drawn, without the folder mark under a project.
   */
  filtered({ doc, today }, filter) {
    const node = filterNode(filter, projectTreeOf(doc));
    const shows = this.shownTest(filter, doc) ?? (() => true);
    return { shows, item: this.itemOf(today, doc, node === null || projectOfNode(node) === null) };
  }
  /** The item of a task of `doc`, its subtasks below it, its projects as `doc`'s tree has them; `mark`, the card shows the folder mark. */
  itemOf(today, doc, mark = true) {
    const levels = this.itemLevels(new ProjectIndex(projectTreeOf(doc)), mark);
    const { boundary } = this.rules.moment();
    return (entry) => toItem(entry, today, levels, null, boundary, null, wholeTaskOf(doc, entry));
  }
  itemLevels(index, mark = true) {
    const settings = this.settings.get();
    return itemLevels(usableLabels(settings.labels), (name) => index.refOf(name, mark), this.labelPrefixes);
  }
  /** The projects the Project page offers, each with its depth: the screen's when it gives them, else the tree read last. */
  projectChoices(screen) {
    const known = screen?.projects ?? new ProjectIndex(this.source.tree()).known();
    return known.map((project) => ({ project, depth: project.path.length - 1 }));
  }
  today() {
    return this.rules.today();
  }
};
function plusOf(mode, panel) {
  if (mode !== "byProject") return { tap: "newTask", list: "funnel", tree: panel };
  return { tap: "inPlace", list: panel ? null : "projects", tree: panel };
}

// core/application/landing.ts
function landingOf(screen, id, day, timeline) {
  const span = (item2) => timeline.shown({ slot: item2.slot, open: item2.open }, day);
  const block = screen.day.slotted.find((item2) => item2.id === id);
  if (block) {
    const shown3 = span(block);
    return { kind: "timeline", id, item: block, span: shown3, ridesNow: timeline.ridesNow({ slot: block.slot, open: block.open }, day), slotted: screen.day.slotted.map((item2) => ({ id: item2.id, span: span(item2) })) };
  }
  const columns = [["day", screen.day.list], ["soon", screen.soon], ["soonFar", screen.soonFar ?? []], ["soonNear", screen.soonNear ?? []], ["inbox", screen.inbox], ["backlog", screen.backlog], ["done", screen.done]];
  for (const [column, items] of columns) {
    const card = items.find((item2) => item2.id === id);
    if (card) return { kind: "list", id, item: card, column, group: drawnGroup(card), index: items.filter((item2) => drawnGroup(item2) === drawnGroup(card)).indexOf(card) };
    for (const top of items) {
      const under = subtaskOf(top, id);
      if (under) return under;
    }
  }
  return { kind: "away", id, item: null };
}
function subtaskOf(parent, id) {
  const index = parent.subtasks.findIndex((sub) => sub.id === id);
  if (index >= 0) return { kind: "subtask", id, item: parent.subtasks[index], parent: parent.id, index };
  for (const sub of parent.subtasks) {
    const deeper = subtaskOf(sub, id);
    if (deeper) return deeper;
  }
  return null;
}

// core/application/TaskWrites.ts
function namedIn(change2, clean) {
  return clean === null || !change2 ? null : change2.after.projectTree().find(clean)?.node.name ?? null;
}
var nothing = (operation) => ({ operation, answer: () => void 0 });
var TaskWrites = class {
  constructor(rules, reads, random) {
    this.rules = rules;
    this.reads = reads;
    this.random = random;
  }
  createInList(date, text) {
    return nothing(this.rules.createInList(date, text));
  }
  createInSoon(text) {
    return nothing(this.rules.createInSoon(text));
  }
  createAtTime(date, start3, text) {
    return nothing(this.rules.createAtTime(date, start3, text));
  }
  createInPlace(text, place, repeat, labels = [], project, filter, description) {
    const write = this.createWithId(text, place, repeat, labels, project, filter, description);
    return { operation: write.operation, answer: (change2) => write.answer(change2)?.key ?? null };
  }
  createWithId(text, place, repeat, labels = [], project, filter, description) {
    return {
      operation: this.rules.withDescription(
        place.kind === "projects" ? this.createInProjects(text, place, repeat, labels, project) : filter !== null && filter !== void 0 && !this.rules.isBlank(text) ? (doc, today, settings, boundary) => this.rules.placeNew(text, this.shownPlace(doc, place, this.reads.shownTest(filter, doc), today, boundary), repeat, labels, project)(doc, today, settings, boundary) : this.rules.createInPlace(text, place, repeat, labels, project),
        description
      ),
      answer: (change2) => {
        const created = change2?.after.insertedSince(change2.before);
        return created ? { key: keyOf(created), id: created.id } : null;
      }
    };
  }
  /** A task typed in the Projects list: its place read off the screen as the file then stands (`projectsNewPlace`). */
  createInProjects(text, place, repeat, labels, project) {
    if (this.rules.isBlank(text)) return null;
    return (doc, today, settings, boundary) => {
      const view = this.reads.projectsScreen({ text: "", doc, today, boundary }, place.node);
      const at = projectsNewPlace(view, doc, (key) => this.rules.entryOf(doc, key), place, today);
      return this.rules.placeNew(text, at, repeat, labels, project)(doc, today, settings, boundary);
    };
  }
  create(draft, slot) {
    return nothing(this.rules.create(draft, slot));
  }
  createSubtask(parent, draft) {
    return nothing(this.rules.createSubtask(parent, draft));
  }
  firstStep(key, text) {
    return nothing(this.rules.firstStep(key, text));
  }
  stepSubtask(key, text) {
    return nothing(this.rules.stepSubtask(key, text));
  }
  edit(s, key, draft) {
    const edit = this.rules.edit(key, draft);
    if (!edit || !this.rules.editChanges(s, key, draft)) return { operation: null, answer: () => null };
    return {
      operation: edit.operation,
      answer: (change2) => {
        const place = edit.place();
        if (!change2 || !place || change2.before.serialize() === change2.after.serialize()) return null;
        return this.reads.itemAt(change2.after, place, this.rules.today());
      }
    };
  }
  keepTyped(key, draft, was) {
    return nothing(this.rules.keepTyped(key, draft, was));
  }
  setStatus(key, status) {
    return nothing(this.rules.setStatus(key, status));
  }
  toggleDone(key) {
    return nothing(this.rules.toggleDone(key));
  }
  setDueDate(key, date) {
    return nothing(this.rules.setDueDate(key, date));
  }
  setLabels(key, labels) {
    const all2 = this.setLabelsAll([{ key, labels }]);
    return { operation: all2.operation, answer: (change2) => all2.answer(change2)[0] ?? null };
  }
  setLabelsAll(steps) {
    if (steps.length === 0) return { operation: null, answer: () => [] };
    const labelled = this.rules.setLabelsAll(steps);
    return {
      operation: labelled.operation,
      answer: (change2) => {
        if (!change2) return steps.map(() => null);
        const today = this.rules.today();
        return labelled.places().map((place) => place ? this.reads.itemAt(change2.after, place, today) : null);
      }
    };
  }
  setProject(keys, project) {
    return nothing(this.rules.setProject(keys, project));
  }
  /** Each task as it then stands, found by its id, in the order given; null for one gone. */
  toggleProject(keys, name) {
    return {
      operation: this.rules.toggleProject(keys, name),
      answer: (change2) => {
        if (!change2) return keys.map(() => null);
        const today = this.rules.today();
        return keys.map((key) => this.itemAfter(change2, key, today));
      }
    };
  }
  /** The task `key` names, as `change` left it, wherever it stands now; null when it is gone. */
  itemAfter(change2, key, today) {
    const entry = change2.after.byId(this.rules.entryOf(change2.before, key).id);
    return entry ? this.reads.itemAt(change2.after, entry, today) : null;
  }
  /**
   * «New project…»: the project as the tree has it after the write (the one of that name it had), or null for a name of
   * nothing and for a folder's name, which no task may be given: an answer is always a project to pick.
   */
  newProject(name, keys) {
    const operation = this.rules.newProject(name, keys);
    return {
      operation,
      answer: (change2) => {
        const made = operation === null ? null : namedIn(change2, this.rules.cleanName(name));
        return made === null || isFolder(change2.after, made) ? null : made;
      }
    };
  }
  dropOnProject(cards, to) {
    return nothing(this.rules.dropOnProject(cards, to));
  }
  /** Funnel cards let go on the tree: each shown under the project `filter` shows it by (`shownUnder`), then as `dropOnProject`. */
  dropTasksOnProject(keys, to, filter) {
    if (keys.length === 0) return nothing(null);
    return nothing((doc, today, settings, boundary) => {
      const tree = projectTreeOf(doc);
      const node = filterNode(filter, tree);
      const cards = keys.map((key) => ({ key, from: shownUnder(this.rules.entryOf(doc, key), node, tree, doc, this.reads.subprojects()) }));
      const operation = this.rules.dropOnProject(cards, to);
      return operation ? operation(doc, today, settings, boundary) : doc;
    });
  }
  /** The project made, as the tree has it; null when nothing was written. */
  createProject(name, place) {
    const operation = this.rules.createProject(name, place);
    return { operation, answer: (change2) => operation === null || !change2 || change2.after.serialize() === change2.before.serialize() ? null : namedIn(change2, this.rules.cleanName(name)) };
  }
  moveProject(name, place) {
    return nothing(this.rules.moveProject(name, place));
  }
  /** Whether the rename wrote. */
  renameProject(from, to) {
    const operation = this.rules.renameProject(from, to);
    return { operation, answer: (change2) => change2 !== null && change2.after.serialize() !== change2.before.serialize() };
  }
  deleteProject(name) {
    return nothing(this.rules.deleteProject(name));
  }
  /** Whether the project's folder mark changed. */
  setProjectFolder(name, folder) {
    const operation = this.rules.setProjectFolder(name, folder);
    return { operation, answer: (change2) => change2 !== null && change2.after.serialize() !== change2.before.serialize() };
  }
  setProjectNote(name, link2) {
    return nothing(this.rules.setProjectNote(name, link2));
  }
  setReminder(key, reminder) {
    return nothing(this.rules.setReminder(key, reminder));
  }
  /** No task picked reads and writes nothing. */
  toggleLabel(keys, name) {
    return {
      reads: keys.length > 0,
      answer: (s) => {
        if (!s) return { operation: null, answer: () => [] };
        const all2 = this.setLabelsAll(toggledLabels(this.reads.itemsAt(s, keys), name));
        return { operation: all2.operation, answer: (change2) => all2.answer(change2).slice(0, keys.length) };
      }
    };
  }
  removeDue(s, keys) {
    const steps = this.reads.itemsAt(s, keys).flatMap((item2) => item2.can.removeDue ? [{ key: item2.key, change: { kind: "dueDate", date: null } }] : []);
    if (steps.length === 0) return nothing(null);
    if (keys.length === 1) return this.setDueDate(steps[0].key, null);
    return this.applyAll(steps);
  }
  pickStatus(keys, id) {
    const status = tileStatus(id);
    if (keys.length === 1) return status === null ? this.stop(keys[0]) : nothing(this.rules.pickStatus(keys[0], status));
    return this.applyAll(keys.map((key) => ({ key, change: status === null ? { kind: "stop" } : { kind: "status", status } })));
  }
  postponeAll(s, keys, date) {
    const steps = this.reads.itemsAt(s, keys).flatMap((item2) => item2.can.postpone ? [{ key: item2.key, change: { kind: "postpone", date } }] : []);
    if (steps.length === 0) return nothing(null);
    if (keys.length === 1) return this.postpone(steps[0].key, date);
    return this.applyAll(steps);
  }
  sendTo(s, keys, placement) {
    const steps = this.reads.itemsAt(s, keys).flatMap((item2) => item2.can.postpone && !item2.isSubtask ? [{ key: item2.key, change: { kind: "place", placement } }] : []);
    return steps.length === 0 ? nothing(null) : this.applyAll(steps);
  }
  decideLater(keys, date) {
    return nothing(this.rules.decideLater(keys, date, keys.map(() => this.random.next())));
  }
  setRepeatAll(s, picked2, rule) {
    const keys = this.rules.wholeKeys(s.doc, picked2);
    const steps = this.reads.itemsAt(s, keys).flatMap((item2) => item2.repeatable ? [{ key: item2.key, change: { kind: "repeat", rule } }] : []);
    if (steps.length === 0) return nothing(null);
    if (keys.length === 1) return this.setRepeat(steps[0].key, rule);
    return this.applyAll(steps);
  }
  removeAll(keys) {
    if (keys.length === 1) return this.remove(keys[0]);
    return this.applyAll(keys.map((key) => ({ key, change: { kind: "remove" } })));
  }
  setCollapsed(key, collapsed) {
    return nothing(this.rules.setCollapsed(key, collapsed));
  }
  toggleCollapsed(key) {
    return nothing(this.rules.toggleCollapsed(key));
  }
  unfoldAbove(key) {
    return nothing(this.rules.unfoldAbove(key));
  }
  /** What showing a found task writes first: a subtask's tasks show their subtasks; a task, nothing. */
  revealUnfold(item2) {
    return nothing(item2.isSubtask ? this.rules.unfoldAbove(item2.key) : null);
  }
  setRepeat(key, rule) {
    return nothing(this.rules.setRepeat(key, rule));
  }
  stop(key) {
    return nothing(this.rules.stop(key));
  }
  rename(s, key, text) {
    if (!this.rules.renameChanges(s.doc, key, text)) return { operation: null, answer: () => null };
    return { operation: this.rules.rename(key, text), answer: (change2) => change2 && this.itemAfter(change2, key, s.today) };
  }
  addSubtasks(s, key, texts) {
    return { operation: this.rules.addSubtasks(key, texts), answer: (change2) => change2 && this.itemAfter(change2, key, s.today) };
  }
  editDescription(key, edit) {
    return nothing(this.rules.editDescription(key, edit));
  }
  setDescription(key, markdown) {
    return nothing(this.rules.setDescription(key, markdown));
  }
  addContext(key, text) {
    return nothing(this.rules.addContext(key, text));
  }
  remove(key) {
    return nothing(this.rules.remove(key));
  }
  moveBefore(key, before, date) {
    return nothing(this.rules.moveBefore(key, before, date));
  }
  nest(key, parent, before) {
    return nothing(this.rules.nest(key, parent, before));
  }
  setSlot(key, slot) {
    return nothing(this.rules.setSlot(key, slot));
  }
  /** A drop on the timeline of `day` at `start`: the task's own duration from the file when it came from the timeline. */
  toTime(s, key, from, start3, day) {
    const { slot } = this.rules.entryOf(s.doc, key).task;
    const span = droppedSpan(start3, from === "timeline" && slot && slot.end !== null ? slot.end - slot.start : null);
    return this.setSlot(key, s.boundary.slotAt(day, span.start, span.end));
  }
  resize(s, key, day, edge, minute, minDurationMin) {
    const { slot, status } = this.rules.entryOf(s.doc, key).task;
    const next = slot && this.reads.timeline().resized({ slot, open: isOpen(status) }, day, edge, minute, minDurationMin);
    if (!next) return { operation: null, answer: () => false };
    return { operation: this.rules.setSlot(key, next), answer: () => true };
  }
  clearSlot(key, place) {
    return nothing(this.rules.clearSlot(key, place));
  }
  moveToList(key, date) {
    return nothing(this.rules.moveToList(key, date));
  }
  moveToSoon(key, date) {
    return nothing(this.rules.moveToSoon(key, date));
  }
  postpone(key, date) {
    return nothing(this.rules.postpone(key, date));
  }
  moveToEnd(key, section) {
    return nothing(this.rules.moveToEnd(key, section));
  }
  moveToGroup(key, list, group, before, date) {
    return nothing(this.rules.moveToGroup(key, list, group, before, date));
  }
  createGroup(key, list, name, date) {
    return nothing(this.rules.createGroup(key, list, name, date));
  }
  toSection(s, keys, name) {
    const steps = keys.flatMap((key2) => {
      const change3 = this.rules.sectionChange(this.rules.entryOf(s.doc, key2), name);
      return change3 ? [{ key: key2, change: change3 }] : [];
    });
    if (steps.length === 0) return nothing(null);
    if (keys.length !== 1) return this.applyAll(steps);
    const { key, change: change2 } = steps[0];
    if (change2.kind === "moveToGroup") return this.moveToGroup(key, change2.list, change2.group, change2.before, change2.date);
    if (change2.kind === "createGroup") return this.createGroup(key, change2.list, change2.name, change2.date);
    return nothing(null);
  }
  moveGroup(list, group, place) {
    return nothing(this.rules.moveGroup(list, group, place));
  }
  /** The screen of `day` once `moveGroup(list, group, place)` is written, writing nothing: the move tried over the file as read, as `dropPreview` tries a drop. */
  groupPreview(list, group, place, day, filter) {
    const move = this.moveGroup(list, group, place);
    return {
      reads: true,
      answer: (s) => {
        const after = move.operation ? this.rules.trial(s.doc, move.operation).after : s.doc;
        return this.reads.screen({ text: after.serialize(), doc: after, today: s.today, boundary: s.boundary }, day, filter);
      }
    };
  }
  /** Reads first only when there is a name to write: a blank one or the section's own answers false at once. */
  renameGroup(list, group, name, day) {
    const operation = this.rules.renameGroup(list, group, name, day);
    return {
      reads: operation !== null,
      answer: (s) => {
        if (!operation || !s || operation(s.doc, s.today, this.rules.moment().settings, s.boundary) === s.doc) return { operation: null, answer: () => false };
        return { operation, answer: () => true };
      }
    };
  }
  removeGroup(list, group, day) {
    return nothing(this.rules.removeGroup(list, group, day));
  }
  createSection(name, place) {
    const made = this.rules.createSection(name, place);
    return {
      operation: made?.operation ?? null,
      answer: (change2) => {
        if (!made || !change2 || change2.after.serialize() === change2.before.serialize()) return null;
        return { list: made.list, group: made.group };
      }
    };
  }
  applyAll(steps) {
    return nothing(this.rules.applyAll(steps));
  }
  /**
   * What a drop means: the moves, and whether one of them sets a time and so reads the task's duration first. It answers
   * the tasks' keys as the file now has them, in their order; one not found again is left out.
   */
  drop(tasks, to, day, filter, carry) {
    const read = readDrop(to, (column) => this.reads.columnSections(column, day));
    const filtered = filter !== null && filter !== void 0 && read.kind === "group" && read.before === null;
    return {
      reads: filtered || read.kind === "title" || tasks.length === 1 && read.kind === "time",
      answer: (s) => {
        const moves = dropMoves(tasks, filtered && s ? this.shownDrop(s, read, filter, tasks) : read, day);
        return this.landed(tasks, this.opened(moves.kind === "one" ? this.moveOne(s, moves.key, moves.move) : this.applyAll(moves.steps), tasks, filter, carry));
      }
    };
  }
  /**
   * Where `drop` would leave the tasks, writing nothing: its operation tried over the file as read, and the screen of
   * `day` read over the result by the same code as the screen.
   */
  landing(tasks, to, day, filter, carry) {
    const preview = this.dropPreview(tasks, to, day, filter, carry);
    return { reads: true, answer: (s) => preview.answer(s).landings };
  }
  /** `landing`, with the whole screen the drop leaves and the text it is read from. */
  dropPreview(tasks, to, day, filter, carry) {
    const drop = this.drop(tasks, to, day, filter, carry);
    return {
      reads: true,
      answer: (s) => {
        const ids = tasks.map((task) => this.rules.entryOf(s.doc, task.key).id);
        const write = drop.answer(s);
        const after = write.operation ? this.rules.trial(s.doc, write.operation).after : s.doc;
        const text = after.serialize();
        const screen = this.reads.screen({ text, doc: after, today: s.today, boundary: s.boundary }, day, filter);
        const timeline = this.reads.timeline();
        return { landings: ids.map((id) => landingOf(screen, id, day, timeline)), screen, tasks: text };
      }
    };
  }
  /** A drop in the Projects list: the funnel's moves the screen as read gives it (`projectsDropSteps`), one write. */
  dropInProjects(cards, place, node) {
    return {
      reads: true,
      answer: (s) => {
        const steps = projectsDropSteps(this.reads.projectsScreen(s, node), s.doc, (key) => this.rules.entryOf(s.doc, key), cards, place, s.today);
        return this.landed(cards, this.applyAll(steps));
      }
    };
  }
  /** `dropInProjects` tried over the file as read: where each card lands on the Projects screen it leaves. */
  projectsDropPreview(cards, place, node) {
    const drop = this.dropInProjects(cards, place, node);
    return {
      reads: true,
      answer: (s) => {
        const ids = cards.map((card) => this.rules.entryOf(s.doc, card.key).id);
        const write = drop.answer(s);
        const after = write.operation ? this.rules.trial(s.doc, write.operation).after : s.doc;
        const text = after.serialize();
        const view = this.reads.projectsScreen({ text, doc: after, today: s.today, boundary: s.boundary }, node);
        return { landings: ids.map((id) => projectsLandingOf(view, id, place.kind === "task" ? place.group : void 0)), view, tasks: text };
      }
    };
  }
  /** A drop at a section's end of a filtered list: right after the last task of the section the filter shows (`afterShown`). */
  shownDrop(s, read, filter, tasks) {
    const shows = this.reads.shownTest(filter, s.doc);
    if (shows === null) return read;
    const carried2 = new Set(tasks.map((task) => this.rules.entryOf(s.doc, task.key).id));
    const { group } = this.rules.realPlace(s.doc, read, s.today, s.boundary, shows);
    return { ...read, group, before: afterShown(s.doc, read.list, group, shows, carried2) };
  }
  /** A new task's place at a section's end of a list under `filter`: right after the last task of the section the filter shows (`afterShown`). */
  shownPlace(doc, place, shows, today, boundary) {
    if (place.kind !== "list" && place.kind !== "day" || place.before !== null || shows === null) return place;
    const list = place.kind === "list" ? place.list : dayColumn(place.date, today, doc.daySoon()).list;
    const { group } = this.rules.realPlace(doc, { list, group: place.group, before: null, date: place.date }, today, boundary, shows);
    return { ...place, group, before: afterShown(doc, list, group, shows) };
  }
  /**
   * A carry let go in a list under a filter it opened on its way (`carryAt` over a row, so the filter differs from the
   * lift's, `carry.under`): the move, then, in the same write, each task gives the project it was shown by under the
   * lift's filter (`shownUnder`; none with no filter or No project: the project is added) to the opened one, as
   * `dropOnProject` does; the opened No project takes that project off. Done opened, or the lift's filter, change none.
   */
  opened(write, tasks, filter, carry) {
    const move = write.operation;
    if (!carry || !move || filter === null || filter === void 0) return write;
    const operation = (doc, today, settings, boundary) => {
      const tree = projectTreeOf(doc);
      const under = filterNode(carry.under, tree);
      const now = filterNode(filter, tree);
      const after = move(doc, today, settings, boundary);
      if (now === null || now === under || now === "done") return after;
      const entries = tasks.map((task) => this.rules.entryOf(doc, task.key));
      const cards = entries.flatMap((entry) => {
        const moved4 = after.byId(entry.id);
        return moved4 ? [{ key: keyOf(moved4), from: under === null || under === "none" ? null : shownUnder(entry, under, tree, doc, this.reads.subprojects()) }] : [];
      });
      const relabel = this.rules.dropOnProject(cards, now === "none" ? null : projectOfNode(now));
      return relabel ? relabel(after, today, settings, boundary) : after;
    };
    return { operation, answer: write.answer };
  }
  /** The dropped tasks where `write` left them. */
  landed(tasks, write) {
    return {
      operation: write.operation,
      answer: (change2) => {
        if (!change2) return tasks.map((task) => task.key);
        const moved4 = tasks.map((task) => this.rules.entryOf(change2.before, task.key));
        return change2.after.movedSince(change2.before, moved4).flatMap((entry) => entry ? [keyOf(entry)] : []);
      }
    };
  }
  moveOne(s, key, move) {
    switch (move.kind) {
      case "toTime":
        return this.toTime(s, key, move.from, move.start, move.day);
      case "clearSlot":
        return this.clearSlot(key, move.place);
      case "moveToGroup":
        return this.moveToGroup(key, move.list, move.group, move.before, move.date);
      case "nest":
        return this.nest(key, move.parent, move.before);
      case "moveBefore":
        return this.moveBefore(key, move.before, move.date);
      case "moveToList":
        return this.moveToList(key, move.date);
      case "moveToSoon":
        return this.moveToSoon(key, move.date);
      case "moveToEnd":
        return this.moveToEnd(key, move.section);
    }
  }
};

// core/application/TaskIdentity.ts
var HELD = 8;
var NO_TASK_IDS = { next: 0, lines: [] };
var TaskIdentity = class {
  constructor(state = NO_TASK_IDS) {
    this.last = null;
    /** The ids an undo step gave the lines of its text, by line, until that text is read. */
    this.pending = null;
    this.current = state;
  }
  get state() {
    return this.current;
  }
  /**
   * What `text`'s reading is retagged by (`TaskDocument.retagged`): `read` gives it parsed and tidied, each line tagged by
   * its line. Kept, with the ids of the reading's lines, until another text is read.
   */
  of(text, read) {
    if (this.last?.text === text) return this.last.ids;
    const doc = read();
    const outline2 = doc.outline();
    const next = this.current.next;
    const own = this.pending?.text === text;
    const known = own ? this.given(outline2, this.pending.ids) : sameOutline(this.current.lines, outline2) ? this.inOrder(outline2) : this.matched(outline2);
    this.pending = null;
    const fresh = outline2.some((o) => !known.has(o.tag));
    for (const o of outline2) if (!known.has(o.tag)) known.set(o.tag, `t${next + o.tag}`);
    const settled = !fresh && sameOutline(this.current.lines, outline2) && outline2.every((o, i) => known.get(o.tag) === this.current.lines[i].id);
    if (!settled) this.settle(next + doc.nextTag(), outline2.map((o) => ({ raw: o.raw, task: o.task, id: known.get(o.tag) })), own);
    const ids = { known, next };
    this.last = { text, ids };
    return ids;
  }
  /** A write left `text`, the document `after`: its tasks and headings are who its lines' tags say. */
  wrote(text, after) {
    const tags = after.outlineTags();
    this.settle(after.nextTag(), after.outline().map((o) => ({ raw: o.raw, task: o.task, id: tags.get(o.line) })), true);
    this.pending = null;
    this.last = { text, ids: { known: new Map([...tags].map(([line, tag]) => [line, tag])), next: this.current.next } };
  }
  /**
   * An undo step made `after` of `before`: a line it gave back is who it was, a line it left is who it was. Known once
   * `after` is read (`of`).
   */
  carried(before, after, step) {
    const was = this.last?.text === before ? this.last.ids.known : this.pending?.text === before ? this.pending.ids : /* @__PURE__ */ new Map();
    const given = new Set(step.ids.values());
    const ids = /* @__PURE__ */ new Map();
    step.origins.forEach((origin, line) => {
      const own = step.ids.get(line) ?? (origin === null ? void 0 : was.get(origin));
      if (own !== void 0 && (step.ids.has(line) || !given.has(own))) ids.set(line, own);
    });
    this.pending = { text: after, ids };
    this.last = null;
  }
  /** Whether `raw` is a line the task `id` has, or had before this identity's own writes rewrote it into the line it has. */
  held(id, raw) {
    return this.current.lines.some((line) => line.id === id && line.raw === raw) || (this.current.held?.[id]?.includes(raw) ?? false);
  }
  /**
   * The state for `lines`. `own`: this identity's write or undo step made them, so a task whose line changed holds the
   * line it had (a key read before still names it); otherwise the text was changed elsewhere, and a task whose line
   * changed there holds nothing: a key read before is stale, the task keeping its id.
   */
  settle(next, lines, own) {
    const was = new Map(this.current.lines.filter((line) => line.task).map((line) => [line.id, line.raw]));
    const held = {};
    for (const line of lines) {
      if (!line.task) continue;
      const before = was.get(line.id);
      const changed4 = before !== void 0 && before !== line.raw;
      if (changed4 && !own) continue;
      const kept = this.current.held?.[line.id] ?? [];
      const all2 = changed4 ? [before, ...kept.filter((raw) => raw !== before)] : kept;
      if (all2.length > 0) held[line.id] = all2.slice(0, HELD);
    }
    this.current = { next, lines, ...Object.keys(held).length > 0 && { held } };
  }
  /** The ids of the reading's lines that an undo step gave its text's lines. */
  given(outline2, ids) {
    const known = /* @__PURE__ */ new Map();
    for (const o of outline2) {
      const id = ids.get(o.tag);
      if (id !== void 0) known.set(o.tag, id);
    }
    return known;
  }
  inOrder(outline2) {
    return new Map(outline2.map((o, i) => [o.tag, this.current.lines[i].id]));
  }
  /** The ids of the reading the state is for, carried to this reading's lines by place and line. */
  /** The ids of the reading the state is for, carried to this reading's lines by place and line. */
  matched(outline2) {
    const old = this.current.lines;
    const pairs = matchLines(
      old.map((l) => l.raw),
      outline2.map((o) => o.raw),
      (b, a) => old[b].task === outline2[a].task
    );
    const known = /* @__PURE__ */ new Map();
    for (const [b, a] of pairs) if (old[b].task === outline2[a].task) known.set(outline2[a].tag, old[b].id);
    return known;
  }
};
function sameOutline(lines, outline2) {
  return lines.length === outline2.length && lines.every((line, i) => line.raw === outline2[i].raw && line.task === outline2[i].task);
}

// core/application/snapGrid.ts
var MINUTES_PER_HOUR3 = 60;
var SNAP_STEPS = [5, 15, 30, 60];
function snapStep(hourPx, tolerance) {
  return SNAP_STEPS.find((minutes) => minutes / MINUTES_PER_HOUR3 * hourPx >= tolerance) ?? SNAP_STEPS[SNAP_STEPS.length - 1];
}
function snapMinute(minute, hourPx, tolerance) {
  const step = snapStep(hourPx, tolerance);
  return Math.min(MINUTES_PER_DAY, Math.max(0, Math.round(minute / step) * step));
}

// core/application/SnapshotReader.ts
var SnapshotReader = class _SnapshotReader {
  constructor(reads, writes, answer2, filter, carry) {
    this.reads = reads;
    this.writes = writes;
    this.answer = answer2;
    this.filter = filter;
    this.carry = carry;
    this.screens = /* @__PURE__ */ new Map();
    this.items = null;
  }
  screen(date) {
    const kept = this.screens.get(date);
    if (kept) return kept;
    const screen = this.answer(this.reads.screenRead(date, this.filter));
    this.screens.set(date, screen);
    return screen;
  }
  view(wide, notePath) {
    if (notePath === null) return this.answer(this.reads.viewInRead(this.filter, wide));
    return this.answer(this.reads.projectNoteViewRead(notePath, wide))?.view ?? this.answer(this.reads.viewInRead(this.filter, wide, true));
  }
  columnView(column, date) {
    return this.reads.columnView(this.screen(date), column);
  }
  item(id) {
    this.items ??= this.answer(this.reads.itemsRead(this.filter));
    return this.items.get(id) ?? null;
  }
  dropPreview(tasks, to, day) {
    return this.answer(this.writes.dropPreview(tasks, to, day, this.filter, this.carry()));
  }
  groupPreview(list, group, place, day) {
    return this.answer(this.writes.groupPreview(list, group, place, day, this.filter));
  }
  takes(origins, to) {
    return this.answer(this.reads.takesRead(origins, to));
  }
  menu(id, from, day) {
    const item2 = this.item(id);
    if (!item2) return null;
    const screen = this.screen(day);
    const model = this.reads.menu(item2, from, { today: this.reads.today(), day, offer: screen.offer, projects: screen.projectTree });
    const shown3 = model.statusTasks[0] ?? item2;
    return { ...model, parents: this.parentsOf(shown3).map((parent) => ({ id: parent.id, title: parent.title })), parentNotes: this.notesOf(shown3) };
  }
  notesAbove(id) {
    const item2 = this.item(id);
    return item2 ? this.notesOf(item2) : [];
  }
  placeOf(id) {
    const item2 = this.item(id);
    if (!item2) return null;
    const whole2 = this.parentsOf(item2)[0] ?? item2;
    const dayOf2 = (date) => date !== null && date <= this.reads.today() ? "today" : date;
    return JSON.stringify([item2.open, item2.key.path.length, dayOf2(item2.dueDate), whole2.list, dayOf2(whole2.dueDate), whole2.slot?.date ?? null, whole2.decideLater]);
  }
  /** The tasks above `item` with a description, its parent first (`notesAbove`). */
  notesOf(item2) {
    return this.parentsOf(item2).reverse().flatMap((parent) => parent.description === null ? [] : [{ id: parent.id, title: parent.title, description: parent.description }]);
  }
  /** The tasks above `item`, from its top task down to its parent (`TaskMenuModel.parents`). */
  parentsOf(item2) {
    if (item2.key.path.length === 0) return [];
    this.items ??= this.answer(this.reads.itemsRead(this.filter));
    const all2 = [...this.items.values()];
    return item2.key.path.flatMap((_, depth) => {
      const path = item2.key.path.slice(0, depth);
      const parent = all2.find((each) => each.key.section === item2.key.section && each.key.index === item2.key.index && each.key.path.length === depth && each.key.path.every((n, i) => n === path[i]));
      return parent ? [parent] : [];
    });
  }
  stretch(id, day, edge, minute) {
    const item2 = this.slotted(id);
    return item2 && this.reads.stretch(item2, day, edge, minute);
  }
  resizedSlot(id, day, edge, minute, minDurationMin) {
    const item2 = this.slotted(id);
    return item2 && this.reads.resizedSlot(item2, day, edge, minute, minDurationMin);
  }
  within(filter) {
    return filter === this.filter ? this : new _SnapshotReader(this.reads, this.writes, this.answer, filter, this.carry);
  }
  slotted(id) {
    const item2 = this.item(id);
    return item2?.slot ? item2 : null;
  }
};

// core/application/TaskServiceImpl.ts
var TaskServiceImpl = class {
  constructor(store, settings, clock, history = null, legacyProjects = NO_PROJECTS, projectsScreenStore = memoryProjectsScreen(), identity = new TaskIdentity(), drawsRows, assistant = () => false, discussHost = () => null, random = systemRandom, fileFresh = () => true) {
    this.store = store;
    this.settings = settings;
    this.history = history;
    this.legacyProjects = legacyProjects;
    this.projectsScreenStore = projectsScreenStore;
    this.fileFresh = fileFresh;
    this.listeners = /* @__PURE__ */ new Set();
    this.noticeListeners = /* @__PURE__ */ new Set();
    this.unsubscribeStore = null;
    this.unsubscribeSettings = null;
    this.unsubscribeProjects = null;
    this.normalized = null;
    /** The document the topic's tasks were last followed in; null until the first read, which finds them again by their lines. */
    this.topicDoc = null;
    this.rules = new TaskRules(settings, clock, identity, true, { list: () => legacyProjects.list(), ready: () => legacyProjects.ready?.() ?? true });
    this.reads = new TaskReads(this.rules, settings, clock, { tree: () => this.lastTree(), screen: () => projectsScreenStore.get() }, drawsRows, true, assistant, discussHost);
    this.writes = new TaskWrites(this.rules, this.reads, random);
    this.dropGesture();
  }
  /** A carry or a name left in the device's state by a screen gone mid-gesture: dropped as the screen loads (`gestureGone`). */
  dropGesture() {
    const state = this.projectsScreenStore.get();
    const loaded = gestureGone(state);
    if (loaded !== state) this.projectsScreenStore.set(loaded);
  }
  labelLevels() {
    return this.reads.labelLevels();
  }
  draftMarks(labels) {
    return this.reads.draftMarks(labels);
  }
  isBlank(text) {
    return this.reads.isBlank(text);
  }
  /** Every task of each list, each with its subtasks, and today: what the assistant reads (`AssistantTasks`). */
  listed() {
    return this.ask(this.reads.listedRead());
  }
  screen(date, filter) {
    return this.ask(this.reads.screenRead(date, filter));
  }
  setProject(keys, project) {
    return this.run(this.writes.setProject(keys, project));
  }
  toggleProject(keys, name) {
    return this.run(this.writes.toggleProject(keys, name));
  }
  projects() {
    return this.reads.projects();
  }
  async newProject(name, keys) {
    return this.refOf(await this.run(this.writes.newProject(name, keys)));
  }
  projectsScreen(node) {
    return this.ask(this.reads.projectsScreenRead(node));
  }
  funnelView(wide) {
    return this.ask(this.reads.funnelViewRead(wide));
  }
  projectNoteView(path, wide) {
    return this.ask(this.reads.projectNoteViewRead(path, wide));
  }
  async pickProjectNode(node, wide) {
    const s = await this.snapshotOrNull();
    this.keepScreen(picked(this.projectsScreenStore.get(), s ? projectTreeOf(s.doc) : ProjectTree.EMPTY, node, wide));
  }
  firstView(wide, note) {
    if (!note) this.dropGesture();
    return this.reads.firstView(wide, note);
  }
  async foundAt(item2, at) {
    await this.run(this.writes.revealUnfold(item2));
    return this.ask(this.reads.foundAtRead(item2, at));
  }
  filterHides(item2, filter) {
    return this.ask(this.reads.filterHidesRead(item2, filter));
  }
  async startCarry(start3, wide) {
    const s = await this.snapshotOrNull();
    this.keepScreen(carryStarted(this.projectsScreenStore.get(), start3, wide, s ? projectTreeOf(s.doc) : ProjectTree.EMPTY));
  }
  async carryAt(at, nowMs) {
    const s = await this.snapshotOrNull();
    const { state, wait } = carriedAt(this.projectsScreenStore.get(), at, nowMs, s ? projectTreeOf(s.doc) : ProjectTree.EMPTY, s?.doc ?? null);
    this.keepScreen(state);
    return { wait };
  }
  async carryOnNode(node) {
    const carry = this.projectsScreenStore.get().carry;
    if (carry?.cards && carry.cards.length > 0) await this.dropOnProject(carry.cards, node);
    else if (carry && carry.keys.length > 0) await this.dropTasksOnProject(carry.keys, node, carry.under);
    await this.endCarry("dropped");
  }
  async endCarry(how) {
    const s = await this.snapshotOrNull();
    this.keepScreen(carryEnded(this.projectsScreenStore.get(), how, s ? projectTreeOf(s.doc) : ProjectTree.EMPTY, s?.doc ?? null));
  }
  async endProjectName() {
    this.keepScreen(nameEnded(this.projectsScreenStore.get()));
  }
  async setFunnelPlace(place) {
    const state = this.projectsScreenStore.get();
    const at = funnelPlaceOf(place, this.settings.get().soonSplit);
    if (state.place !== at) this.keepScreen({ ...state, place: at });
  }
  firstPlace() {
    this.dropGesture();
    return funnelPlaceOf(this.projectsScreenStore.get().place, this.settings.get().soonSplit);
  }
  async clearProjectFilter() {
    this.keepScreen(everyFilterCleared(this.projectsScreenStore.get()));
  }
  async clearFilter() {
    this.keepScreen(filterCleared(this.projectsScreenStore.get()));
  }
  async setTopicFilter(text, taskIds) {
    const s = await this.snapshotOrNull();
    const state = this.projectsScreenStore.get();
    this.keepScreen(s ? topicStarted(state, text, taskIds, s.doc) : topicCleared(state));
  }
  async setProjectsPanel(open) {
    const state = this.projectsScreenStore.get();
    if (state.panelOpen === true !== open) this.keepScreen({ ...state, panelOpen: open });
  }
  async setViewMode(mode) {
    this.keepScreen(withMode(this.projectsScreenStore.get(), mode));
  }
  async setNoteViewMode(mode) {
    this.keepScreen({ ...this.projectsScreenStore.get(), noteView: mode });
  }
  async toggleSubprojects() {
    this.keepScreen(toggledSubprojects(this.projectsScreenStore.get()));
  }
  dropTasksOnProject(keys, to, filter) {
    const target = to === "none" ? null : projectOfNode(to);
    if (target === null && to !== "none") return Promise.resolve();
    return this.run(this.writes.dropTasksOnProject(keys, target, filter));
  }
  async selectProjectNode(node) {
    const s = await this.snapshotOrNull();
    this.keepScreen(selected(this.projectsScreenStore.get(), s ? projectTreeOf(s.doc) : ProjectTree.EMPTY, s?.doc ?? null, node));
  }
  async createProject(name, place) {
    const made = await this.run(this.writes.createProject(name, place));
    if (made !== null) await this.selectProjectNode(`project:${made}`);
    return this.refOf(made);
  }
  moveProject(name, place) {
    return this.run(this.writes.moveProject(name, place));
  }
  async renameProject(from, to) {
    const renamed2 = await this.run(this.writes.renameProject(from, to));
    if (renamed2) this.keepScreen(renamedIn(this.projectsScreenStore.get(), from, this.rules.cleanName(to)));
    return renamed2;
  }
  deleteProject(name) {
    return this.run(this.writes.deleteProject(name));
  }
  setProjectFolder(name, folder) {
    return this.run(this.writes.setProjectFolder(name, folder));
  }
  setProjectNote(name, link2) {
    return this.run(this.writes.setProjectNote(name, link2));
  }
  dropOnProject(cards, to) {
    const target = to === "none" ? null : projectOfNode(to);
    if (target === null && to !== "none") return Promise.resolve();
    return this.run(this.writes.dropOnProject(cards, target));
  }
  async dropInProjects(cards, place, node) {
    return this.run(await this.ask(this.writes.dropInProjects(cards, place, node)));
  }
  projectsDropPreview(cards, place, node) {
    return this.ask(this.writes.projectsDropPreview(cards, place, node));
  }
  isBlankProjectName(name) {
    return this.rules.cleanName(name) === null;
  }
  /** The device's Projects screen changed: the screens draw again. */
  keepScreen(state) {
    if (state === this.projectsScreenStore.get()) return;
    this.projectsScreenStore.set(state);
    this.emit();
  }
  /** The tree of the file read last, the tasks' own projects in it. */
  lastTree() {
    return this.normalized ? projectTreeOf(this.normalized.doc) : ProjectTree.EMPTY;
  }
  refOf(name) {
    return name === null ? null : new ProjectIndex(this.lastTree()).refOf(name, true);
  }
  async dayView(date, filter) {
    return this.reads.dayView(await this.snapshot(), date, filter);
  }
  async soonWithoutDateView() {
    return this.reads.soonWithoutDateView(await this.snapshot());
  }
  async inboxView() {
    return this.reads.inboxView(await this.snapshot());
  }
  async backlogView() {
    return this.reads.backlogView(await this.snapshot());
  }
  async sectionOffer(date) {
    return this.reads.sectionOffer(await this.snapshot(), date);
  }
  async listSections() {
    return this.reads.listSections(await this.snapshot());
  }
  async doneView() {
    return this.reads.doneView(await this.snapshot());
  }
  search(query) {
    return this.ask(this.reads.searchRead(query));
  }
  async screenOf(item2) {
    return this.reads.screenOf(await this.snapshot(), item2);
  }
  async reveal(item2) {
    await this.run(this.writes.revealUnfold(item2));
    return this.screenOf(item2);
  }
  findIn(items, key) {
    return this.reads.findIn(items, key);
  }
  createInList(date, text) {
    return this.run(this.writes.createInList(date, text));
  }
  createInSoon(text) {
    return this.run(this.writes.createInSoon(text));
  }
  createAtTime(date, start3, text) {
    return this.run(this.writes.createAtTime(date, start3, text));
  }
  createInPlace(text, place, repeat, labels = [], project, filter, description) {
    return this.run(this.writes.createInPlace(text, place, repeat, labels, project, filter, description));
  }
  createWithId(text, place, repeat, labels = [], project, filter, description) {
    return this.run(this.writes.createWithId(text, place, repeat, labels, project, filter, description));
  }
  create(draft, slot) {
    return this.run(this.writes.create(draft, slot));
  }
  createSubtask(parent, draft) {
    return this.run(this.writes.createSubtask(parent, draft));
  }
  firstStep(key, text) {
    return this.run(this.writes.firstStep(key, text));
  }
  stepSubtask(key, text) {
    return this.run(this.writes.stepSubtask(key, text));
  }
  firstStepScreen(view, key, under = false) {
    return firstStepScreen(view, key, under);
  }
  firstStepProjects(view, key, under = false) {
    return firstStepProjects(view, key, under);
  }
  async edit(key, draft) {
    return this.run(this.writes.edit(await this.snapshot(), key, draft));
  }
  keepTyped(key, draft, was) {
    return this.run(this.writes.keepTyped(key, draft, was));
  }
  placementOf(item2) {
    return this.reads.placementOf(item2);
  }
  dayColumn(date) {
    return this.reads.dayColumn(date);
  }
  columnSections(column, date) {
    return this.reads.columnSections(column, date);
  }
  placementOfDay(date) {
    return this.reads.placementOfDay(date);
  }
  placementOfColumn(column, date) {
    return this.reads.placementOfColumn(column, date);
  }
  columnView(screen, column) {
    return this.reads.columnView(screen, column);
  }
  async placeOf(item2) {
    return this.reads.placeOf(await this.snapshot(), item2);
  }
  storedLine(item2, text) {
    return this.reads.storedLine(item2, text);
  }
  ridesNow(item2, day) {
    return this.reads.ridesNow(item2, day);
  }
  async projectNodeNamed(name) {
    const s = await this.snapshotOrNull();
    return s ? this.reads.projectNodeNamed(s, name) : { node: null, candidates: [] };
  }
  openTasks(filter) {
    return this.ask(this.reads.openTasksRead(filter));
  }
  projectHistory(node) {
    return this.ask(this.reads.projectHistoryRead(node));
  }
  listName(list) {
    return this.reads.listName(list);
  }
  funnel() {
    return this.reads.funnel();
  }
  soonPart(item2) {
    return this.reads.soonPart(item2);
  }
  /** A part's heading renamed with its name in the settings (`SoonPartHeadings`): the tasks stay; no step of undo, which can't take the setting back. */
  async renameSoonPart(from, to, save) {
    await this.renameInFile((doc) => doc.renamedSoonPart(from, to), save);
  }
  /** A list's heading renamed with its name in the settings (`ListHeadings`), as a part's. */
  async renameList(from, to, save) {
    await this.renameInFile((doc) => doc.renamedList(from, to), save);
  }
  /** The headings of No section renamed with its name in the settings (`ListHeadings`), as above. */
  async renameUngrouped(to, save) {
    await this.renameInFile((doc) => doc.renamedUngrouped(to), save);
  }
  /** A name of the settings written in the file, no step of undo, `save` called in the same write; without a tasks file the setting alone. */
  async renameInFile(rename3, save) {
    if (await this.store.read() === null) return save();
    let saved = null;
    await this.store.write((text) => {
      const renamed2 = this.rules.renamed(text, rename3);
      saved ??= save();
      if (renamed2 !== text) this.history?.renamed(text, renamed2);
      return renamed2;
    });
    await saved;
  }
  /** A label's tags renamed with its name in the settings (`LabelTagRenames`): its tasks keep it; no step of undo, as above. */
  async renameLabelTags(from, to) {
    if (await this.snapshotOrNull()) await this.mutate((doc) => doc.renamedLabel(from, to), false);
  }
  placementTitle(placement) {
    return this.reads.placementTitle(placement);
  }
  dayOfPlacement(placement) {
    return this.reads.dayOfPlacement(placement);
  }
  setStatus(key, status) {
    return this.run(this.writes.setStatus(key, status));
  }
  setDueDate(key, date) {
    return this.run(this.writes.setDueDate(key, date));
  }
  setLabels(key, labels) {
    return this.run(this.writes.setLabels(key, labels));
  }
  setLabelsAll(steps) {
    return this.run(this.writes.setLabelsAll(steps));
  }
  async toggleLabel(keys, name) {
    return this.run(await this.ask(this.writes.toggleLabel(keys, name)));
  }
  async removeDue(keys) {
    return this.run(this.writes.removeDue(await this.snapshot(), keys));
  }
  menu(item2, from, screen) {
    return this.reads.menu(item2, from, screen);
  }
  bulkMenu(picked2, screen) {
    return this.reads.bulkMenu(picked2, screen);
  }
  pickStatus(keys, id) {
    return this.run(this.writes.pickStatus(keys, id));
  }
  async sendTo(keys, placement) {
    return this.run(this.writes.sendTo(await this.snapshot(), keys, placement));
  }
  async setRepeatAll(keys, rule) {
    return this.run(this.writes.setRepeatAll(await this.snapshot(), keys, rule));
  }
  decideLater(keys, date) {
    return this.run(this.writes.decideLater(keys, date));
  }
  async postponeAll(keys, date) {
    return this.run(this.writes.postponeAll(await this.snapshot(), keys, date));
  }
  removeAll(keys) {
    return this.run(this.writes.removeAll(keys));
  }
  carried(lifted2, picked2) {
    return this.reads.carried(lifted2, picked2);
  }
  setReminder(key, reminder) {
    return this.run(this.writes.setReminder(key, reminder));
  }
  setCollapsed(key, collapsed) {
    return this.run(this.writes.setCollapsed(key, collapsed));
  }
  toggleCollapsed(key) {
    return this.run(this.writes.toggleCollapsed(key));
  }
  unfoldAbove(key) {
    return this.run(this.writes.unfoldAbove(key));
  }
  setRepeat(key, rule) {
    return this.run(this.writes.setRepeat(key, rule));
  }
  stop(key) {
    return this.run(this.writes.stop(key));
  }
  toggleDone(key) {
    return this.run(this.writes.toggleDone(key));
  }
  async rename(key, text) {
    return this.run(this.writes.rename(await this.snapshot(), key, text));
  }
  fullTree(item2) {
    return this.reads.fullTree(item2);
  }
  setDescription(key, markdown) {
    return this.run(this.writes.setDescription(key, markdown));
  }
  /** A context line at the end of the task's description, one step to take back (`AssistantTasks`): `editDescription`'s context case. */
  addContext(key, text) {
    return this.editDescription(key, { kind: "context", text });
  }
  editDescription(key, edit) {
    return this.run(this.writes.editDescription(key, edit));
  }
  async addSubtasks(key, texts) {
    return this.run(this.writes.addSubtasks(await this.snapshot(), key, texts));
  }
  remove(key) {
    return this.run(this.writes.remove(key));
  }
  async find(key, text) {
    return this.reads.find(await this.snapshot(), key, text);
  }
  lineOf(key) {
    return this.ask(this.reads.lineOfRead(key));
  }
  moveBefore(key, before, date) {
    return this.run(this.writes.moveBefore(key, before, date));
  }
  nest(key, parent, before) {
    return this.run(this.writes.nest(key, parent, before));
  }
  setSlot(key, slot) {
    return this.run(this.writes.setSlot(key, slot));
  }
  shownSpan(item2, day) {
    return this.reads.shownSpan(item2, day);
  }
  dropSpan(item2, from, start3) {
    return this.reads.dropSpan(item2, from, start3);
  }
  snap(minute, hourPx, tolerancePx) {
    return snapMinute(minute, hourPx, tolerancePx);
  }
  newSlot(day, start3) {
    return this.reads.newSlot(day, start3);
  }
  stretch(item2, day, edge, minute) {
    return this.reads.stretch(item2, day, edge, minute);
  }
  async resize(key, day, edge, minute, minDurationMin) {
    return this.run(this.writes.resize(await this.snapshot(), key, day, edge, minute, minDurationMin));
  }
  clearSlot(key, place) {
    return this.run(this.writes.clearSlot(key, place));
  }
  moveToList(key, date) {
    return this.run(this.writes.moveToList(key, date));
  }
  moveToSoon(key, date) {
    return this.run(this.writes.moveToSoon(key, date));
  }
  postpone(key, date) {
    return this.run(this.writes.postpone(key, date));
  }
  moveToEnd(key, section) {
    return this.run(this.writes.moveToEnd(key, section));
  }
  moveToGroup(key, list, group, before, date) {
    return this.run(this.writes.moveToGroup(key, list, group, before, date));
  }
  createGroup(key, list, name, date) {
    return this.run(this.writes.createGroup(key, list, name, date));
  }
  async toSection(keys, name) {
    return this.run(this.writes.toSection(await this.snapshot(), keys, name));
  }
  moveGroup(list, group, place) {
    return this.run(this.writes.moveGroup(list, group, place));
  }
  groupPreview(list, group, place, day, filter) {
    return this.ask(this.writes.groupPreview(list, group, place, day, filter));
  }
  async renameGroup(list, group, name, day) {
    return this.run(await this.ask(this.writes.renameGroup(list, group, name, day)));
  }
  removeGroup(list, group, day) {
    return this.run(this.writes.removeGroup(list, group, day));
  }
  createSection(name, place) {
    return this.run(this.writes.createSection(name, place));
  }
  applyAll(steps) {
    return this.run(this.writes.applyAll(steps));
  }
  async drop(tasks, to, day, filter) {
    return this.run(await this.ask(this.writes.drop(tasks, to, day, filter, this.projectsScreenStore.get().carry)));
  }
  landing(tasks, to, day, filter) {
    return this.ask(this.writes.landing(tasks, to, day, filter, this.projectsScreenStore.get().carry));
  }
  dropPreview(tasks, to, day, filter) {
    return this.ask(this.writes.dropPreview(tasks, to, day, filter, this.projectsScreenStore.get().carry));
  }
  takes(origins, to) {
    return this.ask(this.reads.takesRead(origins, to));
  }
  opensGaps(origins, column, day) {
    return this.reads.opensGaps(origins, column, day);
  }
  resizedSlot(item2, day, edge, minute, minDurationMin) {
    return this.reads.resizedSlot(item2, day, edge, minute, minDurationMin);
  }
  async reader(filter) {
    await this.normalize();
    const s = await this.snapshotOrNull();
    return new SnapshotReader(this.reads, this.writes, (read) => this.answerOver(s, read), filter ?? null, () => this.projectsScreenStore.get().carry);
  }
  /**
   * Writes the day's tidy into the file once the file has caught up with the other devices: before that the screen shows
   * it tidied all the same (every read tidies the text it reads), and the next change or tidy writes it (#124).
   */
  async normalize() {
    if (!this.fileFresh()) return;
    const text = await this.store.read();
    if (text === null) return;
    if (!this.normalizedOf(text, this.rules.moment()).changed) return;
    await this.mutate((d) => d, false);
  }
  async createFile() {
    await this.store.create(this.rules.emptyFile());
  }
  onChange(listener) {
    this.listeners.add(listener);
    this.unsubscribeStore ??= this.store.onChange(() => this.emit());
    this.unsubscribeSettings ??= this.watchReading();
    this.unsubscribeProjects ??= this.legacyProjects.onChange(() => this.emit());
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.unsubscribeStore?.();
        this.unsubscribeStore = null;
        this.unsubscribeSettings?.();
        this.unsubscribeSettings = null;
        this.unsubscribeProjects?.();
        this.unsubscribeProjects = null;
      }
    };
  }
  onNotice(listener) {
    this.noticeListeners.add(listener);
    return () => this.noticeListeners.delete(listener);
  }
  onShownChange(listener) {
    let seen = this.settings.get();
    return this.settings.onChange(() => {
      const now = this.settings.get();
      const change2 = shownChange(seen, now);
      seen = now;
      if (change2) listener(change2);
    });
  }
  /** Settings that change how the file reads change what it says: the listeners read it anew. */
  watchReading() {
    let seen = this.settings.get();
    return this.settings.onChange(() => {
      const now = this.settings.get();
      const anew = readsAnew(seen, now);
      seen = now;
      if (anew) this.emit();
    });
  }
  /** A read as it asks: the file tidied first, read, or missing. */
  async ask(read) {
    if (read.tidies) await this.normalize();
    if (!read.reads) return read.answer(null);
    return this.answerOver(await this.snapshotOrNull(), read);
  }
  /** A read over the file as `s` read it: missing without a file, or failing. */
  answerOver(s, read) {
    if (!read.reads) return read.answer(null);
    if (s) return read.answer(s);
    if (read.missing) return read.missing();
    throw new TasksFileMissingError(this.settings.get().tasksFile);
  }
  /** A write as one action: its operation written once, then its answer over the document before and after. */
  async run(write) {
    const change2 = await this.mutate(write.operation);
    const notice = change2 && writeNotice(change2);
    if (notice) for (const listener of this.noticeListeners) listener(notice);
    return write.answer(change2);
  }
  /**
   * One action's change of the file; it is a step to take back unless `record` is false (the file tidied, not changed by an
   * action). Gives the document as normalized before and after the write; null when it changed nothing.
   */
  async mutate(operation, record = true) {
    if (!operation) return null;
    if (this.topicDoc === null && this.projectsScreenStore.get().topic) await this.snapshotOrNull();
    let failure = null;
    let change2 = null;
    await this.store.write((text) => {
      try {
        const at2 = this.rules.moment();
        const ids2 = this.rules.idsOf(text);
        const written2 = this.rules.change(text, operation, at2);
        change2 = { before: text, at: at2, written: written2, ids: ids2 };
        return written2.text;
      } catch (e) {
        failure = e;
        return text;
      }
    });
    if (failure !== null) throw failure;
    if (!change2) return null;
    const { before, at, written, ids } = change2;
    this.normalized = { text: written.text, today: at.today, reading: at.reading, doc: written.after, changed: false };
    if (record) this.history?.record(before, written.text, { before: ids, after: this.rules.idsOf(written.text) });
    this.keepScreen(topicFollowed(this.projectsScreenStore.get(), written.before, written.after));
    this.topicDoc = written.after;
    return { before: written.before, after: written.after };
  }
  async snapshot() {
    const s = await this.snapshotOrNull();
    if (!s) throw new TasksFileMissingError(this.settings.get().tasksFile);
    return s;
  }
  async snapshotOrNull() {
    const at = this.rules.moment();
    const text = await this.store.read();
    if (text === null) return null;
    const { doc } = this.normalizedOf(text, at);
    this.followTopic(doc);
    return { text, doc, today: at.today, boundary: at.boundary };
  }
  /** The topic's tasks in `doc`: found again by their lines at the first read, their lines followed after (`TopicFilterState`). */
  followTopic(doc) {
    if (doc === this.topicDoc) return;
    const state = this.projectsScreenStore.get();
    const followed = this.topicDoc === null ? topicRestored(state, doc) : topicLines(state, doc);
    this.topicDoc = doc;
    if (followed !== state) this.projectsScreenStore.set(followed);
  }
  /** The text parsed and normalized, kept until the text, the day or the settings it is read by change. */
  normalizedOf(text, at) {
    const last = this.normalized;
    if (last && last.text === text && last.today === at.today && last.reading === at.reading) return last;
    const { doc, changed: changed4 } = this.rules.read(text, at);
    this.normalized = { text, today: at.today, reading: at.reading, doc, changed: changed4 };
    return this.normalized;
  }
  emit() {
    for (const listener of this.listeners) listener();
  }
};

// core/application/UndoSteps.ts
var DEPTH = 100;
var UndoSteps = class _UndoSteps {
  constructor(state = { done: [], undone: [] }) {
    this.done = state.done.map((h) => TextPatch.of(h));
    this.undone = state.undone.map((h) => TextPatch.of(h));
  }
  get state() {
    return { done: this.done.map((p) => p.hunks), undone: this.undone.map((p) => p.hunks) };
  }
  /** A change just made: a new step, and nothing left to do again. False when it changed no line. */
  record(before, after, ids) {
    const patch2 = TextPatch.between(before, after, ids);
    if (patch2.empty) return false;
    this.done.push(patch2);
    if (this.done.length > DEPTH) this.done.shift();
    this.undone.length = 0;
    return true;
  }
  /** The headings renamed from `before` to `after`, no step of their own, renamed in every step: each still finds its lines. */
  renamed(before, after) {
    const now = after.split("\n");
    const names = new Map(before.split("\n").flatMap((line, i) => line === now[i] ? [] : [[line, now[i]]]));
    this.done = this.done.map((patch2) => patch2.renamed(names));
    this.undone = this.undone.map((patch2) => patch2.renamed(names));
  }
  canUndo() {
    return this.done.length > 0;
  }
  canRedo() {
    return this.undone.length > 0;
  }
  /** The next step that way, taken off; null when there is none. */
  take(way) {
    return (way === "undo" ? this.done : this.undone).pop() ?? null;
  }
  /** `text` with the step taken back or done again; null when its lines were edited since. */
  static make(way, patch2, text) {
    return way === "undo" ? patch2.reverted(text) : patch2.applied(text);
  }
  /** A step made: it can be made the other way now. A step that could not be made is dropped. */
  made(way, patch2) {
    (way === "undo" ? this.undone : this.done).push(patch2);
  }
  /** A whole step over `text`, at once: the outcome and the text it leaves; for a step made, how its lines were carried. */
  step(way, text) {
    const patch2 = this.take(way);
    if (!patch2) return { outcome: "nothing", text };
    const next = _UndoSteps.make(way, patch2, text);
    if (next === null) return { outcome: "conflict", text };
    this.made(way, patch2);
    return { outcome: "done", text: next.text, carried: { origins: next.origins, ids: next.ids } };
  }
};

// core/application/UndoHistory.ts
var UndoHistory = class {
  /**
   * `identity`, the tasks' identity the task service keeps: a step gives each task it brings back the id it had. `start`,
   * the steps a host kept (the agents' program's journaled pack); none when left out.
   */
  constructor(store, identity = null, start3) {
    this.store = store;
    this.identity = identity;
    this.listeners = /* @__PURE__ */ new Set();
    /** While `together` runs: the writes joined so far, from the first one's before to the last one's after. */
    this.joined = null;
    this.steps = new UndoSteps(start3);
  }
  /** The steps as plain data, as a host keeps them. */
  get state() {
    return this.steps.state;
  }
  /** A change the plugin just made: a new step, and nothing left to do again. `ids`, who the tasks were on each side. */
  record(before, after, ids) {
    if (this.joined) {
      const run2 = this.joined.run;
      if (run2 && run2.after === before) this.joined.run = { ...run2, after, afterIds: ids?.after };
      else {
        this.close();
        this.joined.run = { before, beforeIds: ids?.before, after, afterIds: ids?.after };
      }
      return;
    }
    if (this.steps.record(before, after, ids)) this.emit();
  }
  /** The file's headings renamed with their names in the settings, no step: the steps kept follow them. */
  renamed(before, after) {
    this.steps.renamed(before, after);
  }
  /**
   * The changes `work` makes, one step to take back: an action made of several writes (Best task's label moved). Only
   * writes that follow each other join: a change from outside in between (by hand, Sync) closes the step so far, and the
   * next write starts another, so the outside change is never taken back with them.
   */
  async together(work) {
    if (this.joined) return work();
    this.joined = { run: null };
    try {
      return await work();
    } finally {
      this.close();
      this.joined = null;
    }
  }
  /** The writes joined so far, made one step. */
  close() {
    const run2 = this.joined?.run;
    if (!this.joined || !run2) return;
    this.joined.run = null;
    const ids = run2.beforeIds && run2.afterIds ? { before: run2.beforeIds, after: run2.afterIds } : void 0;
    if (this.steps.record(run2.before, run2.after, ids)) this.emit();
  }
  undo() {
    return this.step("undo");
  }
  redo() {
    return this.step("redo");
  }
  canUndo() {
    return this.steps.canUndo();
  }
  canRedo() {
    return this.steps.canRedo();
  }
  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  /** A step whose lines were edited since can't be made: it is dropped, and the file stays as it is. */
  async step(way) {
    if (!(way === "undo" ? this.steps.canUndo() : this.steps.canRedo())) return "nothing";
    let outcome = "nothing";
    await this.store.write((text) => {
      const made = this.steps.step(way, text);
      outcome = made.outcome;
      if (made.carried) this.identity?.carried(text, made.text, made.carried);
      return made.text;
    });
    this.emit();
    return outcome;
  }
  emit() {
    for (const listener of this.listeners) listener();
  }
};

// core/application/composeCore.ts
function composeCore(ports) {
  const identity = new TaskIdentity();
  const undo = new UndoHistory(ports.tasksFile, identity, ports.history);
  const servesTask = () => assistant.offers("task").length > 0;
  const tasks = new TaskServiceImpl(ports.tasksFile, ports.settings, ports.clock, undo, ports.projects, ports.projectsScreen, identity, ports.drawsRows, servesTask, () => ({ folder: ports.vaultFolder?.() ?? null }), ports.random, ports.fileFresh);
  const files = CALENDAR_SOURCES.map((source) => ports.calendarFiles[source]);
  const days = new DayServiceImpl(ports.clock, ports.settings, tasks, ports.ticker, ports.timers);
  const calendars = new CalendarServiceImpl(files, ports.feeds, ports.clock, ports.settings, ports.timers, ports.work, { canMigrate: ports.isPhone });
  const assistant = new AssistantServiceImpl({ tasks, steps: undo, settings: ports.settings, timers: ports.timers, models: ports.models });
  const legacy = ports.projects ?? NO_PROJECTS;
  const readingRules = new TaskRules(ports.settings, ports.clock, null, false, { list: () => legacy.list(), ready: () => legacy.ready?.() ?? true });
  const conflictRules = new SyncConflicts(readingRules);
  const readerOf = (text, at) => composeCore({ ...ports, tasksFile: new TextTaskFile(text), storedTasks: async () => text, clock: { now: () => at }, conflictFiles: void 0, agentMeta: void 0 }).agent;
  const agent = new AgentReads({
    tasks,
    days,
    calendars,
    assistant,
    screenSettings: new ScreenSettingsImpl(ports.settings),
    clock: ports.clock,
    storedTasks: ports.storedTasks ?? (() => ports.tasksFile.read()),
    conflictFiles: ports.conflictFiles ?? NO_CONFLICT_FILES,
    conflictRules,
    historyRules: new TaskHistories(readingRules),
    readerOf,
    traceOf: descriptionTrace,
    promptLink,
    titleKey,
    ...ports.agentMeta && { metaText: ports.agentMeta }
  });
  const settings = new SettingsServiceImpl(ports.settings, tasks);
  const agentWrites = new AgentWrites({ tasks, days, undo, reads: agent, clock: ports.clock, text: () => ports.tasksFile.read(), undoState: () => undo.state, titleKey, drops: AGENT_DROPS, typedStructure: (text, as) => typedStructure(text, ports.settings.get(), as), repeatNamed });
  return { tasks, days, undo, calendars, assistant, settings, agent, agentWrites, undoState: () => undo.state };
}

// core/application/captureTitle.ts
function captureTitle({ typed: typed2, recording, tag }) {
  const parts = [typed2.trim()].filter((p) => p !== "");
  if (recording !== null) {
    parts.push(`[[${recording}]]`);
    const name = tag.trim().replace(/^#+/, "");
    if (name !== "") parts.push(`#${name}`);
  }
  return parts.join(" ");
}

// core/application/notes.ts
var MD = ".md";
function nameOf(path) {
  const file = path.slice(path.lastIndexOf("/") + 1);
  return file.toLowerCase().endsWith(MD) ? file.slice(0, -MD.length) : file;
}
function withoutMd(path) {
  return path.toLowerCase().endsWith(MD) ? path.slice(0, -MD.length) : path;
}
function linkedNotes(notes) {
  const named = /* @__PURE__ */ new Map();
  for (const { path } of notes) named.set(projectKey(nameOf(path)), (named.get(projectKey(nameOf(path))) ?? 0) + 1);
  return notes.map(({ path }) => {
    const name = nameOf(path);
    return { name, path, link: named.get(projectKey(name)) === 1 ? name : withoutMd(path) };
  });
}
var OPEN = "[[";
var CLOSE = "]]";
function linkQuery(text, caret) {
  const before = text.slice(0, caret);
  const from = before.lastIndexOf(OPEN);
  if (from < 0) return null;
  const query = before.slice(from + OPEN.length);
  if (/[\]\[\n|]/.test(query)) return null;
  return { query, from, to: text.startsWith(CLOSE, caret) ? caret + CLOSE.length : caret };
}
var NOTE_SUGGESTIONS = 20;
function noteSuggestions(query, notes, limit = NOTE_SUGGESTIONS) {
  const typed2 = query.trim().toLowerCase();
  const words = typed2.split(/\s+/).filter((word) => word !== "");
  const rank = (note) => {
    const name = note.name.toLowerCase();
    const path = note.path.toLowerCase();
    if (typed2 === "") return 0;
    if (name === typed2) return 0;
    if (name.startsWith(typed2)) return 1;
    if (name.includes(typed2)) return 2;
    if (path.includes(typed2)) return 3;
    return words.every((word) => path.includes(word)) ? 4 : null;
  };
  const ranked = linkedNotes(notes).flatMap((note) => {
    const r = rank(note);
    return r === null ? [] : [{ note: { name: note.name, path: note.path, link: note.link }, rank: r }];
  });
  ranked.sort((a, b) => a.rank - b.rank || (typed2 === "" ? 0 : a.note.name.length - b.note.name.length) || compare(a.note.name, b.note.name) || compare(a.note.path, b.note.path));
  return ranked.slice(0, limit).map(({ note }) => note);
}
function compare(a, b) {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}
function withNoteLink(text, at, link2) {
  const written = `${OPEN}${link2}${CLOSE}`;
  return { text: text.slice(0, at.from) + written + text.slice(at.to), caret: at.from + written.length };
}
function noteOfLink(target, notes) {
  const bare2 = target.split("#")[0].split("|")[0].trim().replace(/^\//, "");
  if (bare2 === "") return null;
  const wanted = projectKey(withoutMd(bare2));
  const linked = linkedNotes(notes);
  const found = linked.find((note) => projectKey(withoutMd(note.path)) === wanted) ?? linked.find((note) => projectKey(withoutMd(note.path)).endsWith(`/${wanted}`)) ?? linked.find((note) => projectKey(note.name) === wanted);
  return found ? { name: found.name, path: found.path, link: found.link } : null;
}

// core/application/TaskReminders.ts
var HOUR_MINUTES5 = 60;
function clockOf2(date, minutes) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day, 0, minutes);
}
var TaskReminders = class {
  constructor(rules, clock) {
    this.rules = rules;
    this.clock = clock;
  }
  /** The open tasks on a time that remind, until their day ends, by start. */
  ringing(text) {
    const at = this.rules.moment();
    const now = this.clock.now();
    return openSlotted(this.rules.read(text, at).doc).filter((e) => e.task.reminder !== "none").map((e) => this.reminder(e, e.task.slot, at)).filter((r) => r.dayEnd > now).sort((a, b) => a.start.getTime() - b.start.getTime());
  }
  /**
   * The text after `action` on the reminding task whose line is `line`, the first of two alike; null when no such task is
   * left. A reminder still shown after its day ended names a slot that today's normalizing has already erased: it is
   * found in the file as it is.
   */
  act(text, line, action) {
    const at = this.rules.moment();
    const { doc } = this.rules.read(text, at);
    const found = this.find(doc, line);
    if (found) return this.rules.changeOf(doc, action(found), at).text;
    const asRead = this.find(this.rules.asRead(text, at), line);
    return asRead ? this.rules.changeAsRead(text, action(asRead), at).text : null;
  }
  find(doc, line) {
    const entry = openSlotted(doc).find((e) => e.raw === line);
    return entry ? keyOf(entry) : null;
  }
  reminder(entry, slot, at) {
    const nextDay = addDays(at.boundary.dayOfSlot(slot), 1);
    return {
      key: keyOf(entry),
      title: plainText(entry.task.text),
      startMinute: slot.start,
      endMinute: slot.end,
      kind: entry.task.reminder === "none" ? "notification" : entry.task.reminder,
      date: slot.date,
      start: clockOf2(slot.date, slot.start),
      dayEnd: clockOf2(nextDay, at.boundary.startHour * HOUR_MINUTES5)
    };
  }
};

// core/application/PhoneCalls.ts
var DoorError = class extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
};
var KEPT = (call) => call.snapshot();
var TASKS = {
  labelLevels: (c) => c.reads.labelLevels(),
  isBlank: (c, [text]) => c.reads.isBlank(text),
  draftMarks: (c, [labels]) => c.reads.draftMarks(labels ?? []),
  screen: (c, [date, filter]) => c.ask(c.reads.screenRead(date, filter)),
  dayView: (c, [date, filter]) => c.reads.dayView(KEPT(c), date, filter),
  soonWithoutDateView: (c) => c.reads.soonWithoutDateView(KEPT(c)),
  inboxView: (c) => c.reads.inboxView(KEPT(c)),
  backlogView: (c) => c.reads.backlogView(KEPT(c)),
  doneView: (c) => c.reads.doneView(KEPT(c)),
  search: (c, [query]) => c.ask(c.reads.searchRead(query)),
  screenOf: (c, [item2]) => c.reads.screenOf(KEPT(c), item2),
  reveal: (c, [item2]) => {
    c.run(c.writes.revealUnfold(item2));
    return c.reads.screenOf(KEPT(c), item2);
  },
  findIn: (c, [items, key]) => c.reads.findIn(items, key),
  listSections: (c) => c.reads.listSections(KEPT(c)),
  sectionOffer: (c, [date]) => c.reads.sectionOffer(KEPT(c), date),
  createInList: (c, [date, text]) => c.run(c.writes.createInList(date, text)),
  createInSoon: (c, [text]) => c.run(c.writes.createInSoon(text)),
  createAtTime: (c, [date, start3, text]) => c.run(c.writes.createAtTime(date, start3, text)),
  createInPlace: (c, [text, place, repeat, labels, project, filter, description]) => c.run(c.writes.createInPlace(text, place, repeat ?? null, labels ?? [], project, filter, description)),
  createWithId: (c, [text, place, repeat, labels, project, filter, description]) => c.run(c.writes.createWithId(text, place, repeat ?? null, labels ?? [], project, filter, description)),
  create: (c, [draft, slot]) => c.run(c.writes.create(draft, slot ?? void 0)),
  createSubtask: (c, [parent, draft]) => c.run(c.writes.createSubtask(parent, draft)),
  firstStep: (c, [key, text]) => c.run(c.writes.firstStep(key, text)),
  stepSubtask: (c, [key, text]) => c.run(c.writes.stepSubtask(key, text)),
  firstStepScreen: (_c, [view, key, under]) => firstStepScreen(view, key, under === true),
  firstStepProjects: (_c, [view, key, under]) => firstStepProjects(view, key, under === true),
  edit: (c, [key, draft]) => c.run(c.writes.edit(KEPT(c), key, draft)),
  keepTyped: (c, [key, draft, was]) => c.run(c.writes.keepTyped(key, draft, was ?? null)),
  placementOf: (c, [item2]) => c.reads.placementOf(item2),
  dayColumn: (c, [date]) => c.reads.dayColumn(date),
  columnSections: (c, [column, date]) => c.reads.columnSections(column, date),
  placementOfDay: (c, [date]) => c.reads.placementOfDay(date),
  placementOfColumn: (c, [column, date]) => c.reads.placementOfColumn(column, date),
  columnView: (c, [screen, column]) => c.reads.columnView(screen, column),
  placeOf: (c, [item2]) => c.reads.placeOf(KEPT(c), item2),
  ridesNow: (c, [item2, day]) => c.reads.ridesNow(item2, day),
  storedLine: (c, [item2, text]) => c.reads.storedLine(item2, text),
  projectNodeNamed: (c, [name]) => c.hasTasks() ? c.reads.projectNodeNamed(KEPT(c), name) : { node: null, candidates: [] },
  openTasks: (c, [filter]) => c.ask(c.reads.openTasksRead(filter)),
  projectHistory: (c, [node]) => c.ask(c.reads.projectHistoryRead(node)),
  listName: (c, [list]) => c.reads.listName(list),
  funnel: (c) => c.reads.funnel(),
  soonPart: (c, [item2]) => c.reads.soonPart(item2),
  placementTitle: (c, [placement]) => c.reads.placementTitle(placement),
  dayOfPlacement: (c, [placement]) => c.reads.dayOfPlacement(placement),
  setStatus: (c, [key, status]) => c.run(c.writes.setStatus(key, status)),
  toggleDone: (c, [key]) => c.run(c.writes.toggleDone(key)),
  setDueDate: (c, [key, date]) => c.run(c.writes.setDueDate(key, date ?? null)),
  setLabels: (c, [key, labels]) => c.run(c.writes.setLabels(key, labels)),
  setLabelsAll: (c, [steps]) => c.run(c.writes.setLabelsAll(steps)),
  setProject: (c, [keys, project]) => c.run(c.writes.setProject(keys, project ?? null)),
  projects: (c) => c.reads.projects(),
  toggleProject: (c, [keys, name]) => c.run(c.writes.toggleProject(keys, name)),
  newProject: (c, [name, keys]) => {
    const made = c.run(c.writes.newProject(name, keys ?? []));
    return made === null ? null : new ProjectIndex(c.tree()).refOf(made);
  },
  projectsScreen: (c, [node]) => c.ask(c.reads.projectsScreenRead(node ?? void 0)),
  funnelView: (c, [wide]) => c.ask(c.reads.funnelViewRead(wide === true)),
  projectNoteView: (c, [path, wide]) => c.ask(c.reads.projectNoteViewRead(path, wide === true)),
  pickProjectNode: (c, [node, wide]) => c.keepProjectsScreen(picked(c.projectsScreen, c.tree(), node, wide === true)),
  firstView: (c, [wide, note]) => {
    if (note !== true) c.keepProjectsScreen(gestureGone(c.projectsScreen));
    return c.reads.firstView(wide === true, note === true);
  },
  foundAt: (c, [item2, at]) => {
    c.run(c.writes.revealUnfold(item2));
    return c.ask(c.reads.foundAtRead(item2, at));
  },
  filterHides: (c, [item2, filter]) => c.ask(c.reads.filterHidesRead(item2, filter ?? null)),
  startCarry: (c, [start3, wide]) => c.keepProjectsScreen(carryStarted(c.projectsScreen, start3, wide === true, c.tree())),
  carryAt: (c, [at, nowMs]) => {
    const doc = c.hasTasks() ? c.snapshot().doc : null;
    const { state, wait } = carriedAt(c.projectsScreen, at, nowMs, c.tree(), doc);
    c.keepProjectsScreen(state);
    return { wait };
  },
  carryOnNode: (c, [node]) => {
    const carry = c.projectsScreen.carry;
    const target = node === "none" ? null : projectOfNode(node);
    if (target !== null || node === "none") {
      if (carry?.cards && carry.cards.length > 0) c.run(c.writes.dropOnProject(carry.cards, target));
      else if (carry && carry.keys.length > 0) c.run(c.writes.dropTasksOnProject(carry.keys, target, carry.under));
    }
    c.keepProjectsScreen(carryEnded(c.projectsScreen, "dropped", c.tree(), c.hasTasks() ? c.snapshot().doc : null));
    return null;
  },
  endCarry: (c, [how]) => c.keepProjectsScreen(carryEnded(c.projectsScreen, how, c.tree(), c.hasTasks() ? c.snapshot().doc : null)),
  endProjectName: (c) => c.keepProjectsScreen(nameEnded(c.projectsScreen)),
  setFunnelPlace: (c, [place]) => {
    const at = funnelPlaceOf(place, c.settings.soonSplit);
    if (c.projectsScreen.place !== at) c.keepProjectsScreen({ ...c.projectsScreen, place: at });
  },
  firstPlace: (c) => {
    c.keepProjectsScreen(gestureGone(c.projectsScreen));
    return funnelPlaceOf(c.projectsScreen.place, c.settings.soonSplit);
  },
  clearProjectFilter: (c) => c.keepProjectsScreen(everyFilterCleared(c.projectsScreen)),
  clearFilter: (c) => c.keepProjectsScreen(filterCleared(c.projectsScreen)),
  setTopicFilter: (c, [text, ids]) => c.keepProjectsScreen(c.hasTasks() ? topicStarted(c.projectsScreen, text, ids, c.snapshot().doc) : topicCleared(c.projectsScreen)),
  setProjectsPanel: (c, [open]) => {
    if (c.projectsScreen.panelOpen === true !== (open === true)) c.keepProjectsScreen({ ...c.projectsScreen, panelOpen: open === true });
  },
  setViewMode: (c, [mode]) => c.keepProjectsScreen(withMode(c.projectsScreen, mode)),
  setNoteViewMode: (c, [mode]) => c.keepProjectsScreen({ ...c.projectsScreen, noteView: mode }),
  toggleSubprojects: (c) => c.keepProjectsScreen(toggledSubprojects(c.projectsScreen)),
  dropTasksOnProject: (c, [keys, to, filter]) => {
    const target = to === "none" ? null : projectOfNode(to);
    if (target === null && to !== "none") return null;
    return c.run(c.writes.dropTasksOnProject(keys, target, filter ?? null));
  },
  selectProjectNode: (c, [node]) => c.keepProjectsScreen(selected(c.projectsScreen, c.tree(), c.hasTasks() ? c.snapshot().doc : null, node)),
  createProject: (c, [name, place]) => {
    const made = c.run(c.writes.createProject(name, place));
    if (made === null) return null;
    c.keepProjectsScreen(selected(c.projectsScreen, c.tree(), c.snapshot().doc, projectNodeOf(made)));
    return new ProjectIndex(c.tree()).refOf(made);
  },
  moveProject: (c, [name, place]) => c.run(c.writes.moveProject(name, place)),
  renameProject: (c, [from, to]) => {
    const renamed2 = c.run(c.writes.renameProject(from, to));
    if (renamed2) c.keepProjectsScreen(renamedIn(c.projectsScreen, from, c.rules.cleanName(to)));
    return renamed2;
  },
  dropInProjects: (c, [cards, place, node]) => c.run(c.ask(c.writes.dropInProjects(cards, place, node ?? void 0))),
  projectsDropPreview: (c, [cards, place, node]) => c.ask(c.writes.projectsDropPreview(cards, place, node ?? void 0)),
  deleteProject: (c, [name]) => c.run(c.writes.deleteProject(name)),
  setProjectFolder: (c, [name, folder]) => c.run(c.writes.setProjectFolder(name, folder === true)),
  setProjectNote: (c, [name, link2]) => c.run(c.writes.setProjectNote(name, link2 ?? null)),
  dropOnProject: (c, [cards, to]) => {
    const target = to === "none" ? null : projectOfNode(to);
    if (target === null && to !== "none") return null;
    return c.run(c.writes.dropOnProject(cards, target));
  },
  isBlankProjectName: (c, [name]) => c.rules.cleanName(name) === null,
  setReminder: (c, [key, reminder]) => c.run(c.writes.setReminder(key, reminder)),
  toggleLabel: (c, [keys, name]) => c.run(c.ask(c.writes.toggleLabel(keys, name))),
  removeDue: (c, [keys]) => c.run(c.writes.removeDue(KEPT(c), keys)),
  menu: (c, [item2, from, screen]) => c.reads.menu(item2, from, screen),
  bulkMenu: (c, [picked2, screen]) => c.reads.bulkMenu(picked2, screen),
  pickStatus: (c, [keys, id]) => c.run(c.writes.pickStatus(keys, id)),
  decideLater: (c, [keys, date]) => c.run(c.writes.decideLater(keys, date ?? null)),
  postponeAll: (c, [keys, date]) => c.run(c.writes.postponeAll(KEPT(c), keys, date)),
  sendTo: (c, [keys, placement]) => c.run(c.writes.sendTo(KEPT(c), keys, placement)),
  setRepeatAll: (c, [keys, rule]) => c.run(c.writes.setRepeatAll(KEPT(c), keys, rule ?? null)),
  removeAll: (c, [keys]) => c.run(c.writes.removeAll(keys)),
  carried: (c, [lifted2, picked2]) => c.reads.carried(lifted2, picked2),
  setCollapsed: (c, [key, collapsed]) => c.run(c.writes.setCollapsed(key, collapsed)),
  toggleCollapsed: (c, [key]) => c.run(c.writes.toggleCollapsed(key)),
  unfoldAbove: (c, [key]) => c.run(c.writes.unfoldAbove(key)),
  setRepeat: (c, [key, rule]) => c.run(c.writes.setRepeat(key, rule ?? null)),
  stop: (c, [key]) => c.run(c.writes.stop(key)),
  rename: (c, [key, text]) => c.run(c.writes.rename(KEPT(c), key, text)),
  fullTree: (c, [item2]) => c.reads.fullTree(item2),
  setDescription: (c, [key, markdown]) => c.run(c.writes.setDescription(key, markdown)),
  editDescription: (c, [key, edit]) => c.run(c.writes.editDescription(key, edit)),
  addSubtasks: (c, [key, texts]) => c.run(c.writes.addSubtasks(KEPT(c), key, texts)),
  remove: (c, [key]) => c.run(c.writes.remove(key)),
  lineOf: (c, [key]) => c.ask(c.reads.lineOfRead(key)),
  find: (c, [key, text]) => c.reads.find(KEPT(c), key, text),
  moveBefore: (c, [key, before, date]) => c.run(c.writes.moveBefore(key, before ?? null, date)),
  nest: (c, [key, parent, before]) => c.run(c.writes.nest(key, parent, before ?? null)),
  setSlot: (c, [key, slot]) => c.run(c.writes.setSlot(key, slot)),
  shownSpan: (c, [item2, day]) => c.reads.shownSpan(item2, day),
  dropSpan: (c, [item2, from, start3]) => c.reads.dropSpan(item2 ?? null, from, start3),
  newSlot: (c, [day, start3]) => c.reads.newSlot(day, start3),
  snap: (_c, [minute, hourPx, tolerancePx]) => snapMinute(minute, hourPx, tolerancePx),
  stretch: (c, [item2, day, edge, minute]) => c.reads.stretch(item2, day, edge, minute),
  resize: (c, [key, day, edge, minute, min]) => c.run(c.writes.resize(KEPT(c), key, day, edge, minute, min)),
  clearSlot: (c, [key, place]) => c.run(c.writes.clearSlot(key, place ?? void 0)),
  moveToList: (c, [key, date]) => c.run(c.writes.moveToList(key, date)),
  moveToSoon: (c, [key, date]) => c.run(c.writes.moveToSoon(key, date)),
  postpone: (c, [key, date]) => c.run(c.writes.postpone(key, date)),
  moveToEnd: (c, [key, section]) => c.run(c.writes.moveToEnd(key, section)),
  moveToGroup: (c, [key, list, group, before, date]) => c.run(c.writes.moveToGroup(key, list, group ?? null, before ?? null, date ?? void 0)),
  createGroup: (c, [key, list, name, date]) => c.run(c.writes.createGroup(key, list, name, date ?? void 0)),
  toSection: (c, [keys, name]) => c.run(c.writes.toSection(KEPT(c), keys, name ?? null)),
  moveGroup: (c, [list, group, place]) => c.run(c.writes.moveGroup(list, group ?? null, place)),
  groupPreview: (c, [list, group, place, day, filter]) => c.ask(c.writes.groupPreview(list, group ?? null, place, day, filter)),
  renameGroup: (c, [list, group, name, day]) => c.run(c.ask(c.writes.renameGroup(list, group, name, day ?? void 0))),
  removeGroup: (c, [list, group, day]) => c.run(c.writes.removeGroup(list, group, day ?? void 0)),
  createSection: (c, [name, place]) => c.run(c.writes.createSection(name, place)),
  applyAll: (c, [steps]) => c.run(c.writes.applyAll(steps)),
  drop: (c, [tasks, to, day, filter]) => c.run(c.ask(c.writes.drop(tasks, to, day, filter, c.projectsScreen.carry))),
  landing: (c, [tasks, to, day, filter]) => c.ask(c.writes.landing(tasks, to, day, filter, c.projectsScreen.carry)),
  dropPreview: (c, [tasks, to, day, filter]) => c.ask(c.writes.dropPreview(tasks, to, day, filter, c.projectsScreen.carry)),
  takes: (c, [origins, to]) => c.ask(c.reads.takesRead(origins, to)),
  opensGaps: (c, [origins, column, day]) => c.reads.opensGaps(origins, column, day),
  resizedSlot: (c, [item2, day, edge, minute, min]) => c.reads.resizedSlot(item2, day, edge, minute, min),
  normalize: (c) => c.normalize(),
  createFile: (c) => {
    if (c.hasTasks()) throw new DoorError("failed", "the tasks file is there already");
    c.effects.tasks = c.rules.emptyFile();
  }
};
var KEPT_TASKS = {
  /** `pickProjectNode` on a wide screen. */
  tapProjectNode: (c, [node]) => c.keepProjectsScreen(tapped(c.projectsScreen, c.tree(), node)),
  /** A folded branch opened without choosing its node. */
  unfoldProjectNode: (c, [node]) => c.keepProjectsScreen(unfolded2(c.projectsScreen, node)),
  /** A held card's pause over a row, as `carryAt` acts on it. */
  hoverProjectNode: (c, [node]) => {
    const doc = c.hasTasks() ? c.snapshot().doc : null;
    c.keepProjectsScreen(hovered(c.projectsScreen, c.tree(), doc, panelRows(c.tree(), doc, c.projectsScreen), node));
  },
  /** By stage went: nothing to keep. */
  setProjectsMode: () => null
};
var KEPT_TASK_NAMES = Object.keys(KEPT_TASKS);
var oldSpot = (place) => place === "projects" ? "inbox" : place;
var KEPT_RULES = {
  placeShowing: (column, place) => column === "projects" ? oldSpot(place) : funnelPlaceShowing(column, oldSpot(place)),
  shownLists: (place, split3) => shownLists(place, split3 === true),
  shownEntryLists: (place, split3) => place === "projects" ? ["projects"] : shownLists(place, split3 === true)
};
function boundaryOf2(c) {
  return c.rules.moment().boundary;
}
var DAYS2 = {
  today: (c) => c.rules.today(),
  relation: (c, [date]) => dayRelation(date, c.rules.today()),
  step: (_c, [date, days]) => addDays(date, days),
  stepFunnel: (c, [from, shift]) => stepFunnel(from, shift, c.rules.today(), c.settings.soonSplit),
  funnelPlaceShowing: (c, [column, spot]) => funnelPlaceShowing(column, spot, c.settings.soonSplit),
  viewEntryLists: (c, [mode, spot]) => viewEntryLists(mode, spot, c.settings.soonSplit),
  openAt: (c, [date]) => dayOpening(date, boundaryOf2(c), c.rules.today(), c.now, c.settings.scrollToHour),
  week: (c, [which]) => weekOf(c.rules.today(), which === "next" ? "next" : "this"),
  days: (_c, [from, count]) => daysFrom(from, count),
  dayNamed: (c, [text]) => dayNamed(String(text), c.rules.today()),
  weekday: (_c, [date]) => weekdayName(date),
  side: (c, [date]) => daySide(date, c.rules.today()),
  firstDueDay: (c) => firstDueDay(c.rules.today()),
  clockAt: (c, [minute]) => clockOf(boundaryOf2(c), minute),
  hourLabels: (c) => hourLabels(boundaryOf2(c)),
  offset: (_c, [from, to]) => daysBetween(from, to),
  /** Where a day begins: the hour it starts at. The `boundary.*` calls place by it. */
  boundary: (c) => ({ startHour: boundaryOf2(c).startHour })
};
var BOUNDARY = {
  startHour: (c) => boundaryOf2(c).startHour,
  dayOf: (c, [ms]) => boundaryOf2(c).dayOf(new Date(ms)),
  dayOfSlot: (c, [slot]) => boundaryOf2(c).dayOfSlot(slot),
  offsetOf: (c, [day, ms]) => boundaryOf2(c).offsetOf(day, new Date(ms)),
  clipToDay: (c, [day, startMs, endMs]) => boundaryOf2(c).clipToDay(day, new Date(startMs), new Date(endMs)),
  spanOf: (c, [slot, day]) => boundaryOf2(c).spanOf(slot, day),
  slotAt: (c, [day, start3, end]) => boundaryOf2(c).slotAt(day, start3, end ?? null),
  hourAt: (c, [index]) => boundaryOf2(c).hourAt(index),
  offsetOfHour: (c, [hour]) => boundaryOf2(c).offsetOfHour(hour),
  clamp: (c, [slot, step]) => boundaryOf2(c).clamp(slot, step)
};
function wireEvent(e, calendar) {
  const { start: start3, end, ...rest } = e;
  return { ...rest, startMs: start3.getTime(), endMs: end.getTime(), past: calendar.isPast(e) };
}
function wireDay(day, calendar) {
  const wire = (events) => events.map((e) => wireEvent(e, calendar));
  return {
    events: wire(day.events),
    allDay: wire(day.allDay),
    timed: wire(day.timed),
    statuses: day.statuses.map(({ updatedAt, ...rest }) => ({ ...rest, updatedAtMs: updatedAt === null ? null : updatedAt.getTime() })),
    stale: day.stale,
    alert: day.alert,
    words: day.words
  };
}
var FETCHED_BY_DEFAULT = ["google"];
function readingOf(c) {
  const files = /* @__PURE__ */ new Map();
  const problems = /* @__PURE__ */ new Map();
  for (const source of CALENDAR_SOURCES) {
    const text = c.context.calendars?.[source] ?? null;
    if (text === null) {
      problems.set(source, { kind: "fileMissing" });
      continue;
    }
    try {
      files.set(source, readCalendarFile(text, source));
    } catch (e) {
      problems.set(source, e instanceof SourceProblemError ? e.problem : { kind: "failed", detail: e instanceof Error ? e.message : String(e) });
    }
  }
  const fetched = c.context.fetched ?? FETCHED_BY_DEFAULT;
  return { sources: CALENDAR_SOURCES, files, problem: (s) => problems.get(s) ?? null, fed: (s) => fetched.includes(s) };
}
function calendarDay(c) {
  const reading = readingOf(c);
  const day = new CalendarDay(reading, c.settings, c.now);
  const carried2 = day.carryOver(true);
  if (!carried2) return day;
  c.saveSettings(carried2);
  return new CalendarDay(reading, c.settings, c.now);
}
var CALENDARS = {
  events: (c, [date]) => {
    const day = calendarDay(c);
    return wireDay(day.events(date), day);
  },
  isPast: (c, [event]) => new CalendarDay(readingOf(c), c.settings, c.now).isPast({ end: new Date(event.endMs) }),
  known: (c) => calendarDay(c).known(),
  setShown: (c, [account, title, shown3]) => {
    c.saveSettings(calendarDay(c).shownChange(account, title, shown3));
  },
  files: (c) => calendarFiles(c),
  sources: (c) => CALENDAR_SOURCES.map((source) => ({ source, path: calendarPath(source, c.settings) })),
  meetings: (c, [fromMs, toMs]) => meetings(c, fromMs, toMs)
};
function calendarFiles(c) {
  return CALENDAR_SOURCES.map((source) => calendarPath(source, c.settings));
}
function meetings(c, fromMs, toMs) {
  return calendarDay(c).timedBetween(new Date(fromMs), new Date(toMs)).map((e) => ({ title: e.title, startMs: e.start.getTime(), endMs: e.end.getTime() }));
}
var SETTINGS_METHODS = [
  "form",
  "setTasksFile",
  "setSection",
  "refusedSectionName",
  "setSoonSplit",
  "setMarker",
  "setCount",
  "setDayStartHour",
  "setLabelTag",
  "setLabelPaint",
  "setCardHeight",
  "setCardGap",
  "setZoomLevels",
  "renameLabel",
  "recolourLabel",
  "setLabelPrefix",
  "refusedLabelName",
  "removeLabel",
  "addLabel",
  "moveLabel",
  "colourOf",
  "typedColour",
  "renamePreset",
  "removePreset",
  "addPreset",
  "movePreset",
  "setUngrouped",
  "setGoogleClientId",
  "setWorkCalendarFile"
];
var SETTINGS = Object.fromEntries(
  SETTINGS_METHODS.map((name) => [
    name,
    (c, args) => {
      const answer2 = new SettingsServiceImpl(c.store, c)[name](...args);
      return answer2 instanceof Promise ? null : answer2;
    }
  ])
);
var SCREEN_SETTINGS = {
  get: (c) => screenSettingsOf(c.settings)
};
function reminderTime(start3, end) {
  return end === null ? minutesToHHMM(start3) : `${minutesToHHMM(start3)}–${minutesToHHMM(end % MINUTES_PER_DAY)}`;
}
function onReminder(c, id, action) {
  if (!c.write((text) => new TaskReminders(c.rules, c.clock).act(text, id, action))) throw new DoorError("staleTask", `no reminding task ${id}`);
}
var REMINDERS = {
  list: (c) => new TaskReminders(c.rules, c.clock).ringing(c.tasks()).map(
    ({ key, startMinute, endMinute, start: start3, dayEnd: dayEnd2, title, kind, date }) => ({
      id: key.raw,
      title,
      body: reminderTime(startMinute, endMinute),
      kind,
      date,
      startMs: start3.getTime(),
      dayEndMs: dayEnd2.getTime()
    })
  ),
  complete: (c, [id]) => onReminder(c, id, (key) => c.rules.setStatus(key, "done")),
  /** The task stays on its time; it no longer reminds. */
  silence: (c, [id]) => onReminder(c, id, (key) => c.rules.setReminder(key, "none")),
  snooze: (c, [id, minutes]) => onReminder(c, id, (key) => c.rules.snooze(key, minutes))
};
var CAPTURE_LISTS = ["inbox", "now", "soon", "backlog"];
var SPLIT_CAPTURE_LISTS = ["inbox", "now", "soonNear", "soonFar", "backlog"];
function capturedList(list, split3) {
  if (split3) return list === "soon" ? "soonNear" : list;
  return list === "soonFar" || list === "soonNear" ? "soon" : list;
}
var CAPTURE = {
  add: (c, [list, typed2, recording, tag, project]) => {
    const title = captureTitle({ typed: typed2, recording: recording ?? null, tag: tag ?? "" });
    if (title === "") throw new DoorError("blank", "the task has no title");
    c.write((text) => c.rules.change(text, c.rules.placeNew(title, { kind: "list", list: capturedList(list, c.settings.soonSplit), group: null, before: null }, null, [], project ?? null)).text);
  },
  /** The New Task sheet's Project row for the project chosen (null: none; at the start, the view's `ScreenView.project`): the quick entry's Project button, its page and whether it is lit. */
  project: (c, [chosen]) => {
    const known = c.reads.projects();
    const name = chosen ?? null;
    return entryProject(isFolderRef(name, known) ? null : name, known);
  },
  lists: (c) => (c.settings.soonSplit ? SPLIT_CAPTURE_LISTS : CAPTURE_LISTS).map((list) => ({ list, name: c.settings.sections[list] }))
};
var HISTORY = {
  undo: (c) => c.undo("undo"),
  redo: (c) => c.undo("redo"),
  canUndo: (c) => new UndoSteps(c.context.history).canUndo(),
  canRedo: (c) => new UndoSteps(c.context.history).canRedo()
};
var RULES = {
  sameSlot,
  sameRule: (a, b) => sameRule(a ?? null, b ?? null),
  editRepeat,
  repeatDraft: (day, rule) => repeatDraft(day, rule ?? null),
  keyId,
  fitLevel,
  gapAt,
  groupPlaceOf,
  placeOfDrop: (cards, place, home) => placeOfDrop(cards, place, home ?? null),
  sameGap,
  cardDue: (item2, day) => cardDue(item2, day ?? null),
  textParts,
  labelTitle,
  prefixedTitle,
  isPresetColor,
  usableColor,
  placesInGap,
  noteTags,
  projectNotes: (notes, tag) => projectNotesOfTexts(notes, tag),
  projectsTakes: (view, cards, place) => projectsTakes(view, cards, place),
  projectsPlusPlace: (view, place) => projectsPlusPlace(view, place),
  projectsGap: (rows, gap, depth, lifted2) => projectsGap(rows, gap, depth, lifted2 ?? null),
  projectsLevels: (rows, gap, lifted2) => projectsLevels(rows, gap, lifted2 ?? null),
  projectsDrop: (rows, gap, shift, lifted2) => projectsDrop(rows, gap, shift, lifted2 ?? null),
  projectNodeOf,
  shadesOf,
  inkOf,
  eventHex,
  bgAlphaFor,
  eventColors: (hex, bgAlpha, theme) => eventColors(hex, bgAlpha ?? EVENT_BG_ALPHA, theme ?? "dark"),
  dayTitle,
  dueLabel,
  eventLevels,
  stackTasks,
  overlayLeft,
  stackCorner,
  timeParts,
  durationParts,
  pastEventPaint,
  formatZoomLevels,
  levelsFor,
  gridAt,
  gridMarks,
  zoomAfterPinch: (hourPx, wholeDayPx, levels) => zoomAfterPinch(hourPx, wholeDayPx ?? null, levels),
  zoomShown: (saved, wholeDayPx, levels) => zoomShown(saved, wholeDayPx ?? null, levels),
  labelHidesNearNow: (y, nowY, lift, pillHeight) => labelHidesNearNow(y, nowY ?? null, lift, pillHeight),
  levelAt,
  carriedMiddle,
  placeAt: (cards, y, level, shift, room, heads, held, hysteresis) => placeAt(cards, y, level, shift, room ?? null, heads ?? [], held ?? null, hysteresis ?? 0),
  branchOf,
  gapBranch,
  swipeLanding,
  funnelPlaceShowing,
  endsSelection,
  stackedLists,
  viewEntryLists,
  layoutWidths,
  layoutShareAt,
  projectsEntryLook,
  wholeWidth,
  grownStart,
  listWidths,
  listShareOf,
  /** The app reads `{ width, snapped }`: the divider holds to no middle now, so `snapped` is always false. */
  dividerAt: (wanted, widths) => ({ width: dividerAt(wanted, widths), snapped: false }),
  repeatSentence,
  onTheDay,
  canPick,
  screenListDoes,
  screenListColumn,
  screenCardFrom,
  foundDrawsDone,
  searchShowsPaths,
  levelsBetween,
  subtreeEnd,
  treeWidths,
  missingFileWords,
  pickedWords,
  tapPick,
  setPicking,
  pressedBeside,
  liftedPicks,
  listCardMenuFrom,
  originOf,
  undoNotice
};
var CONSTANTS = { PROJECTS_HOVER_MS, PROJECTS_INDENT, REMINDER_KINDS, MINUTES_PER_DAY, DESCRIPTION_TEMPLATE, PRIORITY_COLORS, CLEAR_COLOR, EVENT_BG_ALPHA, LISTS: GROUPED_LISTS, NO_PICKS, DEFAULT_ZOOM_LEVELS, DEFAULT_ZOOM_HOUR, SHOWN_LISTS, FUNNEL_PLACES, ROW_LISTS, VIEW_WORDS, SWIPE_FLICK_SPEED, CARD_HEIGHTS, CARD_GAPS, DEFAULT_CARD_SIZE, LIST_WIDTHS, DEFAULT_LIST_SHARE, DESCRIPTION_PAUSE_MS, REPEAT_WORDS, CAREFUL_SPEED, MOST_CARD_COLORS, NO_DAY_EVENTS };
var TIMELINE = {
  zoomLevels: (c) => zoomLevelsOf(c.context.settings?.trim() ? JSON.parse(c.context.settings) : null)
};
function lookOf(c, look) {
  return {
    cards: (column) => look.cards[column] ?? [],
    sections: (column) => look.sections?.[column] ?? [],
    sectioned: (column) => look.sectioned?.[column] ?? false,
    day: () => look.day,
    today: () => c.rules.today(),
    shown: () => look.shown,
    parts: (column) => look.parts?.[column] ?? [],
    filter: () => look.filter ?? null
  };
}
var ENTRY_METHODS = [
  "listEntry",
  "openAtEnd",
  "openFromPlus",
  "plusOpens",
  "openIn",
  "openSlot",
  "openAtDrop",
  "openAt",
  "subtaskSpot",
  "renameSpot",
  "stackSpot",
  "stackEntry",
  "open",
  "type",
  "setLabels",
  "toggleLabel",
  "setRepeat",
  "setProject",
  "toggleProject",
  "openDescription",
  "typeDescription",
  "typeOver",
  "indent",
  "toggleSection",
  "enter",
  "blur",
  "escape",
  "choosePlace",
  "moveToEnd",
  "placeOf",
  "call",
  "unshown",
  "done",
  "job"
];
function entryCall(name) {
  return (c, [session, look, ...args]) => {
    const changes = [];
    const jobs = [];
    const kept = session ?? emptySession();
    const entry = new QuickEntry(c.reads, lookOf(c, look), kept, (state, drawnNext) => changes.push({ state, drawnNext: drawnNext === true }), (job) => jobs.push(job));
    let value;
    if (name === "state") value = entry.state;
    else if (name === "renaming") value = entry.renaming;
    else if (name === "shown") {
      const [id, created, coming] = args;
      entry.shown(id, created ?? null, (column) => coming?.[column] ?? []);
    } else value = entry[name](...args);
    return { session: entry.session, state: entry.state, changes, jobs, value: value === void 0 ? null : value, renamed: entry.renamed };
  };
}
var ENTRY = Object.fromEntries([...ENTRY_METHODS, "state", "renaming", "shown"].map((name) => [name, entryCall(name)]));
var SECTION_NAME = {
  end: (_c, [ended, event, text]) => sectionNameEnd(ended === true, event, text ?? "")
};
var REPEAT_PAGE = {
  end: (_c, [own, held]) => repeatPageEnd(own ?? null, held ?? null)
};
var DESCRIPTION = {
  open: (_c, [description]) => descriptionOpen(description ?? null),
  typed: (_c, [state]) => descriptionTyped(state),
  save: (_c, [state, text]) => descriptionSave(state, text === void 0 || text === null ? void 0 : String(text)),
  read: (_c, [state, description, editor]) => descriptionRead(state, description ?? null, editor)
};
var NOTES = {
  linkQuery: (_c, [text, caret]) => linkQuery(text, caret),
  suggest: (_c, [query, notes, limit]) => noteSuggestions(query, notes, limit ?? void 0),
  insert: (_c, [text, at, link2]) => withNoteLink(text, at, link2),
  open: (_c, [target, notes]) => noteOfLink(target, notes)
};
var PROJECTS = {
  noteUrl: (_c, [link2, vault]) => noteUrl(link2, vault)
};
function noteUrl(link2, vault) {
  const file = link2.split("|")[0].split("#")[0].trim();
  return `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(file)}`;
}
var SPACES = {
  tasks: { ...TASKS, ...KEPT_TASKS },
  days: { ...DAYS2, stepScreen: (c, [from, shift]) => {
    const at = from;
    return stepFunnel({ mode: at.mode === "projects" ? "done" : at.mode, date: at.date }, shift, c.rules.today(), c.settings.soonSplit);
  } },
  boundary: BOUNDARY,
  calendars: CALENDARS,
  history: HISTORY,
  settings: SETTINGS,
  screenSettings: SCREEN_SETTINGS,
  entry: ENTRY,
  sectionName: SECTION_NAME,
  repeatPage: REPEAT_PAGE,
  description: DESCRIPTION,
  reminders: REMINDERS,
  capture: CAPTURE,
  timeline: TIMELINE,
  notes: NOTES,
  projects: PROJECTS,
  rules: { ...Object.fromEntries(Object.entries({ ...RULES, ...KEPT_RULES }).map(([name, fn]) => [name, (_c, args) => fn(...args)])), constants: () => CONSTANTS }
};

// core/application/PhoneDoor.ts
var SETTINGS_FILE = ".obsidian/plugins/task-calendar/data.json";

// agent/main.ts
var START_DAYS = 14;
var START_DONE_LIMIT = 200;
var DONE_LEFT_OUT = `left out: when a task was closed is read from the vault's git (its hourly backups), about a second or more; start reads no git. Ask start --done, or run done --since -${START_DAYS} --limit ${START_DONE_LIMIT}`;
var UsageError = class extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
};
var VALUED = ["--vault", "--project", "--days", "--to", "--section", "--under", "--time", "--label", "--note", "--day", "--desc", "--dialog", "--result", "--stopped", "--limit", "--minutes", "--energy", "--place", "--who", "--before", "--since", "--by"];
var FLAGS = ["--pretty", "--no-subprojects", "--no-project", "--done", "--brief", "--dry-run", "--skip-stale", "--off", "--new", "--history"];
var ANY = ["--vault", "--pretty"];
var WRITES = {
  add: { options: ["--to", "--section", "--under", "--time", "--project", "--label", "--note"], words: "text", ref: false },
  rename: { options: [], words: "text", ref: true },
  "first-step": { options: [], words: "text", ref: true },
  subtasks: { options: [], words: "texts", ref: true },
  fold: { options: [], words: "none", ref: true },
  unfold: { options: [], words: "none", ref: true },
  move: { options: ["--section"], words: "text", ref: true, field: "to" },
  time: { options: ["--day"], words: "text", ref: true, field: "time" },
  undate: { options: [], words: "none", ref: true },
  status: { options: [], words: "text", ref: true, field: "status" },
  section: { options: ["--new"], words: "text", ref: true, field: "name" },
  label: { options: ["--off"], words: "text", ref: true, field: "name" },
  assign: { options: ["--off", "--new"], words: "text", ref: true, field: "name" },
  describe: { options: ["--desc"], words: "text", ref: true, field: "markdown" },
  note: { options: ["--desc"], words: "text", ref: true },
  context: { options: ["--desc"], words: "text", ref: true },
  trace: { options: ["--dialog", "--result", "--stopped", "--desc"], words: "none", ref: true },
  nest: { options: ["--before"], words: "text", ref: true, field: "under" },
  lift: { options: ["--section"], words: "text", ref: true, field: "to" },
  repeat: { options: [], words: "text", ref: true, field: "rule" },
  "decide-later": { options: [], words: "textOrNone", ref: true, field: "to" }
};
var OTHERS = {
  today: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
  day: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
  week: ["--project", "--no-project", "--no-subprojects", "--brief", "--days", "--history"],
  soon: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
  inbox: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
  backlog: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
  all: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
  start: ["--done"],
  projects: [],
  project: ["--no-subprojects", "--done", "--brief", "--history"],
  search: ["--brief", "--history"],
  task: ["--history"],
  history: ["--days"],
  done: ["--since", "--limit", "--days"],
  review: ["--days"],
  conflicts: [],
  help: [],
  apply: ["--dry-run", "--skip-stale"],
  undo: ["--dry-run"],
  journal: ["--limit"],
  meta: ["--limit", "--minutes", "--energy", "--place", "--who", "--by", "--dry-run"],
  "claude-link": []
};
var PROGRAM_COMMANDS = [...Object.keys(OTHERS), ...Object.keys(WRITES)];
var STEP_TEXTS = ["task", "as", "text", "to", "section", "under", "time", "day", "note", "status", "name", "markdown", "desc", "dialog", "result", "stopped", "before"];
var STEP_LISTS = ["texts", "project", "label"];
var STEP_FLAGS = ["off", "new"];
var CODES = /* @__PURE__ */ new Set([
  "tasksFileMissing",
  "unknownCommand",
  "badArgument",
  "unknownProject",
  "unknownSection",
  "unknownLabel",
  "staleTask",
  "unknownTask",
  "notAllowed",
  "blank",
  "fileChanged",
  "undoConflict",
  "unknownPack",
  "nothingToUndo",
  "busy"
]);
async function runProgram(argv, agentFor2) {
  let pretty = argv.includes("--pretty");
  let program = null;
  const told = (value) => {
    const broken = program?.broken() ?? [];
    return broken.length > 0 && value !== null && typeof value === "object" && !Array.isArray(value) ? { ...value, broken } : value;
  };
  try {
    const parsed = parse(argv);
    pretty = parsed.pretty;
    program = await agentFor2({ vault: parsed.vault, subprojects: !parsed.flags.has("--no-subprojects") });
    return { text: json(told(await answer(program, parsed)), pretty), code: 0 };
  } catch (e) {
    return { text: json(told(errorOf(e)), pretty), code: 1 };
  }
}
async function answer(program, p) {
  const agent = program.reads;
  const value = (option) => p.values.get(option)?.[0];
  const filter = { ...value("--project") !== void 0 && { project: value("--project") }, ...p.flags.has("--no-project") && { noProject: true }, ...p.flags.has("--brief") && { brief: true }, ...p.flags.has("--history") && { history: true } };
  if (p.command in WRITES) return program.apply([stepOf3(p)], { dryRun: p.flags.has("--dry-run") });
  switch (p.command) {
    case "today":
      return none(p) ?? agent.today(filter);
    case "day":
      return agent.day(one2(p, "a day: YYYY-MM-DD, today, tomorrow, yesterday, +N or -N"), filter);
    case "week": {
      if (p.words.length > 1) throw new UsageError("badArgument", "week takes this, next or a day");
      const days = value("--days");
      return agent.week({ ...p.words[0] !== void 0 && { which: p.words[0] }, ...days !== void 0 && { count: /^\d+$/.test(days) ? Number(days) : Number.NaN } }, filter);
    }
    case "soon":
      return none(p) ?? agent.soon(filter);
    case "inbox":
      return none(p) ?? agent.inbox(filter);
    case "backlog":
      return none(p) ?? agent.backlog(filter);
    case "all":
      return none(p) ?? agent.all(filter);
    case "projects":
      return none(p) ?? agent.projects();
    case "start":
      return none(p) ?? start(program, p.flags.has("--done"));
    case "project":
      return agent.project(all(p, "a project's name"), p.flags.has("--done"), p.flags.has("--brief"), p.flags.has("--history"));
    case "search":
      return agent.search(all(p, "the text to search"), p.flags.has("--brief"), p.flags.has("--history"));
    case "task":
      return agent.task(one2(p, "a task's ref"), p.flags.has("--history"));
    case "history":
      return agent.history(one2(p, "a task's ref"), whole(value("--days")));
    case "done": {
      none(p);
      const since = value("--since");
      const days = whole(value("--days"));
      const limit = whole(value("--limit"));
      return agent.done({ ...since !== void 0 && { since }, ...days !== void 0 && { days }, ...limit !== void 0 && { limit } });
    }
    case "review":
      return none(p) ?? agent.review(whole(value("--days")));
    case "conflicts":
      return none(p) ?? agent.conflicts();
    case "help":
      return agent.help();
    case "apply":
      return program.apply(packOf(await program.input(one2(p, "a pack: a JSON file, or - for the standard input"))), { dryRun: p.flags.has("--dry-run"), skipStale: p.flags.has("--skip-stale") });
    case "undo":
      if (p.words.length > 1) throw new UsageError("badArgument", "undo takes one pack's id");
      return program.undo(p.words[0], p.flags.has("--dry-run"));
    case "meta":
      return meta(program, p);
    case "claude-link":
      none(p);
      return agent.claudeLink(await program.input("-"), program.vault);
    case "journal": {
      none(p);
      const limit = value("--limit");
      return program.journal(limit === void 0 ? void 0 : /^\d+$/.test(limit) ? Number(limit) : Number.NaN);
    }
    default:
      throw new UsageError("unknownCommand", `no command ${JSON.stringify(p.command)}; run help`);
  }
}
async function start(program, withDone) {
  const today = await program.reads.today({ brief: true });
  const all2 = await program.reads.all({ brief: true });
  const near = await program.reads.near();
  const done = withDone ? await program.reads.done({ since: `-${START_DAYS}`, limit: START_DONE_LIMIT }) : null;
  return { date: today.date, now: today.now, today, all: all2, near, done, ...done === null && { doneLeftOut: DONE_LEFT_OUT }, memory: await program.memory(today.date) };
}
async function meta(program, p) {
  const [sub, ...rest] = p.words;
  const dryRun = p.flags.has("--dry-run");
  const value = (option) => p.values.get(option)?.[0];
  const fields = ["--minutes", "--energy", "--place", "--who"].filter((option) => value(option) !== void 0);
  if (sub !== "set" && value("--by") !== void 0) throw new UsageError("badArgument", "--by goes with meta set");
  if (sub !== "set" && fields.length > 0) throw new UsageError("badArgument", `${fields[0]} goes with meta set`);
  if (sub !== "sync" && value("--limit") !== void 0) throw new UsageError("badArgument", "--limit goes with meta sync");
  switch (sub) {
    case "sync": {
      if (rest.length > 0) throw new UsageError("badArgument", "meta sync takes no words");
      const limit = value("--limit");
      return program.metaSync(limit === void 0 ? void 0 : /^\d+$/.test(limit) ? Number(limit) : Number.NaN, dryRun);
    }
    case "set": {
      if (rest.length !== 1) throw new UsageError("badArgument", "meta set takes a task's ref, or - for a JSON list on the standard input");
      if (rest[0] === "-") {
        if (fields.length > 0 || value("--by") !== void 0) throw new UsageError("badArgument", "meta set - takes its fields from the list");
        let asks;
        try {
          asks = JSON.parse(await program.input("-"));
        } catch {
          throw new UsageError("badArgument", 'meta set - reads a JSON list: [ { "task": "t…", "minutes": 15 } ]');
        }
        if (!Array.isArray(asks) || asks.some((ask2) => ask2 === null || typeof ask2 !== "object" || typeof ask2.task !== "string")) throw new UsageError("badArgument", "meta set - reads a JSON list of { task, minutes?, energy?, place?, who?, by? }");
        return program.metaSet(asks, dryRun);
      }
      const ask = { task: rest[0] };
      for (const option of fields) ask[option.slice(2)] = value(option);
      if (value("--by") !== void 0) ask.by = value("--by");
      return program.metaSet([ask], dryRun);
    }
    case "clear":
      if (rest.length !== 1) throw new UsageError("badArgument", "meta clear takes a task's ref");
      return program.metaClear(rest[0], dryRun);
    default:
      throw new UsageError("badArgument", "meta takes sync, set or clear");
  }
}
function stepOf3(p) {
  const command = p.command;
  const shape = WRITES[command];
  const words = [...p.words];
  const task = shape.ref ? words.shift() : void 0;
  if (shape.ref && task === void 0) throw new UsageError("badArgument", `${command} takes a task's ref first`);
  if (shape.words === "none" && words.length > 0) throw new UsageError("badArgument", `${command} takes no words after the ref: ${words.join(" ")}`);
  if ((shape.words === "text" || shape.words === "texts") && words.length === 0) throw new UsageError("badArgument", `${command} takes a text after ${shape.ref ? "the ref" : "the command"}`);
  if (command === "nest" && words.length !== 1) throw new UsageError("badArgument", "nest takes the task's ref, then the parent's ref: nest <ref> <parent-ref> [--before <step-ref>]");
  if (command === "lift" && words.length !== 1) throw new UsageError("badArgument", "lift takes the step's ref, then a place: lift <ref> <place> [--section <name>]");
  const text = words.join(" ");
  const value = (option) => p.values.get(option)?.[0];
  const list = (option) => p.values.get(option);
  const step = { do: command, task };
  if (shape.words === "texts") step.texts = words;
  else if (words.length > 0) step[shape.field ?? "text"] = text;
  const options = { "--to": "to", "--section": "section", "--under": "under", "--time": "time", "--note": "note", "--day": "day", "--desc": "desc", "--dialog": "dialog", "--result": "result", "--stopped": "stopped", "--before": "before" };
  for (const [option, field] of Object.entries(options)) if (value(option) !== void 0) step[field] = value(option);
  if (list("--project")) step.project = list("--project");
  if (list("--label")) step.label = list("--label");
  if (p.flags.has("--off")) step.off = true;
  if (p.flags.has("--new")) step.new = true;
  return Object.fromEntries(Object.entries(step).filter(([, v]) => v !== void 0));
}
function packOf(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new UsageError("badArgument", 'the pack is not JSON: { "steps": [ { "do": "rename", "task": "t…", "text": "…" } ] }');
  }
  const steps = parsed?.steps;
  if (!Array.isArray(steps)) throw new UsageError("badArgument", 'the pack has no steps: { "steps": [ … ] }');
  return steps.map((step, i) => {
    const bad = (what) => new UsageError("badArgument", `step ${i}: ${what}`);
    if (step === null || typeof step !== "object" || Array.isArray(step)) throw bad("not an object");
    const fields = step;
    if (typeof fields.do !== "string" || !(fields.do in WRITES)) throw bad(`do ${JSON.stringify(fields.do)} is no write command`);
    for (const [field, v] of Object.entries(fields)) {
      if (field === "do") continue;
      if (field === "item") {
        if (!Number.isInteger(v) || v < 1) throw bad("item takes a whole number from 1");
      } else if (field === "rule") {
        if (v !== null && typeof v !== "string") throw bad("rule takes a text (every week on Mon, Fri), or null to take the repeat off");
      } else if (STEP_TEXTS.includes(field)) {
        if (typeof v !== "string") throw bad(`${field} takes a text`);
      } else if (STEP_LISTS.includes(field)) {
        if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) throw bad(`${field} takes a list of texts`);
      } else if (STEP_FLAGS.includes(field)) {
        if (typeof v !== "boolean") throw bad(`${field} takes true or false`);
      } else throw bad(`no argument ${field}`);
    }
    return fields;
  });
}
function whole(text) {
  return text === void 0 ? void 0 : /^\d+$/.test(text) ? Number(text) : Number.NaN;
}
function none(p) {
  if (p.words.length > 0) throw new UsageError("badArgument", `${p.command} takes no words: ${p.words.join(" ")}`);
  return null;
}
function one2(p, what) {
  if (p.words.length !== 1) throw new UsageError("badArgument", `${p.command} takes ${what}`);
  return p.words[0];
}
function all(p, what) {
  if (p.words.length === 0) throw new UsageError("badArgument", `${p.command} takes ${what}`);
  return p.words.join(" ");
}
function parse(argv) {
  const words = [];
  const flags = /* @__PURE__ */ new Set();
  const values = /* @__PURE__ */ new Map();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--") || arg === "--") words.push(arg);
    else if (VALUED.includes(arg)) {
      const value = argv[++i];
      if (value === void 0) throw new UsageError("badArgument", `${arg} takes a value`);
      values.set(arg, [...values.get(arg) ?? [], value]);
    } else if (FLAGS.includes(arg)) flags.add(arg);
    else throw new UsageError("badArgument", `no option ${arg}; run help`);
  }
  const command = words.shift() ?? "help";
  const allowed = command in WRITES ? [...WRITES[command].options, "--dry-run"] : OTHERS[command];
  if (allowed !== void 0) {
    const given = [...values.keys(), ...flags];
    const stray = given.find((option) => !ANY.includes(option) && !allowed.includes(option));
    if (stray !== void 0) throw new UsageError("badArgument", `${command} takes no ${stray}; run help`);
  }
  for (const [option, list] of values) if (list.length > 1 && !(option === "--label" || option === "--project" && command === "add")) throw new UsageError("badArgument", `${option} once`);
  if (flags.has("--no-subprojects") && !values.has("--project") && command !== "project") throw new UsageError("badArgument", "--no-subprojects goes with --project or project");
  return { command, words, vault: values.get("--vault")?.[0] ?? null, values, flags, pretty: flags.has("--pretty") };
}
function errorOf(e) {
  const code = e.code;
  const message = e instanceof Error ? e.message : String(e);
  const candidates = e.candidates;
  const place = e.place;
  const detail = e.detail;
  if (typeof code === "string" && CODES.has(code)) return { error: { code, message, ...candidates !== void 0 && { candidates }, ...place, ...detail } };
  return { error: { code: "failed", message } };
}
function json(value, pretty) {
  return JSON.stringify(value, null, pretty ? 2 : void 0);
}

// agent/nodePorts.ts
import { execFile, spawn } from "node:child_process";
import { chmod, link, mkdir, readdir, readFile, rename as rename2, stat, unlink, writeFile } from "node:fs/promises";
import { hostname } from "node:os";
import { basename, dirname, join } from "node:path";
import { promisify } from "node:util";
var ReadOnlyError = class extends Error {
  constructor(what) {
    super(`obsidian-task-calendar never writes this: ${what}`);
    this.name = "ReadOnlyError";
  }
};
async function textOf(path) {
  try {
    return await readFile(path, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}
var ReadOnlyTaskFile = class {
  constructor(path) {
    this.path = path;
    this.text = null;
    this.disk = null;
  }
  read() {
    return this.text ??= this.stored();
  }
  /** The file as the disk has it, whatever the tidy made of it in memory. */
  stored() {
    return this.disk ??= this.path === null ? Promise.resolve(null) : textOf(this.path);
  }
  async write(fn) {
    const text = await this.read();
    if (text === null) throw new TasksFileMissingError(this.path ?? "");
    this.text = Promise.resolve(fn(text));
  }
  async create() {
    throw new ReadOnlyError("the tasks file is never created");
  }
  onChange() {
    return () => void 0;
  }
};
var FileChangedError = class extends Error {
  constructor(message) {
    super(message);
    this.code = "fileChanged";
    this.name = "FileChangedError";
  }
};
function tempOf(path) {
  return join(dirname(path), `.${basename(path)}.tc-${process.pid}.tmp`);
}
var renameReplace = {
  way: "rename",
  async write(path, text) {
    const temp = tempOf(path);
    const mode = (await stat(path).catch(() => null))?.mode;
    try {
      await writeFile(temp, text, "utf8");
      if (mode !== void 0) await chmod(temp, mode & 4095);
      await rename2(temp, path);
    } catch (e) {
      await unlink(temp).catch(() => void 0);
      throw e;
    }
  }
};
var VaultTaskFile = class {
  constructor(path, replace = renameReplace) {
    this.path = path;
    this.replace = replace;
    this.base = null;
    this.text = null;
  }
  read() {
    return this.text ??= this.stored();
  }
  /** The file as the disk had it when first read. */
  stored() {
    return this.base ??= this.path === null ? Promise.resolve(null) : textOf(this.path);
  }
  async write(fn) {
    const text = await this.read();
    if (text === null) throw new TasksFileMissingError(this.path ?? "");
    this.text = Promise.resolve(fn(text));
  }
  async create() {
    throw new ReadOnlyError("the tasks file is never created");
  }
  onChange() {
    return () => void 0;
  }
  /** Whether the writes changed the text read. */
  async changed() {
    return await this.read() !== await this.stored();
  }
  /**
   * The text in memory written to the disk, when it changed: `stale` when the disk no longer has the text read (the
   * command runs again over the new one), `written` once the read-back has the new text, `unchanged` when there was
   * nothing to write. A read-back with another text throws `FileChangedError`.
   */
  async commit() {
    if (this.path === null) return "unchanged";
    const base = await this.stored();
    const text = await this.read();
    if (await textOf(this.path) !== base) return "stale";
    if (text === base || text === null) return "unchanged";
    await this.replace.write(this.path, text);
    if (await textOf(this.path) !== text) throw new FileChangedError("the tasks file was written, then changed at once (Obsidian, Sync): read again");
    return "written";
  }
};
var JsonFile = class {
  constructor(path) {
    this.path = path;
  }
  read() {
    return textOf(this.path);
  }
  async write(text) {
    await mkdir(dirname(this.path), { recursive: true });
    const temp = tempOf(this.path);
    try {
      await writeFile(temp, text, "utf8");
      await rename2(temp, this.path);
    } catch (e) {
      await unlink(temp).catch(() => void 0);
      throw e;
    }
  }
  /**
   * The file made with `text` only when there is none: written whole to a hidden temp file and linked to its name, which
   * fails when the name is taken, so whoever reads it reads the whole text. False when another has it.
   */
  async claim(text) {
    await mkdir(dirname(this.path), { recursive: true });
    const temp = tempOf(this.path);
    try {
      await writeFile(temp, text, "utf8");
      await link(temp, this.path);
      return true;
    } catch (e) {
      if (e.code === "EEXIST") return false;
      throw e;
    } finally {
      await unlink(temp).catch(() => void 0);
    }
  }
  /** The file removed only while it still has `text`: a claim is let go by its own holder alone. */
  async removeIf(text) {
    if (await textOf(this.path) === text) await unlink(this.path).catch(() => void 0);
  }
  /** The file renamed to `name` beside it, kept for Max to look at. */
  async setAside(name) {
    await rename2(this.path, join(dirname(this.path), name));
  }
  /**
   * The file renamed beside it to the first name `nameOf(1)`, `nameOf(2)`… that no file has, so nothing kept earlier is
   * ever renamed over: the name it got.
   */
  async setAsideAs(nameOf2) {
    for (let n = 1; ; n++) {
      const name = nameOf2(n);
      if (await stat(join(dirname(this.path), name)).catch(() => null) !== null) continue;
      await this.setAside(name);
      return name;
    }
  }
};
var LockBusyError = class extends Error {
  constructor(message) {
    super(message);
    this.code = "busy";
    this.name = "LockBusyError";
  }
};
var ProgramLock = class {
  constructor(file, wait, stale) {
    this.file = file;
    this.wait = wait;
    this.stale = stale;
  }
  async hold(work) {
    const mine = JSON.stringify({ pid: process.pid, host: hostname(), at: Date.now(), token: `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}` });
    const until = Date.now() + this.wait;
    for (; ; ) {
      if (await this.file.claim(mine)) break;
      const held = await this.file.read();
      if (held === null) continue;
      if (this.gone(held)) {
        await this.file.removeIf(held);
        continue;
      }
      if (Date.now() >= until) throw new LockBusyError(`another run of the program is writing this vault (${this.who(held)}): nothing was written; try again in a moment`);
      await new Promise((resolve2) => setTimeout(resolve2, 20 + Math.random() * 30));
    }
    try {
      return await work();
    } finally {
      await this.file.removeIf(mine);
    }
  }
  /** The holder's run is over: its process ended on this machine, or it holds longer than any write takes; unreadable counts as over. */
  gone(text) {
    const holder = holderOf(text);
    if (holder === null) return true;
    if (holder.host === hostname() && !alive(holder.pid)) return true;
    return Date.now() - holder.at > this.stale;
  }
  who(text) {
    const holder = holderOf(text);
    return holder === null ? "Jarvis/.lock" : `Jarvis/.lock, process ${holder.pid} on ${holder.host} since ${new Date(holder.at).toISOString()}`;
  }
};
function holderOf(text) {
  try {
    const parsed = JSON.parse(text);
    return typeof parsed?.pid === "number" && typeof parsed.host === "string" && typeof parsed.at === "number" ? parsed : null;
  } catch {
    return null;
  }
}
function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}
async function settingsAt(path) {
  const text = await textOf(path);
  const settings = text === null ? DEFAULT_SETTINGS : settingsFrom(JSON.parse(text));
  return {
    get: () => settings,
    update: async () => {
      throw new ReadOnlyError("the settings are never written");
    },
    onChange: () => () => void 0
  };
}
function calendarFileAt(vault, source, settings) {
  return {
    name: source,
    read: async () => {
      const path = join(vault, calendarPath(source, settings.get()));
      const exists = await stat(path).catch(() => null);
      if (!exists) throw new SourceProblemError({ kind: "fileMissing" }, "file missing");
      return readCalendarFile(await readFile(path, "utf8"), source);
    },
    onChange: () => () => void 0
  };
}
var NO_TICKS = { every: () => () => void 0 };
function nodeTimers() {
  const running = /* @__PURE__ */ new Map();
  let next = 1;
  return {
    set: (fn, ms) => {
      const id = next++;
      const timer = setTimeout(() => {
        running.delete(id);
        fn();
      }, ms);
      timer.unref();
      running.set(id, timer);
      return id;
    },
    clear: (id) => {
      clearTimeout(running.get(id));
      running.delete(id);
    }
  };
}
var NO_NOTES = { list: () => [], ready: () => false, onChange: () => () => void 0 };
function runProjectsScreen(subprojects) {
  let state = { subprojects, doneOpen: true, folded: [] };
  return { get: () => state, set: (next) => state = next };
}
var run = promisify(execFile);
var GIT_OUTPUT = 64 * 1024 * 1024;
var GitConflictFiles = class {
  constructor(vault, tasksPath) {
    this.vault = vault;
    this.tasksPath = tasksPath;
    this.texts = /* @__PURE__ */ new Map();
    this.log = null;
  }
  async names() {
    if (this.tasksPath === null) return [];
    try {
      return await readdir(this.folder());
    } catch {
      return [];
    }
  }
  read(name) {
    return textOf(join(this.folder(), name));
  }
  async versions(since, until) {
    const commits = (await this.commitsSince(since)).filter((c) => c.at >= since && c.at <= until);
    await this.showAll(commits.map((c) => c.hash).filter((hash) => !this.texts.has(hash)));
    return commits.flatMap((c) => {
      const text = this.texts.get(c.hash);
      return text === void 0 || text === null ? [] : [{ at: c.at, text }];
    });
  }
  /** The commits that changed the tasks file since a moment, oldest first: one walk of the history, kept for later asks. */
  commitsSince(since) {
    if (this.log === null || since < this.log.since) {
      const walk = this.tasksPath === null ? Promise.resolve(null) : this.git(["log", "--format=%H %ct", `--since=@${seconds(since)}`, "--", this.tasksPath]);
      this.log = {
        since,
        commits: walk.then(
          (text) => (text ?? "").split("\n").filter((line) => line.trim() !== "").reverse().map((line) => {
            const [hash, time] = line.split(" ");
            return { hash, at: new Date(Number(time) * 1e3) };
          })
        )
      };
    }
    return this.log.commits;
  }
  folder() {
    return join(this.vault, dirname(this.tasksPath ?? ""));
  }
  /** The tasks file as each commit has it, read by one `git cat-file --batch`; a commit without it reads as null. */
  async showAll(hashes) {
    if (hashes.length === 0 || this.tasksPath === null) return;
    const out = await this.batch(hashes.map((hash) => `${hash}:${this.tasksPath}`).join("\n") + "\n");
    let at = 0;
    for (const hash of hashes) {
      const end = out === null ? -1 : out.indexOf(10, at);
      if (out === null || end < 0) {
        this.texts.set(hash, null);
        continue;
      }
      const header = out.subarray(at, end).toString("utf8").split(" ");
      if (header[1] !== "blob") {
        this.texts.set(hash, null);
        at = end + 1;
        continue;
      }
      const size = Number(header[2]);
      this.texts.set(hash, out.subarray(end + 1, end + 1 + size).toString("utf8"));
      at = end + 1 + size + 1;
    }
  }
  batch(input) {
    return new Promise((resolve2) => {
      const child = spawn("git", ["-C", this.vault, "--no-optional-locks", "cat-file", "--batch"], { stdio: ["pipe", "pipe", "ignore"] });
      const chunks = [];
      child.stdout.on("data", (chunk) => chunks.push(chunk));
      child.on("error", () => resolve2(null));
      child.on("close", (code) => resolve2(code === 0 ? Buffer.concat(chunks) : null));
      child.stdin.on("error", () => void 0);
      child.stdin.end(input);
    });
  }
  async git(args) {
    try {
      const { stdout } = await run("git", ["-C", this.vault, "--no-optional-locks", ...args], { encoding: "utf8", maxBuffer: GIT_OUTPUT });
      return stdout;
    } catch {
      return null;
    }
  }
};
function seconds(at) {
  return Math.floor(at.getTime() / 1e3);
}

// agent/compose.ts
var DEFAULT_VAULT = join2(homedir(), "Obsidian");
var PROGRAM_FOLDER = "Jarvis";
var LEFT_BROKEN = "unreadable JSON: left as it is; the next real write sets it aside beside it and starts afresh";
var LOCK_WAIT = 2e4;
var LOCK_STALE = 6e4;
var TRIES = 3;
function vaultOf(program) {
  if (!program || !existsSync(program)) return DEFAULT_VAULT;
  for (let dir = dirname2(realpathSync(program)); dir !== dirname2(dir); dir = dirname2(dir)) {
    if (existsSync(join2(dir, ".obsidian"))) return dir;
  }
  return DEFAULT_VAULT;
}
function coreOver(host, settings, tasksPath, tasksFile, history, agentMeta) {
  return composeCore({
    tasksFile,
    storedTasks: () => tasksFile.stored(),
    settings,
    clock: host.clock ?? systemClock,
    random: host.random ?? systemRandom,
    ticker: NO_TICKS,
    timers: nodeTimers(),
    calendarFiles: { google: calendarFileAt(host.vault, "google", settings), iphone: calendarFileAt(host.vault, "iphone", settings), work: calendarFileAt(host.vault, "work", settings) },
    feeds: [],
    work: { export: () => void 0 },
    isPhone: () => false,
    projects: NO_NOTES,
    projectsScreen: runProjectsScreen(host.subprojects),
    /** The program answers as the plugin's screen reads, which has no Rows (Decision 176). */
    drawsRows: false,
    conflictFiles: new GitConflictFiles(host.vault, tasksPath),
    ...history && { history },
    ...agentMeta && { agentMeta }
  });
}
async function composeProgram(host) {
  const settings = await settingsAt(join2(host.vault, SETTINGS_FILE));
  const tasksPath = tasksFilePath(settings.get());
  const path = tasksPath === null ? null : join2(host.vault, tasksPath);
  const metaFile = new JsonFile(join2(host.vault, PROGRAM_FOLDER, "meta.json"));
  const journalFile = new JsonFile(join2(host.vault, PROGRAM_FOLDER, "journal.json"));
  const clock = host.clock ?? systemClock;
  const lock = new ProgramLock(new JsonFile(join2(host.vault, PROGRAM_FOLDER, ".lock")), host.lockWait ?? LOCK_WAIT, LOCK_STALE);
  const locked = (dryRun, work) => dryRun ? work() : lock.hold(work);
  const broken = /* @__PURE__ */ new Map();
  const stored = async (file, name, parse2) => {
    const text = await file.read();
    try {
      return parse2(text);
    } catch {
      if (!broken.has(name)) broken.set(name, { file: `${PROGRAM_FOLDER}/${name}`, note: LEFT_BROKEN });
      return null;
    }
  };
  const save = async (file, name, value) => {
    if (broken.get(name)?.note !== void 0) {
      const stem = name.replace(/\.json$/u, "");
      const at = stamp(clock.now());
      const aside = await file.setAsideAs((n) => `${stem} (broken ${at}${n === 1 ? "" : `-${n}`}).json`);
      broken.set(name, { file: `${PROGRAM_FOLDER}/${name}`, setAside: `${PROGRAM_FOLDER}/${aside}` });
    }
    await file.write(`${JSON.stringify(value, null, "	")}
`);
  };
  const reads = coreOver(host, settings, tasksPath, new ReadOnlyTaskFile(path), void 0, async () => await stored(metaFile, "meta.json", metaFrom) === null ? null : metaFile.read()).agent;
  const carry = async (moves, nested, writes) => {
    if (moves.length === 0 && nested.length === 0) return;
    const meta3 = await stored(metaFile, "meta.json", metaFrom);
    const carried2 = meta3 === null ? null : writes.carried(meta3, moves, nested);
    if (carried2 !== null) await save(metaFile, "meta.json", carried2);
  };
  const meta2 = (dryRun, work) => locked(dryRun, async () => {
    const now = await stored(metaFile, "meta.json", metaFrom);
    const outcome = await work(coreOver(host, settings, tasksPath, new ReadOnlyTaskFile(path)).agentWrites, now);
    if (!dryRun && outcome.meta !== null) await save(metaFile, "meta.json", outcome.meta);
    return outcome.answer;
  });
  const journalNow = () => stored(journalFile, "journal.json", AgentWrites.journalFrom);
  const writing = (dryRun, work) => locked(dryRun, async () => {
    for (let tries = 0; tries < TRIES; tries++) {
      const journal = await journalNow();
      let file = null;
      let core = null;
      const compose = (history) => core = coreOver(host, settings, tasksPath, file = new VaultTaskFile(path, host.replace ?? renameReplace), history);
      const outcome = await work(compose, journal);
      if (dryRun || file === null) return outcome.answer;
      await host.beforeCommit?.();
      if (await file.commit() === "stale") continue;
      if (outcome.journal !== null) await save(journalFile, "journal.json", outcome.journal);
      await carry(outcome.moves, outcome.nested ?? [], core.agentWrites);
      return outcome.answer;
    }
    throw new AgentError("fileChanged", `the tasks file kept changing while the program wrote it (${TRIES} tries): read again`);
  });
  return {
    reads,
    apply: (steps, run2) => writing(run2.dryRun ?? false, (compose, journal) => compose().agentWrites.apply(steps, run2, journal)),
    undo: (id, dryRun) => writing(dryRun, (compose, journal) => {
      const pack = AgentWrites.packToUndo(journal, id);
      return compose({ done: [pack.step], undone: [] }).agentWrites.undo(pack, journal, dryRun);
    }),
    journal: async (limit) => coreOver(host, settings, tasksPath, new ReadOnlyTaskFile(path)).agentWrites.journal(await journalNow(), limit),
    metaSync: (limit, dryRun) => meta2(dryRun, (writes, stored2) => writes.metaSync(stored2, limit)),
    metaSet: (asks, dryRun) => meta2(dryRun, (writes, stored2) => writes.metaSet(stored2, asks)),
    metaClear: (ref, dryRun) => meta2(dryRun, (writes, stored2) => writes.metaClear(stored2, ref)),
    memory: (day) => jarvisMemory(join2(host.vault, PROGRAM_FOLDER), day),
    vault: resolve(host.vault),
    broken: () => [...broken.values()],
    input: (source) => source === "-" ? (host.stdin ?? readStdin)() : readFile2(source, "utf8")
  };
}
var LOG_NAME = /^\d{4}-\d{2}-\d{2}\.md$/u;
async function jarvisMemory(folder, day) {
  const text = async (path) => {
    try {
      return await readFile2(path, "utf8");
    } catch {
      return null;
    }
  };
  if (!existsSync(folder)) return { folder: false, profile: null, now: null, words: null, archive: null, log: null, earlierLogs: [] };
  let names = [];
  try {
    names = (await readdir2(join2(folder, "log"))).filter((name) => LOG_NAME.test(name)).sort().reverse();
  } catch {
    names = [];
  }
  const from = new Date(Date.parse(`${day}T00:00:00Z`) - START_DAYS * 24 * 60 * 60 * 1e3).toISOString().slice(0, 10);
  const logOf = async (name) => {
    const read = await text(join2(folder, "log", name));
    return read === null ? null : { name, text: read };
  };
  const [newest, ...earlier] = names;
  const earlierLogs = (await Promise.all(earlier.filter((name) => name.slice(0, 10) >= from).map(logOf))).filter((log) => log !== null);
  return {
    folder: true,
    profile: await text(join2(folder, "profile.md")),
    now: await text(join2(folder, "now.md")),
    words: await text(join2(folder, "words.md")),
    archive: await text(join2(folder, "archive.md")),
    log: newest === void 0 ? null : await logOf(newest),
    earlierLogs
  };
}
function stamp(at) {
  const pad24 = (n) => String(n).padStart(2, "0");
  return `${at.getFullYear()}${pad24(at.getMonth() + 1)}${pad24(at.getDate())}-${pad24(at.getHours())}${pad24(at.getMinutes())}${pad24(at.getSeconds())}`;
}
async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}
function agentFor(clock, vault = DEFAULT_VAULT, more = {}) {
  return (options) => composeProgram({ vault: options.vault ?? vault, subprojects: options.subprojects, ...clock && { clock }, ...more });
}
var PINNED_NOW = "OBSIDIAN_TASK_CALENDAR_NOW";
function clockOf3(pinned) {
  if (pinned === void 0 || pinned === "") return void 0;
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(pinned);
  const at = parts ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), Number(parts[4]), Number(parts[5])) : null;
  if (!parts || !at || at.getDate() !== Number(parts[3]) || at.getHours() !== Number(parts[4]) || at.getMinutes() !== Number(parts[5])) {
    throw new AgentError("badArgument", `${PINNED_NOW} takes a local moment YYYY-MM-DDTHH:MM, not ${JSON.stringify(pinned)}`);
  }
  return { now: () => new Date(at) };
}
async function start2(argv = process.argv.slice(2)) {
  const vault = vaultOf(process.argv[1]);
  const { text, code } = await runProgram(argv, (options) => agentFor(clockOf3(process.env[PINNED_NOW]), vault)(options));
  process.stdout.write(`${text}
`);
  process.exitCode = code;
}

// agent/obsidian-task-calendar.ts
await start2();
