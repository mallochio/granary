#!/usr/bin/env bun

import { buildDefaultRuntime } from "./build-runtime"
import { createExecutableMain } from "./executable-main"

const main = createExecutableMain({
  env: process.env,
  stdout: process.stdout,
  buildRuntime: buildDefaultRuntime,
})

process.exit(await main(process.argv))
