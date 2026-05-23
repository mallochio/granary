const MIN_COVERAGE = 80

const proc = Bun.spawnSync({
  cmd: ["bun", "test", "apps/tui/src", "--coverage"],
  stdout: "pipe",
  stderr: "pipe",
  env: process.env,
})

const output = proc.stdout.toString() + proc.stderr.toString()
process.stdout.write(output)

if (proc.exitCode !== 0) {
  process.exit(proc.exitCode ?? 1)
}

const match = output.match(/All files\s+\|\s+([\d.]+)/)
const percent = match ? Number(match[1]) : 0

if (percent < MIN_COVERAGE) {
  console.error(`Coverage ${percent}% is below required ${MIN_COVERAGE}%`)
  process.exit(1)
}

console.error(`Coverage ${percent}% meets threshold (${MIN_COVERAGE}%)`)
