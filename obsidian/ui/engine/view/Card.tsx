import { type CSSProperties, type HTMLAttributes, memo, type ReactNode, type Ref, useRef } from "react";
import { LABEL_SLOTS, PROPERTY } from "../../shared/design";
import { pressMark } from "../layers/press";
import type { BlockLook } from "../store";
import type { CardFace as Face, TextPart } from "../port";
import { useData, useScreen, useScreenApi } from "../store";
import { ObsidianEditor } from "./ObsidianEditor";
import { Icon } from "./Icon";
import { useLeaving } from "./MovingRow";

export interface CardProps {
	readonly id: string;
	/** Its depth under its task, 0 for a task. */
	readonly depth?: number;
	/** The copy a finger carries: marked as the task's copy, not its card. */
	readonly copy?: boolean;
	/** On the calendar: the card's look there; absent, the card of a list. */
	readonly block?: BlockLook;
	/** A list's card: a tap on its counter folds its subtasks away or shows them (F196); the rest of the card keeps its tap. */
	readonly onFold?: () => void;
	/** On the carried copy's corner: how many tasks the stack holds (F149). */
	readonly badge?: ReactNode;
}

/**
 * A task's card, by its id, the one face of a task in a list and on the calendar (F91): drawn again only when its own face
 * changes (a memoized face over a selector, spec principle 8). The dot of a task in progress, the title fading out on the
 * right, the counter and the description's mark, the date in a list; on the calendar, its look there (`BlockLook`). A card
 * whose task has left the screen keeps its last face while its row fades (`MovingRows`).
 */
export const Card = memo(function Card({ id, depth = 0, copy = false, block, onFold, badge = null }: CardProps) {
	const read = useData((d) => d.cards[id]);
	const leaving = useLeaving();
	const last = useRef(read);
	if (read) last.current = read;
	/** Picked for actions on several tasks (F135, F138): the selection's ground, and in Select tasks the circle's check. */
	const picked = useScreen((s) => !block && s.picked.includes(id));
	/** The task the search led to: the ring until the screen is touched (F256). */
	const ringed = useScreen((s) => !copy && s.ringed === id);
	/** Carried along in a stack, it waits in its place, dashed, until the stack lands (F149, the design's «Массовые действия»). */
	const waiting = useScreen((s) => !copy && s.along.includes(id));
	const face = read ?? (leaving ? last.current : undefined);
	const stepping = useScreen((s) => !copy && s.firstStep === id);
	/** In Select tasks a tap on the folder picks the task as the rest of the card does (F72); a copy's folder chooses nothing. */
	const choosing = useScreen((s) => !copy && !s.picking);
	const api = useScreenApi();
	if (!face) return null;
	const marked = copy ? { "data-copy": id } : block ? { "data-block": id, "data-own-press": "" } : { "data-id": id, ...pressMark("task") };
	if (stepping) return <FirstStepCard face={face} block={block} depth={depth} />;
	const marks = `${picked ? " is-selected" : ""}${ringed ? " is-found" : ""}${waiting ? " is-waiting" : ""}`;
	return (
		<CardFace face={face} block={block} onFold={onFold} onProject={choosing ? (node) => api.getState().pickNode(node) : undefined} className={`${block ? "tc-block-card" : "tc-card"}${marks}`} {...marked} data-collapsed={!block && face.folded ? "true" : undefined} style={block ? undefined : ({ [PROPERTY.level]: String(depth) } as CSSProperties)}>
			{block ? null : PICK_CIRCLE}
			{badge}
		</CardFace>
	);
});

/**
 * A card whose First step is typed on it (F199–F201; `docs/plugin/tasks.md` «Подзадачи»): ringed in the accent, folded;
 * in a list two lines, the task's title small over the field the step is typed in, on the calendar the block's one line
 * the field, growing down for a long text. Enter or a tap elsewhere write the step, Escape writes nothing.
 */
function FirstStepCard({ face, block, depth }: { readonly face: Face; readonly block?: BlockLook; readonly depth: number }) {
	const api = useScreenApi();
	/** Subtask on a folded card types in the same field, under the step it shows (issue #71). */
	const under = useScreen((s) => s.firstStepUnder);
	/** A press in the field is the field's: the card under it neither opens its menu nor lifts. */
	const own = (event: { stopPropagation(): void }) => event.stopPropagation();
	const field = (
		<div className="tc-first-step-line" onClick={own} onPointerDown={own} onMouseDown={own} onTouchStart={own}>
			<ObsidianEditor text="" className="tc-quick-field tc-title-field tc-first-step-field" placeholder={under ? "Subtask" : "First step"} onEnter={(text) => api.getState().endFirstStep("enter", text)} onEscape={(text) => api.getState().endFirstStep("blur", text)} onLeave={(_, text) => api.getState().endFirstStep("blur", text())} />
		</div>
	);
	if (block)
		return (
			<div className="tc-block-card is-first-step" data-block={face.id} data-own-press="" {...colorMarks(face.colors)}>
				{field}
			</div>
		);
	return (
		<div className="tc-card is-two-line is-first-step" data-id={face.id} {...pressMark("task")} data-collapsed="true" {...colorMarks(face.colors)} style={{ [PROPERTY.level]: String(depth) } as CSSProperties}>
			<div className="tc-card-lines">
				<div className="tc-card-over">
					<span className="tc-card-over-text">{face.title}</span>
				</div>
				{field}
			</div>
		</div>
	);
}

