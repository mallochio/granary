#!/usr/bin/env bun

import { buildGranaryRuntime } from "./granary-runtime"
import { createExecutableMain } from "./executable-main"

const main = createExecutableMain({
  env: process.env,
  stdout: process.stdout,
  buildRuntime: buildGranaryRuntime,
})

process.exit(await main(process.argv))
