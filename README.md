# plugins

Free official plugins for [Modelith](https://github.com/modelith/modelith) (MIT).
Each folder under [`plugins/`](plugins) is one plugin. To make your own, start from [plugin-template](https://github.com/modelith/plugin-template).

| Plugin | ID | Kind | What it does |
| --- | --- | --- | --- |
| [要求のトレーサビリティ](plugins/requirements) | `org.modelith-studio.requirements` | Check rules | Requirements are satisfied and verified (or derived into lower requirements), verifications verify a requirement, and concerns are framed |
| [FMEA](plugins/fmea) | `org.modelith-studio.fmea` | TypeScript | Exports the failure modes written in the model as an FMEA table (CSV), and reports missing or out-of-range ratings |

> [!NOTE]
> Plugins use `apiVersion` `"0"` while [plugin-sdk](https://github.com/modelith/plugin-sdk) is below 1.0.0:
> the contract may still change between minor releases.

## Use a plugin

Until the plugins are listed in the registry, download `plugin.zip` from a [release](https://github.com/modelith/plugins/releases), unzip it,
and choose **プラグイン → プラグインの一覧… → 追加…** in Modelith to add the folder to your project.

## Development

```sh
npm ci
npm test     # bundles the TypeScript plugins, type-checks and validates every plugin, then runs the tests
             # (rules run on a test model with modelith-cli)
```

| Path | What it is |
| --- | --- |
| `plugins/<folder>/` | One plugin: `modelith-plugin.json`, its files, and `test/` (a small model and the expected problems) |
| `plugins/<folder>/src/` | The TypeScript of a script plugin; `npm run build` bundles `src/main.ts` into its `main` (not committed) |
| `tools/build-all.mjs` | Bundles every TypeScript plugin with esbuild |
| `tools/mcp.mjs` | Runs a rules plugin on a model with Modelith itself, through `modelith mcp` |
| `tools/lib.mjs`, `tools/package.mjs` | Make `plugin.zip` and `registry-entry.json` for a release |

Rule messages are in Japanese for now, the language of the app. Rule files cannot hold more than one language yet.

## Release

Change `version` in the plugin's `modelith-plugin.json`, merge it, and push the tag `<folder>-v<version>`:

```sh
git tag requirements-v0.1.0
git push origin requirements-v0.1.0
```

The `Release` workflow tests everything and publishes a GitHub Release with `plugin.zip` (reproducible from the source)
and `registry-entry.json` for [plugin-registry](https://github.com/modelith/plugin-registry).