/**
 * A list card's circle, the one circle of a card (the design's «Выбор задач»): empty, or the accent with a check. In Select
 * tasks it shows a picked card, out of sight otherwise; on the full screen it stands on every subtask, checked once it is
 * done, and a tap on it (`onTick`) ticks it in place of the card's own tap (F241).
 */
export function PickCircle({ onTick, label }: { readonly onTick?: () => void; readonly label?: string }) {
	if (!onTick)
		return (
			<span className="tc-pick" aria-hidden="true">
				<Icon name="check" />
			</span>
		);
	return (
		<span
			className="tc-pick"
			role="button"
			aria-label={label}
			onClick={(event) => {
				event.stopPropagation();
				onTick();
			}}
		>
			<Icon name="check" />
		</span>
	);
}

const PICK_CIRCLE = <PickCircle />;

/** A card's colours as the stylesheet reads them: the first tints it; several also carry each, painted as stripes or a blend. */
function colorMarks(colors: readonly string[]): Readonly<Record<`data-${string}`, string | undefined>> {
	const several = colors.length > 1;
	const marks: Record<`data-${string}`, string | undefined> = { "data-priority": colors[0], "data-labels": several ? String(colors.length) : undefined };
	LABEL_SLOTS.forEach((slot, i) => (marks[slot.attribute] = several ? colors[i] : undefined));
	return marks;
}

/** The element's own attributes besides the face: its marks (`data-…`), its handlers and its style. */
type FaceAttributes = Omit<HTMLAttributes<HTMLDivElement>, "className" | "children"> & { readonly [mark: `data-${string}`]: string | undefined };

/**
 * A task's face drawn once for every place that shows it (spec, principle 8): a list's card, a calendar's block, the copy
 * over a menu's backdrop and a card of a menu's stack. Its status and level on the element, two lines for a folded task's
 * step in a list; `children` after its insides (a task's notes in the menu's copy).
 */
export function CardFace({ face, block, lines, onFold, onProject, onLink, className, children, ref, ...attributes }: { readonly face: Face; readonly block?: BlockLook; readonly lines?: FoundLines; readonly onFold?: () => void; readonly onProject?: (node: string) => void; readonly onLink?: OnLink; readonly className: string; readonly children?: ReactNode; readonly ref?: Ref<HTMLDivElement> } & FaceAttributes) {
	const twoLine = !block && (lines ? lines.over !== null : face.step !== null);
	return (
		<div ref={ref} className={`${className}${twoLine ? " is-two-line" : ""}`} data-status={face.inProgress ? "inProgress" : "open"} {...colorMarks(face.colors)} {...attributes}>
			<CardInsides face={face} block={block} lines={lines} onFold={onFold} onProject={onProject} onLink={onLink} />
			{children}
		</div>
	);
}

/**
 * A found task's title lines on its card (the search, F252, F254): its found words picked out (`title`, null: as the card
 * draws it), its place among the projects small over it (`over`, in place of a folded task's own title), the found line of
 * its project's name or its notes under it (`under`).
 */
export interface FoundLines {
	readonly over: string | null;
	readonly title: ReactNode | null;
	readonly under: ReactNode | null;
}

/** A folded task is found by its own title, its next step not shown (docs/plugin/screen.md: «В поиске … задача — своим названием»). */
function FoundTitle({ face, lines }: { readonly face: Face; readonly lines: FoundLines }) {
	const over = lines.over;
	const title = <div className="tc-card-title">{lines.title ?? face.title}</div>;
	const main = lines.under ? (
		<div className="tc-hit-text">
			{title}
			{lines.under}
		</div>
	) : (
		title
	);
	if (over === null) return main;
	return (
		<div className="tc-card-lines">
			<div className="tc-card-over">
				<span className="tc-card-over-text">{over}</span>
			</div>
			{main}
		</div>
	);
}

/**
 * What a card shows inside its edge: its title (a folded task's in a list small over its next step, F79; on the calendar
 * the step alone, F94), its project's folder, the counter and the description's mark, the date and the repeat's mark in a
 * list, its look on the calendar. The card and its copy over a menu's backdrop draw the same insides.
 */
