import type { AssistantAction } from "./action";
import { aiFirstStep } from "./aiFirstStep";
import { bestTask } from "./bestTask";
import { findByTopic } from "./findByTopic";
import { rephrase } from "./rephrase";
import { split } from "./split";

/** Every button, in the order a place offers them. A new button is one entry here. */
export const ASSISTANT_ACTIONS: readonly AssistantAction[] = [bestTask, findByTopic, aiFirstStep, rephrase, split];
