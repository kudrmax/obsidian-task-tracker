/** Plain DOM helpers, so the pieces under test run in happy-dom as well as in Obsidian. */
export function el<K extends keyof HTMLElementTagNameMap>(parent: Node | null, tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	if (cls) node.className = cls;
	if (text) node.textContent = text;
	parent?.appendChild(node);
	return node;
}

export function clear(node: Node): void {
	while (node.firstChild) node.removeChild(node.firstChild);
}

/** Runs `redraw` over `node`, then scrolls `node` and every box around it back where they were: drawn anew, a page stays at the row in hand. */
export function keepingScroll(node: HTMLElement, redraw: () => void): void {
	const held: [HTMLElement, number][] = [];
	for (let box: HTMLElement | null = node; box; box = box.parentElement) if (box.scrollTop > 0) held.push([box, box.scrollTop]);
	redraw();
	for (const [box, top] of held) box.scrollTop = top;
}
