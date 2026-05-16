import { join } from "node:path"
import { readFileSync } from "node:fs"

export function getProviderDocsPath(): string {
  return join(import.meta.dir, "../../../../docs/provider-setup.md")
}

// Ensure the doc file exists for testing
export function verifyDocs() {
  readFileSync(getProviderDocsPath(), "utf-8")
}