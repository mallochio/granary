import { join } from "node:path"
import { access } from "node:fs/promises"

export async function verifyDocs(): Promise<void> {
  const specPath = join(import.meta.dir, "../../docs/PROJECT_SPEC.md")
  await access(specPath)
}
