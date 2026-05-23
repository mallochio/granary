#!/usr/bin/env bun

import { buildMinimalRuntime } from "./minimal-runtime"
import { createExecutableMain } from "./executable-main"

const main = createExecutableMain({
  env: process.env,
  stdout: process.stdout,
  buildRuntime: buildMinimalRuntime,
})

process.exit(await main(process.argv))
