import { FloatingPortal } from "@floating-ui/react";
import type { ReactNode } from "react";

/**
 * Over the whole window of `doc`, in an element of its own in the body that goes with the screen: React listens for good
 * on whatever it draws a portal in, and on the body itself its listeners would outlive the plugin (#168).
 */
export function BodyPortal({ doc, children }: { readonly doc: Document; readonly children: ReactNode }) {
	return <FloatingPortal root={doc.body}>{children}</FloatingPortal>;
}
