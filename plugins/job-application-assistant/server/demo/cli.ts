// Entry-point detection for the demo programs. esbuild gives every module in a bundle the
// bundle's own import.meta.url, so comparing URLs would run one program's main code inside
// another program's bundle. Each entry checks its own name against the script Node was started
// with instead (`.build/demo/<name>.js`, or `demo/<name>.ts`).

export function isEntry(
  name: string,
  argv1: string | undefined = process.argv[1],
): boolean {
  if (argv1 === undefined) return false;
  // Split on both separators: path.basename on Linux and macOS keeps a Windows path whole.
  const file = argv1.split(/[\\/]/).pop() ?? "";
  return file.replace(/\.(m?js|ts)$/, "") === name;
}
