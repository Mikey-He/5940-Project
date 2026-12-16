// The read-back script is read-only (U3-SEC-3; nfr-design-patterns.md 4, static test). The script
// is parsed with the TypeScript compiler API in JavaScript mode and the tree is walked; the
// checker is also run on small bad scripts, so a check that stopped working would be seen.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

export const READ_BACK_PATH = fileURLToPath(
  new URL("../../../skills/fill-application/read-back.js", import.meta.url),
);

const FORBIDDEN_CALLS = new Set([
  "click",
  "submit",
  "requestSubmit",
  "dispatchEvent",
  "focus",
  "blur",
  "setAttribute",
  "removeAttribute",
  "remove",
  "fetch",
  "open",
  "sendBeacon",
  "eval",
  "Function",
  "setTimeout",
  "setInterval",
]);
const FORBIDDEN_PREFIXES = ["append", "insert", "replace"];
const FORBIDDEN_NEW = new Set(["XMLHttpRequest", "WebSocket", "Worker"]);
const FORBIDDEN_NAMES = new Set([
  "cookie",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "navigator",
]);

const nameOf = (e: ts.Expression): string | undefined =>
  ts.isIdentifier(e)
    ? e.text
    : ts.isPropertyAccessExpression(e)
      ? e.name.text
      : ts.isElementAccessExpression(e) &&
          ts.isStringLiteralLike(e.argumentExpression)
        ? e.argumentExpression.text
        : undefined;

/** Every way `source` could change the page or send data, as messages; empty when read-only. */
export function problemsOf(source: string): string[] {
  const file = ts.createSourceFile(
    "read-back.js",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const problems: string[] = [];
  const at = (node: ts.Node, what: string) =>
    problems.push(
      `line ${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${what}`,
    );

  // Names the script declares itself: its variables and its functions' parameters.
  const locals = new Set<string>();
  const declare = (name: ts.BindingName) => {
    if (ts.isIdentifier(name)) locals.add(name.text);
    else
      for (const element of name.elements)
        if (!ts.isOmittedExpression(element)) declare(element.name);
  };
  const collect = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) || ts.isParameter(node))
      declare(node.name);
    ts.forEachChild(node, collect);
  };
  collect(file);

  const target = (node: ts.Expression, what: string) => {
    const inner = ts.isParenthesizedExpression(node) ? node.expression : node;
    if (!(ts.isIdentifier(inner) && locals.has(inner.text)))
      at(node, `${what} of "${node.getText()}", which is not a local variable`);
  };
  const ASSIGNING = new Set<ts.SyntaxKind>([
    ts.SyntaxKind.EqualsToken,
    ts.SyntaxKind.PlusEqualsToken,
    ts.SyntaxKind.MinusEqualsToken,
    ts.SyntaxKind.AsteriskEqualsToken,
    ts.SyntaxKind.SlashEqualsToken,
    ts.SyntaxKind.BarBarEqualsToken,
    ts.SyntaxKind.AmpersandAmpersandEqualsToken,
    ts.SyntaxKind.QuestionQuestionEqualsToken,
    ts.SyntaxKind.BarEqualsToken,
    ts.SyntaxKind.AmpersandEqualsToken,
  ]);

  const walk = (node: ts.Node): void => {
    if (
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isExportAssignment(node) ||
      node.kind === ts.SyntaxKind.ImportKeyword
    )
      at(node, "an import or export");
    if (ts.isBinaryExpression(node) && ASSIGNING.has(node.operatorToken.kind))
      target(node.left, "an assignment");
    if (
      (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) &&
      (node.operator === ts.SyntaxKind.PlusPlusToken ||
        node.operator === ts.SyntaxKind.MinusMinusToken)
    )
      target(node.operand, "an increment");
    if (ts.isDeleteExpression(node)) at(node, "a delete");
    if (ts.isCallExpression(node)) {
      const name = nameOf(node.expression);
      if (
        name !== undefined &&
        (FORBIDDEN_CALLS.has(name) ||
          FORBIDDEN_PREFIXES.some((p) => name.startsWith(p)))
      )
        at(node, `a call to ${name}`);
    }
    if (ts.isNewExpression(node)) {
      const name = nameOf(node.expression);
      if (
        name !== undefined &&
        (FORBIDDEN_NEW.has(name) || FORBIDDEN_CALLS.has(name))
      )
        at(node, `new ${name}`);
    }
    if (
      (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) &&
      FORBIDDEN_NAMES.has(node.text)
    )
      at(node, `a use of ${node.text}`);
    if (ts.isStringLiteralLike(node) && FORBIDDEN_NAMES.has(node.text))
      at(node, `a use of ${node.text}`);
    ts.forEachChild(node, walk);
  };
  walk(file);

  // One expression: a call of a function that takes no input.
  const statements = file.statements;
  const only = statements[0];
  const call =
    only !== undefined && ts.isExpressionStatement(only)
      ? only.expression
      : undefined;
  if (
    statements.length !== 1 ||
    call === undefined ||
    !ts.isCallExpression(call) ||
    call.arguments.length !== 0 ||
    !ts.isParenthesizedExpression(call.expression) ||
    !ts.isArrowFunction(call.expression.expression) ||
    call.expression.expression.parameters.length !== 0
  )
    problems.push("the script is not one call of a function with no input");
  return problems;
}

