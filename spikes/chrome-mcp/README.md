# Chrome plus MCP Spike (U1, BR-SPIKE-1)

This folder is a tiny Claude Code plugin with one MCP tool (`echo`). It answers one question before the real plugin is built: **can Claude use Claude in Chrome and a plugin's MCP server in the same Claude Code session, in the same turn?** The answer decides whether the fill skill (U3) starts in `browser` mode or in `fill_sheet` mode (BR-SPIKE-3).

The server is built the same way as the real plugin: `@modelcontextprotocol/sdk` 1.32.2 and `zod` 4.6.7 over stdio, bundled by esbuild into the committed file `server/dist/index.js`, started by `.mcp.json` with `node`. You do **not** need `npm install` to run the spike, only Node.js 22.13 or later.

Testers (plan Question 3): Mikey He on Windows, Eesha Kamran on macOS. Each fills in the result form at the end and sends it to Mikey, who writes `aidlc-docs/construction/u1-foundation-and-contracts/spike-result.md`.

## Files

| File | Purpose |
| --- | --- |
| `.claude-plugin/plugin.json` | Plugin manifest (`chrome-mcp-spike`) |
| `.mcp.json` | Starts `server/dist/index.js` with `node` as the MCP server `spike-echo` |
| `server/src/index.ts` | The `echo` tool |
| `server/build.mjs` | esbuild with the real plugin's fixed options |
| `server/dist/index.js` | Committed bundle (LF line endings, `.gitattributes`) |
| `page.html` | Synthetic application form (contact, education, work experience) |
| `serve.mjs` | Serves `page.html` on `http://127.0.0.1:8765/` (loopback only) |

## Before you start

1. Node.js 22.13 or later: `node --version`.
2. Claude Code installed and signed in: `claude --version`.
3. Google Chrome with the Claude in Chrome extension installed, signed in with the same Claude account. Note the extension version from `chrome://extensions`.
4. The repository on branch `u1-foundation-and-contracts`, pulled.

## Run the spike

All commands run from the repository root.

1. Start the fixture page in one terminal and leave it running:

   ```
   node spikes/chrome-mcp/serve.mjs
   ```

2. In a second terminal, start Claude Code with the spike plugin and Chrome:

   ```
   claude --plugin-dir spikes/chrome-mcp --chrome
   ```

3. Type `/mcp` and note whether `spike-echo` is listed as connected and whether the Claude in Chrome tools are available too.

4. Send this exact prompt:

   > Use Claude in Chrome to open http://127.0.0.1:8765/ and read the label, section heading and current value of every form field. Then call the `echo` tool from the `spike-echo` MCP server once, with a one-line summary of what you read. Do not change or submit anything on the page.

5. Watch for permission prompts and answer them as a student would (allow the site and the tool). Note every prompt.

6. Check the answer: Claude should list the six fields (Full name, Email, University, End date under Education, Title, End date under Work Experience 1) and show the `echo` result with the same summary.

7. Optional extra check: ask Claude to type "Spike test" into the Title field and read it back, then reload the page. This shows whether filling works in the same session; it does not change the result categories below.

8. Optional: try `file://` instead. Open the page as a file (`spikes/chrome-mcp/page.html`) and note whether Claude in Chrome can read it. The real fixture forms (U6) will be served over `http://127.0.0.1`, so this only informs U6.

9. Stop both terminals (`Ctrl+C`, then close Claude Code).

## Result categories (BR-SPIKE-2)

- **Works**: both tool sets are available in one session and Claude used both in one turn without a workaround.
- **Works with limits**: it worked, but with a limit a student would notice (for example an extra prompt every time, a restart needed, one tool set disappearing). List every limit.
- **Fails**: Claude could not use both in one session. The fill skill will start in `fill_sheet` mode by default; tracking and ranking are unaffected (BR-SPIKE-3).

## Result form (copy, fill in, send to Mikey)

```
Tester:
Date and time (UTC):
Operating system and version:
Node.js version (node --version):
Claude Code version (claude --version):
Claude in Chrome extension version:
Chrome version:

spike-echo listed as connected in /mcp (yes/no):
Claude in Chrome tools available in the same session (yes/no):
Claude read the page (yes/no; fields it found):
Claude called echo in the same turn (yes/no):
Permission prompts (each one, and whether it repeated):
Optional fill and read-back (worked / did not work / not tried):
Optional file:// page (readable / not readable / not tried):
Anything else that looked wrong or slow:

Result (works / works with limits / fails):
Limits (if any):
```

## Rebuild (only if `server/src/index.ts` changes)

```
cd spikes/chrome-mcp/server
npm ci
npm run build
```

Commit the rebuilt `server/dist/index.js` together with the source change.
