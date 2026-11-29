import { projectNodeOf, projectsDrop } from "../../core/application/contracts";
import type { CarryEnd, ProjectsData, ProjectsPort, TreeLanding } from "../ui/engine/port";
import type { CoreScreen } from "./CoreScreen";

/**
 * The screen's port for the projects (`ProjectsPort`, F205–F226): the panel and the filter as the device keeps them, the
 * tree's projects renamed, moved, made and deleted, and a card carried onto a project. A screen fixed to its project (a
 * note's block) has none.
 */
export class CoreProjects implements ProjectsPort {
	constructor(private readonly screen: CoreScreen) {}

	projects(wide: boolean): ProjectsData | null {
		return this.screen.fixed ? null : this.screen.shared.projectsOf(wide);
	}

	pickNode(node: string, wide: boolean): Promise<void> {
		return this.screen.viewWritten(() => this.screen.core.tasks.pickProjectNode(node, wide));
	}

	/** The project named `name` chosen, its branch unfolded so its row shows (the stand's command, a search hit's path); null: none. */
	chooseProject(name: string | null): Promise<void> {
		return this.screen.viewWritten(() => (name === null ? this.screen.core.tasks.clearProjectFilter() : this.screen.core.tasks.selectProjectNode(projectNodeOf(name))));
	}

	clearFilter(): Promise<void> {
		return this.screen.viewWritten(() => this.screen.core.tasks.clearProjectFilter());
	}

	setPanel(open: boolean): Promise<void> {
		return this.screen.viewWritten(() => this.screen.core.tasks.setProjectsPanel(open));
	}

	renameProject(from: string, to: string): Promise<boolean> {
		return this.screen.written(() => this.screen.core.tasks.renameProject(from, to), false);
	}

	setProjectFolder(name: string, folder: boolean): Promise<void> {
		return this.screen.written(async () => void (await this.screen.core.tasks.setProjectFolder(name, folder)), undefined);
	}

	setProjectNote(name: string, link: string | null): Promise<void> {
		return this.screen.written(() => this.screen.core.tasks.setProjectNote(name, link), undefined);
	}

	deleteProject(name: string): Promise<void> {
		return this.screen.written(() => this.screen.core.tasks.deleteProject(name), undefined);
	}

	treeLanding(gap: number, shift: number, lifted: string | null): TreeLanding | null {
		const rows = this.screen.shared.treeRows;
		if (lifted !== null && !rows.some((row) => row.node === lifted)) return null;
		const landing = projectsDrop(rows, gap, shift, lifted);
		return { depth: landing.depth, moves: landing.moves };
	}

	moveProject(node: string, gap: number, shift: number): Promise<void> {
		const rows = this.screen.shared.treeRows;
		const name = rows.find((row) => row.node === node)?.project?.name;
		if (name === undefined) return Promise.resolve();
		return this.screen.written(() => this.screen.core.tasks.moveProject(name, projectsDrop(rows, gap, shift, node).place), undefined);
	}

	createProject(name: string, gap: number, shift: number): Promise<boolean> {
		return this.screen.written(async () => {
			try {
				return (await this.screen.core.tasks.createProject(name, projectsDrop(this.screen.shared.treeRows, gap, shift, null).place)) !== null;
			} finally {
				await this.screen.core.tasks.endProjectName();
			}
		}, false);
	}

	startCarry(ids: readonly string[], plus: boolean, wide: boolean): Promise<void> {
		const keys = ids.flatMap((id) => this.screen.item(id)?.key ?? []);
		return this.screen.shared.write(() => this.screen.core.tasks.startCarry({ keys, ...(plus ? { plus } : {}) }, wide), undefined);
	}

	carryAt(edge: boolean, node: string | null): Promise<number | null> {
		return this.screen.shared.keepView(async () => (await this.screen.core.tasks.carryAt({ edge, node }, this.screen.core.clock.now().getTime())).wait, null);
	}

	carryOnNode(node: string): Promise<void> {
		return this.screen.viewWritten(() => this.screen.core.tasks.carryOnNode(node));
	}

	endCarry(how: CarryEnd): Promise<void> {
		return this.screen.viewWritten(() => this.screen.core.tasks.endCarry(how));
	}
}
