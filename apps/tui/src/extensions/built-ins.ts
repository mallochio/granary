import type { GranaryExtension } from "../extension-api/extension-registry"
import demoExtension from "./demo"
import interhumanExtension from "./interhuman"

export const builtInExtensions: GranaryExtension[] = [demoExtension, interhumanExtension]
