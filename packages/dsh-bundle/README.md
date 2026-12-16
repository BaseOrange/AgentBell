# AgentBell DSH bundle

Prebuilt DSH bundle that loads the AgentBell connector Host plugin from `index.js`. It auto-starts the local `linkd` daemon (`bin/agentbell-dsh.mjs`) using the default AgentBell data directory (`~/.agentbell`).

Runtime files are prebuilt and the package has no install hooks or runtime npm dependencies.

Build from the workspace:

```bash
cd /Users/baseorange/demo/web/AgentBell
pnpm --filter @agentbell/dsh-connector run build:bundle
```

Install the local bundle into a DSH profile (the Desktop profile in this
workspace used `desktop`):

```bash
dsh plugin --profile desktop add "link:$PWD/packages/dsh-bundle"
# Then enable `agentbell-dsh` from the profile's plugin manager, or via the
# DSH bundle plugin manager tools.
```

The plugin logs connection diagnostics to `~/.agentbell/plugin.log`; linkd
keeps its SQLite journal, host identity and TLS certificate in
`~/.agentbell/` (override with `AGENTBELL_HOME`). The CLI can be run from
`packages/dsh-bundle/bin/agentbell-dsh.mjs` or through the workspace bin.
