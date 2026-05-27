#!/usr/bin/env bun

import { createExecutableMain } from "./executable-main"
import { buildGranaryRuntime } from "./granary-runtime"

if (process.platform === "darwin") {
  const commonPaths = ["/opt/homebrew/bin", "/usr/local/bin"]
  const currentPath = process.env.PATH || ""
  const pathParts = currentPath.split(":")
  const missing = commonPaths.filter((p) => !pathParts.includes(p))
  if (missing.length > 0) {
    process.env.PATH = [...missing, ...pathParts].join(":")
  }
}

const main = createExecutableMain({
  env: process.env,
  stdout: process.stdout,
  buildRuntime: buildGranaryRuntime,
})

process.exit(await main(process.argv))
