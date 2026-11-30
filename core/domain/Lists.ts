import type { GroupName } from "./Task";

/** The lists that hold sections. */
export type GroupedList = "inbox" | "backlog" | "soon" | "soonFar" | "soonNear" | "now";

/** The lists that hold sections, in the order the file has them and the rules walk them; Soon's parts only when it is split. */
export const GROUPED_LISTS: readonly GroupedList[] = ["inbox", "backlog", "now", "soon", "soonNear", "soonFar"];

/** The lists a task is put at the end of: a drop on such a column from another one, or at the end of its own. */
export type EndList = "inbox" | "backlog" | "soon" | "soonFar" | "soonNear";

/** Where a section goes among the sections of its list: before another one, or last. */
export type GroupPlace = { readonly before: GroupName } | "end";
