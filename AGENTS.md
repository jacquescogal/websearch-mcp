<!-- GSD:project-start source:PROJECT.md -->
## Project

**Websearch MCP**

Websearch MCP is a local-first MCP server that gives Codex and other local projects web search and website scraping capabilities through a Docker-launchable development stack. It uses SearXNG for search, crawl4ai for page scraping, and an OpenAI-powered relevance layer to rank and clean results before returning them to MCP clients.

The server is not a proxy. It provides privacy-conscious local rotation of search and crawl identifiers so results are less polluted by preference signals and the system behaves more predictably during local development.

**Core Value:** Return the most relevant, low-noise web evidence to MCP clients with transparent progress updates and reproducible local operation.

### Constraints

- **Runtime**: The primary consumer is Codex via MCP, but the server should work with other local MCP clients.
- **Deployment**: Docker launch is required for local development and reuse by other local projects.
- **Search backend**: SearXNG is required for web search.
- **Scraping backend**: crawl4ai is required for website scraping.
- **Safe search**: SearXNG requests must use `safesearch=2` by default.
- **Result limits**: Default `n` is 5; configurable maximum is 20 for now.
- **Model layer**: Reranking and noise reduction use OpenAI GPT-5.4 mini-class models, with exact model IDs configurable so the implementation can track current OpenAI API names.
- **Progress reporting**: The MCP server must emit structured progress tokens for clients that want to stream progress to a UI layer.
- **Privacy boundary**: v1 supports local privacy rotation only; it must not present itself as an evasion or proxy system.
- **Performance**: The pipeline must limit concurrency, cap expensive operations, stream progress promptly, and avoid scraping more pages than needed.
<!-- GSD:project-end -->

<!-- GSD:stack-start source:STACK.md -->
## Technology Stack

Technology stack not yet documented. Will populate after codebase mapping or first phase.
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->
## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->



<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