function CardInsides({ face, block, lines, onFold, onProject, onLink }: { readonly face: Face; readonly block?: BlockLook; readonly lines?: FoundLines; readonly onFold?: () => void; readonly onProject?: (node: string) => void; readonly onLink?: OnLink }) {
	const title = (
		<div className="tc-card-title">
			<Title parts={face.parts} onLink={onLink} />
		</div>
	);
	return (
		<>
			{lines ? (
				<FoundTitle face={face} lines={lines} />
			) : block || face.step === null ? (
				title
			) : (
				<div className="tc-card-lines">
					<div className="tc-card-over">
						<span className="tc-card-over-text">{face.title}</span>
					</div>
					{title}
				</div>
			)}
			{face.project ? <ProjectMark project={face.project} onPick={onProject} /> : null}
			<Marks face={face} repeat={!block && face.repeats && !face.due} onFold={onFold} />
			{block ? (
				<>
					<span className={`tc-block-meta${block.corner ? "" : " is-hidden"}`}>
						<span>{block.corner?.[0]}</span>
						<span>{block.corner?.[1]}</span>
					</span>
					<span className="tc-block-pill">{block.pill}</span>
					<span className="tc-slot-time">{block.clock}</span>
				</>
			) : face.due ? (
				<Due due={face.due} repeats={face.repeats} />
			) : face.stage && !face.repeats ? (
				<span className="tc-stage-mark" role="img" aria-label={face.stage.name}>
					<Icon name={face.stage.mark} />
				</span>
			) : null}
		</>
	);
}

/**
 * The folder of the card's project (F71–F73): right of the title, left of the counter and the date, its tap a little
 * wider than itself; on the Mac its tooltip names the project. Tapped, it chooses the project in the filter in place of
 * the card's menu (`onPick`); without `onPick`, or with ⌘ or Shift held, the tap is the card's.
 */
function ProjectMark({ project, onPick }: { readonly project: NonNullable<Face["project"]>; readonly onPick?: (node: string) => void }) {
	return (
		<span
			className="tc-project-mark"
			title={project.name}
			aria-label={project.name}
			onClick={
				onPick &&
				((event) => {
					if (event.metaKey || event.ctrlKey || event.shiftKey) return;
					event.stopPropagation();
					onPick(project.node);
				})
			}
		>
			<Icon name="project" />
		</span>
	);
}

/**
 * The card's small marks right of the title (#87): the subtask counter, the description's mark, the repeat's mark of a list card
 * with no date, laid out two to a column, the columns close together. One component draws them all, so every card stacks
 * them the same way.
 */
function Marks({ face, repeat, onFold }: { readonly face: Face; readonly repeat: boolean; readonly onFold?: () => void }) {
	const marks: ReactNode[] = [];
	if (face.count)
		marks.push(
			<span
				key="count"
				className="tc-count"
				onClick={
					onFold &&
					((event) => {
						event.stopPropagation();
						onFold();
					})
				}
			>{`${face.count.done}/${face.count.total}`}</span>,
		);
	if (face.description) marks.push(<Icon key="description" name="description" className="tc-desc-mark" />);
	if (repeat) marks.push(<Icon key="repeat" name="repeat" className="tc-meta-repeat" />);
	if (marks.length === 0) return null;
	const columns: ReactNode[][] = [];
	for (let i = 0; i < marks.length; i += 2) columns.push(marks.slice(i, i + 2));
	return (
		<span className="tc-marks">
			{columns.map((column, i) => (
				<span key={i} className={`tc-meta${column.length === 2 ? " is-pair" : ""}`}>
					{column}
				</span>
			))}
		</span>
	);
}

/** The corner's date, its day over its month, the repeat's mark beside the day (F69, F70). */
function Due({ due, repeats }: { readonly due: NonNullable<Face["due"]>; readonly repeats: boolean }) {
	const day = <span className="tc-due-day">{due.day}</span>;
	return (
		<span className="tc-due">
			{repeats ? (
				<span className="tc-due-top">
					{day}
					<Icon name="repeat" className="tc-due-repeat" />
				</span>
			) : (
				day
			)}
			<span className="tc-due-mon">{due.month}</span>
		</span>
	);
}

/** A link of a title the menu's copy opens (F78): a note by the link text Obsidian resolves, or an address. */
export type OnLink = (link: Extract<TextPart, { readonly kind: "note" | "url" }>) => void;

/**
 * A title's line as typed, each link by its word in the accent (F77). On a card a link is only its word, the tap the
 * card's; in the menu's copy (`onLink`) a tap on it opens it: a note in a new tab, an address in the browser (F78).
 */
export function Title({ parts, onLink }: { readonly parts: readonly TextPart[]; readonly onLink?: OnLink }) {
	return (
		<>
			{parts.map((part, i) =>
				part.kind === "text" ? (
					part.text
				) : (
					<span key={i} className="tc-link" data-kind={part.kind} data-target={part.target} onClick={onLink && (() => onLink(part))}>
						{part.label}
					</span>
				),
			)}
		</>
	);
}