describe("read-back.js is read-only (U3-SEC-3)", () => {
  it("has no write, no event, no network, no storage and no import", () => {
    expect(problemsOf(readFileSync(READ_BACK_PATH, "utf8"))).toEqual([]);
  });

  const wrap = (body: string) => `(() => { ${body} })();`;
  it.each([
    ["el.value = 'x'", "an assignment"],
    ["document.title += 'x'", "an assignment"],
    ["let n = 0; n++; el.count++", 'an increment of "el.count"'],
    ["delete el.dataset.x", "a delete"],
    ["el.click()", "a call to click"],
    ["form.requestSubmit()", "a call to requestSubmit"],
    ["el.dispatchEvent(e)", "a call to dispatchEvent"],
    ["el.focus()", "a call to focus"],
    ["el['setAttribute']('a', 'b')", "a call to setAttribute"],
    ["el.appendChild(x)", "a call to appendChild"],
    ["el.insertAdjacentHTML('x', 'y')", "a call to insertAdjacentHTML"],
    ["el.replaceWith(x)", "a call to replaceWith"],
    ["el.remove()", "a call to remove"],
    ["fetch('/x')", "a call to fetch"],
    ["navigator.sendBeacon('/x')", "a call to sendBeacon"],
    ["window.open('/x')", "a call to open"],
    ["eval('1')", "a call to eval"],
    ["new Function('return 1')", "new Function"],
    ["setTimeout(() => 1)", "a call to setTimeout"],
    ["new XMLHttpRequest()", "new XMLHttpRequest"],
    ["new WebSocket('ws://x')", "new WebSocket"],
    ["return document.cookie", "a use of cookie"],
    ["return window['localStorage']", "a use of localStorage"],
    ["return sessionStorage.length", "a use of sessionStorage"],
    ["return indexedDB", "a use of indexedDB"],
    ["return import('x')", "an import or export"],
  ])("flags %s", (body, problem) => {
    expect(problemsOf(wrap(body)).join("\n")).toContain(problem);
  });

  it("flags a script that takes input or is more than one expression", () => {
    expect(problemsOf("((x) => x)(1);")).toContain(
      "the script is not one call of a function with no input",
    );
    expect(problemsOf("const a = 1; (() => a)();")).toContain(
      "the script is not one call of a function with no input",
    );
  });

  it("allows assignments to the script's own variables", () => {
    expect(
      problemsOf(wrap("let p = 1; p = 2; const [a, { b }] = [1, { b: 2 }];")),
    ).toEqual([]);
  });
});
