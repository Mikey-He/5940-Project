// Types for scripts/check-deps.mjs, so test/checkDeps.test.ts can import its checks.
export declare const RUNTIME_ALLOWLIST: readonly string[];
export declare const PROHIBITED: readonly string[];
export declare function checkPackage(pkg: Record<string, unknown>): string[];
export declare function packageOf(inputPath: string): string | null;
export declare function isProhibited(name: string): boolean;
export declare function isDemoInput(inputPath: string): boolean;
export declare function checkMetafile(meta: {
  inputs?: Record<string, unknown>;
}): string[];
export declare function checkWorkflow(text: string, file: string): string[];
