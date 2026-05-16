export async function runMain(input: {
  argv: string[]
  runtime: { run(args: string[]): Promise<{ exitCode: number }> }
}): Promise<number> {
  const result = await input.runtime.run(input.argv.slice(2))
  return result.exitCode
}
