# RMTX and mixed projects

The project compiler connects `.rmt` and `.rmtx` modules in one declaration graph. The public project API is 1.0.0; source profiles and the tooling bridge have separate version contracts. Use project checking when a file imports other declarative sources or needs semantic TypeScript diagnostics.

## Imports and roots

An RMTX source can include a Classic file using `RMT.Import path="./shared.rmt"`. The resolver checks extensions, root boundaries, symlinks, cycles and duplicate declarations. Ordinary `.tsx` providers are not executed as declarative sources. A missing file is an error at the original import location, not a reason for silent fallback.

## Check a project

```bash
xt rmt check src/app.rmtx --project --source-syntax rmtx --rmtx-syntax-version 8.0.0 --json
xt rmt watch src/app.rmtx --project --source-syntax rmtx --rmtx-syntax-version 8.0.0 --json
xt maraca build src/app.rmtx --project --source-syntax rmtx --rmtx-syntax-version 8.0.0 --orchestration strict --kernel strict --out dist --json
```

The project default is profile 8. Still specify it explicitly in reproducible examples. Compilation Session and Hydrangea distinguish language, path, profile and transitive dependencies. Changes or deletions of imported files invalidate affected results.

## Configure providers

The optional root `rmtx.providers.json` uses `xtend.maraca.rmtx-providers.v1`. `--rmtx-providers-file` selects another explicit file. Provider ID, module, export, interface and shared peers are captured before execution. A TypeScript interface alone grants no runtime permissions. [XTensions authoring](./xtensions-authoring-guide.md) explains props and intents.

## Editor and MCP

The language server recognizes `.rmtx`, includes unsaved imports and maps type errors back to real sources. Virtual TSX helpers are not navigation targets. CLI and MCP return the same domain diagnostics; project/RMTX requests use tooling-bridge v2. Classic repairs remain Classic-specific. Start with [Learn RMTX](./learn-rmtx.md) when no project exists yet.
