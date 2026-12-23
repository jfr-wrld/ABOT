# ABOT agent instructions

Read `CLAUDE.md` for the existing product constraints, approved network integrations,
icon workflow and design skill instructions. Those project rules apply to all agents;
do not treat them as Claude-only. Keep that shared policy in one place until a
deliberate migration moves it here and updates all references.

- Start with `docs/SESSION_HANDOFF.md` for import status and outstanding setup.
- Read `README.md`, `DESIGN.md` and the relevant plan in `docs/plans/` before changes.
- Preserve local-first storage and keep persisted weights in kg; convert at the UI edge.
- Use the committed npm lockfile. The documented runtime is Node 22; Android needs JDK 21.
- Validate relevant changes with unit tests, lint, and build; use browser tests for user flows.
- Keep secrets out of source, logs and chats. Use ignored local env files and service secret stores.
- Never replace the existing Android signing key when restoring a development environment.
- Distinguish documented intent, local test results and production verification.

## ABOT skills

Follow [ABOT skill selection](CLAUDE.md#abot-skill-selection) for each task.
Codex reads `.agents/skills/<name>/SKILL.md`. Use the same selection rules as
Claude, including the domain guide and any relevant specialist guide. Keep the
task mapping in CLAUDE.md so both agents follow the same instructions.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
