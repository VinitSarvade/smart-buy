# Better Product

Next.js app that analyzes a product URL with AI agents (Vercel AI SDK, Gemini via gateway) and streams the results to the page. Use `bun`; run `bun run check` to format and lint.

## Conventions

- Code is organized by feature in `src/features/<name>/` with `api.ts` (Zod schema, inferred type, fetch function cached with `unstable_cache` and keyed by product URL), `component.tsx` and `skeleton.tsx`. Keep features independent so one can change without touching another.
- Agents are registered in `src/lib/agents/registry.ts` and run in parallel by the SSE route, which streams results as each finishes. Use `generateText` with `Output.object()` and a Zod schema for AI output.
- One React component per file, because extracted sub-components stay reusable and files stay readable. TWX styled definitions may sit in the same file.
- Merge Tailwind classes with `cn()` from `@/lib/utils`, not template strings.
- Route params and searchParams are async and must be awaited. Components are Server Components unless marked `"use client"`.
- Bun runs with `ignoreScripts`; `sharp` and `unrs-resolver` are in `trustedDependencies`.
