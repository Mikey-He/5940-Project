# U1 Chrome plus MCP Spike - Result

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Rules**: BR-SPIKE-1 to BR-SPIKE-3; `business-logic-model.md` section 9; code generation plan steps 1 and 2
**Spike**: `spikes/chrome-mcp/` (commit `be1eee2` on branch `u1-foundation-and-contracts`), run as described in `spikes/chrome-mcp/README.md`

**Status**: IN PROGRESS. Windows run recorded 2026-12-15; macOS run (Eesha Kamran) pending. Plan step 2 is complete only when both runs are recorded; the overall result and the fallback decision are written then.

## Overall Result

| Item | Value |
| --- | --- |
| Overall result | Pending (needs the macOS run) |
| Fallback decision (BR-SPIKE-3) | Pending. On the Windows run alone the result is "works with limits", not "fails", so nothing so far points to `fill_sheet` as U3's default mode |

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
- Limit 2 leaves the prompts a student sees unknown; the macOS run in default permission mode would answer it.
- Limit 3 is a risk for U3 and the U6 fixture forms (searchable comboboxes and other script-driven controls); it is not something this spike was designed to test.
- The run used Node 24.12.0; the plugin promises Node 22.13 or later, which CI covers.

## Run 2 - macOS (Eesha Kamran)

Pending.
