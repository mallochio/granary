#!/usr/bin/env bun

import { createExecutableMain } from "./executable-main"
import { buildGranaryRuntime } from "./granary-runtime"

const main = createExecutableMain({
  env: process.env,
  stdout: process.stdout,
  buildRuntime: buildGranaryRuntime,
})

process.exit(await main(process.argv))
