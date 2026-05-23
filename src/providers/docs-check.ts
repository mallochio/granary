import { access } from "node:fs/promises"
import { join } from "node:path"

export async function verifyDocs(): Promise<void> {
  const specPath = join(import.meta.dir, "../../docs/PROJECT_SPEC.md")
  await access(specPath)
}
