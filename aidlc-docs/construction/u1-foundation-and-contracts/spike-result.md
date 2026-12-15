# U1 Chrome plus MCP Spike - Result

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Rules**: BR-SPIKE-1 to BR-SPIKE-3; `business-logic-model.md` section 9; code generation plan steps 1 and 2
**Spike**: `spikes/chrome-mcp/` (commit `be1eee2` on branch `u1-foundation-and-contracts`), run as described in `spikes/chrome-mcp/README.md`

**Status**: COMPLETE (2026-12-15). Windows run (Mikey He) and macOS run (Eesha Kamran) recorded; plan step 2 checked.

## Overall Result

| Item | Value |
| --- | --- |
| Overall result | **Works with limits** (Run 1 Windows: works with limits; Run 2 macOS: works with limits). On both systems Claude in Chrome and a plugin MCP server were available in one session and both were used in the same turn |
| Fallback decision (BR-SPIKE-3) | Not triggered. Browser mode stays U3's default fill mode; `fill_sheet` stays the fallback a student can choose. No U1 contract changes (decided by the team 2026-12-15) |

### Notes for later units (both runs; not decisions unless marked)

| Finding | Source | Affects |
| --- | --- | --- |
| In default permission mode a student sees about six prompts per site on first use (create window and read tabs, navigate, read page, screenshot, run JavaScript, and the plugin's MCP tool), unless they pick "Allow all actions on <site> for this session" (untested whether that removes the later prompts; it lasts one session only) | Run 2 limit 1; Run 1 limit 2 | U3 fill skill (tell the student what to expect and which option to pick); README |
| `read_page` returns headings and labels but not the values in the fields, so reading values back needs a read-only JavaScript call, which has its own prompt | Run 2 limit 2 | U3 read-back step (BR-RUN read-back phase of `record_fill_result`) |
| A fresh machine may need extra set-up: Node 22.13 or later (the Mac had 22.10), `~/.local/bin` on the PATH for the `claude` command, and possibly a second `claude --chrome` launch before Chrome is enabled | Run 2 limit 3; Run 1 limit 1 | README "Development" section (U1 step 17) and the U2 set-up skill |
| A fill by the browser form-fill tool worked on a plain HTML page; script-driven controls (React, searchable comboboxes) were not tested | Run 1 limit 3 | U3 and U6 fixture forms |
| The page has a "Full name" field, but the label table has no "Full name" or "Name" entry, so Claude fills it rather than the code | Run 2 page; checkpoint 2 comment 1 | Open item for U2 (profile fields) and U6 (fixture labels); table not changed in U1 (team decision 2026-12-15) |
| `npm ci` on macOS warned that the install scripts of `@anthropic-ai/claude-code`, `esbuild` and `fsevents` were not run; tests still passed | Run 2 | U1 step 13 checks `npm run build` on macOS; the CI macOS jobs build the bundle (team decision 2026-12-15) |
| A folder trust prompt appears when Claude Code is started outside the project folder | Run 2 | README (start `claude` from the project folder) |

## Run 1 - Windows (Mikey He)

Recorded as reported by the tester.

| Item | Value |
| --- | --- |
| Tester | Mikey He |
| Date and time (UTC) | 2026-12-15 20:09 |
| Operating system | Windows 11 Home, Version 26H2 (OS Build 26300.10251) |
| Node.js | 24.12.0 |
| Claude Code | 2.1.347 |
| Claude in Chrome extension | 1.0.112 |
| Chrome | 158.0.8127.108 (Official Build, 64-bit, Stable) |
| `spike-echo` listed as connected in `/mcp` | Not checked in `/mcp`; proven by the `echo` call succeeding |
| Claude in Chrome tools in the same session | Yes, after a restart (limit 1) |
| Claude read the page | Yes, all 6 fields, both "End date" fields under the right sections |
| Claude called `echo` in the same turn | Yes |
| Permission prompts | None seen, because auto mode was on |
| Optional fill and read-back | Yes. Title under Work Experience 1 was set to "Spike test" and read back as "Spike test". Claude used the browser form-fill tool, not real keystrokes. The form was not submitted |
| Optional `file://` page | Not tried |
| Anything else | 118 MCP servers loaded from the tester's account; a Claude Code update was pending |
| **Result** | **Works with limits** |

Limits reported:
1. On the first launch ever, `claude --chrome` did not enable Chrome (status "not enabled in this session"). The one-time Chrome intro dialog did not appear during first-run setup. A second launch with `--chrome` showed the dialog and enabled it. Observed behavior, cause not confirmed.
2. Permission prompts were not observed because auto mode was on. A student in default mode will see them.
3. The fill used the form-fill tool on a plain HTML page. How sites built with React handle this kind of fill was not tested.

Notes for later units (not decisions):
- Limit 1 affects first-time setup instructions (U2 set-up skill, README): a student may need to start `claude --chrome` a second time.
- Limit 2 left the prompts a student sees unknown; Run 2 (macOS, default permission mode) answered it: six prompts on first use.
- Limit 3 is a risk for U3 and the U6 fixture forms (searchable comboboxes and other script-driven controls); it is not something this spike was designed to test.
- The run used Node 24.12.0; the plugin promises Node 22.13 or later, which CI covers.

## Run 2 - macOS (Eesha Kamran)

Recorded as reported by the tester (result form received 2026-12-15).

| Item | Value |
| --- | --- |
| Tester | Eesha Kamran |
| Date and time (UTC) | 2026-12-15 21:42 (2:42 AM on 2026-12-16 in the tester's time zone, PKT, UTC+05:00) |
| Operating system | macOS 26.5.2 (Build 25F84), Apple silicon (arm64) |
| Node.js | 26.15.0 (upgraded from 22.10.0, which is below the 22.13 minimum) |
| Claude Code | 2.1.348, fresh install; `~/.local/bin` had to be added to the PATH before `claude` worked |
| Claude in Chrome extension | 1.0.112 |
| Chrome | 158.0.8127.109 (Official Build, arm64) during the run; 159.0.8154.59 after an update downloaded afterwards |
| Auto mode off | Yes ("manual mode on" for the whole run) |
| `spike-echo` listed as connected in `/mcp` | Yes, as `plugin:chrome-mcp-spike:spike-echo` with 1 tool; 11 MCP servers loaded in total |
| Claude in Chrome tools in the same session | Yes, `claude-in-chrome` connected with 20 tools |
| Had to restart `claude` for Chrome | No (launched from the project folder; an earlier launch from the home folder by mistake was not checked for Chrome) |
| Claude read the page | Yes, all 6 fields with their values: Contact (Full name, Email), Education (University, End date 2027-05), Work Experience 1 (Title, End date 2026-08) |
| Claude called `echo` in the same turn | Yes; the 227-character summary came back unchanged |
| Permission prompts | Six, all in the terminal, none in Chrome, none repeated: (1) create a browser window and read tabs (Allow, Deny); (2) navigate on 127.0.0.1:8765; (3) read the page; (4) take a screenshot; (5) run JavaScript (2-5 each with Allow, Allow all actions on 127.0.0.1:8765 for this session, Deny); (6) the `spike-echo` MCP tool (Yes, Yes and don't ask again for this tool in this project, No). A folder trust prompt appeared once, only when started from the home folder |
| Option chosen | "Allow" (one time) on every Chrome prompt; "Yes" on the `echo` prompt |
| Optional fill and read-back | Not tried |
| Optional `file://` page | Not tried |
| Anything else | `read_page` returned headings and labels but not field values, so Claude used a read-only JavaScript call (prompt 5). The screenshot cut off the University value. The turn took about 30 seconds. `npm ci` warned that the install scripts of `@anthropic-ai/claude-code@2.1.347`, `esbuild@0.28.2` and `fsevents@2.3.3` were not run; all tests passed |
| Repository commit tested | `b734287` on `u1-foundation-and-contracts` |
| `npm test` on macOS | 204 passed, 0 skipped, 0 failed in 5 files (Vitest 5.1.2, seed 1178206208); the owner-only (0600) log test ran and passed; `npm ci` added 234 packages, 0 vulnerabilities; working tree clean afterwards |
| **Result** | **Works with limits** |

Limits reported:
1. In default mode a student sees six prompts on the first run (five from Chrome, one from the MCP tool) when choosing the one-time "Allow". Whether "Allow all actions for this session" removes prompts 3 to 5 was not tested, and that option lasts only for the current session.
2. `read_page` does not return the values typed in the fields, so reading values back needs JavaScript and an extra prompt. This matters for the read-back step in U3.
3. A fresh Mac needed extra set-up: Node was below 22.13 and the `claude` command was not on the PATH after installation. The set-up instructions should cover both.
