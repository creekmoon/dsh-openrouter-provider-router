# Provider router (DSH-OpenRouter-Provider)

[中文](README.md) · [English](README.en.md)

A DeepSeek Harness plugin: pin a given OpenRouter model to the upstream providers you choose, from a dedicated Settings page.

OpenRouter picks among a model's providers on its own, fallbacks included. For the same model those providers differ widely in price, quantization, context and uptime — this plugin pins both the choice and the order, sending `provider.order` with `provider.allow_fallbacks: false` in the request body. When the selected providers differ in limits, it also clamps the request's output length to their common ceiling so no endpoint is filtered out.

**Install**: published on npm — open **Plugins → Add plugin** and enter the package name `@creekmoon/dsh-openrouter-provider-router`.

## What it does

- **One rule per model**: a rule covers one model (or "all OpenRouter models"); the list page shows who handles each rule and whether fallbacks are allowed.
- **Pick providers like products**: the table sorts by input price and puts input/output price ($/1M), quantization, context and uptime (dot plus percentage) on the same row; tick a row to add it.
- **Share a common ceiling**: with several providers ticked, the input and output limits come from the smallest selected endpoint; the editor only shows a note when those limits actually differ — "max input limit X (required by A)" and "max output limit Y (required by B)" — and the Host clamps any larger `max_tokens` / `max_completion_tokens` down to the output ceiling.
- **Works without a candidate list**: `~` aliases, router models such as `openrouter/auto`, and the wildcard rule have no fixed provider list, so you type slugs below the table instead.

## What it does not do

- It rewrites only `POST /api/v1/chat/completions` requests that this DSH instance sends to `openrouter.ai`; other hosts and routes pass through untouched.
- It handles requests whose body is a JSON string. It does not proxy, forward, retry, or read your OpenRouter balance.
- It does not check that a slug serves the model: a provider that does not serve it returns a 4xx from OpenRouter.

## Install

Requires DSH 0.2.x (verified on 0.2.2-rc.3) plus a configured OpenRouter channel and API key.

### Recommended: install from npm

The package is published on npm as `@creekmoon/dsh-openrouter-provider-router`.

1. Open the **Plugins** page in the sidebar and click **Add plugin**.
2. Enter the package name `@creekmoon/dsh-openrouter-provider-router` in the package field and confirm.
3. Reopen Settings: **Provider router** shows up in the left navigation.

An agent can install it too: call `plugin_manager` with `install_bundle` and the package name as `target`.

### Alternative: install from source (when you want to change the code)

```bash
git clone https://github.com/creekmoon/dsh-openrouter-provider-router.git
```

Gitee mirror: `https://gitee.com/creekmoon/dsh-openrouter-provider-router.git`; the steps are the same. Pick that local directory in **Add plugin** — a local directory is a linked install, so disable and re-enable the plugin after you change the code. If an agent installs it this way, set `target` to that directory's absolute path.

## Using it

Open **Settings → Provider router** to see the pins already saved; click **New pin** at the end of the list, or **Edit** on a row.

![Pin list](docs/screenshots/provider-router-list.png)

The editor confirms the model first, then you tick providers in the table. The tick order is the try order: the first is the primary, the rest are fallbacks, and tags can be dragged to reorder. The table sorts by input price and folds after 8 rows — use **Show N more** at the bottom to see the rest. Above the table you pick a **service tier**: standard / cheaper (flex) / faster (priority); saving with flex or priority makes the rule send `service_tier` with the request. flex is cheaper but loses processing priority when busy.

**Cancel / Save** float in the bottom-right of the content area, so there is no need to scroll to the end of a long provider list; unsaved changes are called out in the same action group.

When the selected providers differ in limits, a compatibility note appears below the tier row: max input is the smallest selected context, max output is the smallest selected output, and the provider that requires each ceiling is named. For example, "max input limit 1,000,000 (required by stepfun/fp8) · max output limit 393,216 (required by stepfun/fp8)". With one provider, or identical limits, the note stays hidden. The input figure is also the effective context warning; only the output ceiling is written into the request, and the Host only clamps downward — it never raises a smaller value from the caller.

![Pin providers](docs/screenshots/provider-router-editor.png)

When changing the model, the first row is "All OpenRouter models" (a wildcard covering every model); you can also search by name or id, or paste an OpenRouter model page URL. For an alias model the editor shows the provider list of the concrete model its `alias_target` names, because the alias itself has no endpoints.

![Pick a model](docs/screenshots/provider-router-picker.png)

Saving takes effect immediately; no DSH restart.

## Interface language

The UI follows **Settings → General → Language** and switches immediately, with no reload. The plugin ships complete Simplified Chinese and English copy (`zh` / `en` dictionaries in `client.js`, with identical key sets; a test fails when a key exists on only one side).

The title and description shown in the plugin list come from `locale/zh.json` and `locale/en.json`; other DSH built-in languages such as Japanese and Spanish fall back to English. Rule file contents, logs, and slugs inside error messages stay as they are.

## Where rules live

`$DSH_HOME/openrouter-provider.json`, usually `C:\Users\<you>\.dsh\openrouter-provider.json` on Windows; the list page also prints the real path.

```json
{
  "version": 2,
  "rules": {
    "deepseek/deepseek-v4.1-flash-1017": { "order": ["stepfun/fp8", "wafer/us"], "maxCompletionTokens": 393216 },
    "*": { "order": ["deepseek", "novita/fp8"] }
  }
}
```

- Keys are model ids; `*` means every OpenRouter model, and a model-specific pin wins over `*`.
- `order` is the provider list, and **its order is the priority**: the first entry is the primary, the rest are fallbacks.
- Optional `serviceTier`: `flex` or `priority`; omit it for the standard tier.
- Optional `maxCompletionTokens`: saved from the smallest output ceiling among the ticked providers; when sending a request the Host lowers the caller's `max_tokens` / `max_completion_tokens` to it only if they are larger. Older rules without the field keep working; saving once adds it.
- An alias rule also stores `target` (the catalog's `alias_target`): the request replaces `model` with it, so OpenRouter receives the concrete model instead of `~alias`. An alias moves over time, so pinning snapshots the current resolution; save again to refresh it.
- The request carries only `provider.order`, with `provider.allow_fallbacks` fixed to `false` — providers outside the list never take over, and if every listed provider is unavailable the request fails.
- Files from the previous version (`version: 1`, using `only`) still load: `only` is read as the order, and saving rewrites the file as `version: 2`.
- Editing the file by hand works too, with no restart: the next Settings open (or any page action that triggers a read) picks up the latest content.

## When it does not take effect

- **The default model is an alias**: rules match the request's `model` exactly (only the `~` prefix is ignored). If the session default is `~deepseek/deepseek-flash-latest` and you pinned a concrete model, the rule never matches; the status line on the list page says so after saving.
- **The request does not go through OpenRouter**: DeepSeek official, Kimi and other channels are untouched.
- **A 4xx comes back**: that slug does not serve this model; return to the editor and pick a provider you can tick in the table.
- **Every listed provider is down**: the request fails rather than silently switching to a provider outside the list. To recover, add a provider in the editor or delete the pin and let OpenRouter route again.

Installed but no "Provider router" in Settings? Close Settings and open it again; if it is still missing, reload the page (Ctrl+R), then check **Settings → Plugins** for a failed sync and hit retry.

## How it works

The Host half `index.js` wraps `globalThis.fetch` in-process: only matching OpenRouter requests get `provider.order` and `provider.allow_fallbacks: false` merged in; when the rule carries `maxCompletionTokens`, an oversized output limit is clamped down to it. Everything else passes through. The browser half `client.js` registers one `settings.section`, and the two halves read and write state through DSH's authenticated channel `POST /api/openrouter-provider`.

The provider list comes from `GET /api/v1/models/<id>/endpoints` (cached for 60 seconds) and the model catalog from `GET /api/v1/models` (cached for 10 minutes); when an endpoint is unavailable the plugin scrapes the model page HTML as a fallback. Sizes and colors follow the official DSH settings page tokens and specs.

No build step: disable and re-enable the plugin after editing. Before changing code, read `AGENTS.md` and `rules/通用开发规范_rule.md`; the Chinese and English READMEs always change in the same round.

```bash
node test/run.mjs              # 5 offline checks
node test/verify-catalog.mjs   # optional: hit the live API and page parsing
```

| Check | Covers |
|---|---|
| `test/verify-host.mjs` | fetch injection, regional hosts, non-OpenRouter hosts, non-JSON bodies, RPC read/write and persistence, unload restore |
| `test/audit-client.mjs` | every locale key resolves both ways, no Chinese copy outside the dictionaries, complete bilingual metadata, module id equals package name, official size gates |
| `test/check-layout.mjs` | usable pixel widths across the 564px content column and the narrow breakpoint |
| `test/render-smoke.mjs` | the three views render without throwing in 18 scenarios, plus structure and copy assertions |
| `test/check-docs.mjs` | the two READMEs link to each other, screenshot paths exist, tags match the `package.json` keywords, and every rule file AGENTS.md routes to exists |

Designs live in `designs/provider-router-redesign/` (canvas, 10 artboards: list, empty, picker, editor, expanded, alias, narrow, flex tier, limits, no catalog).

## Releasing

Bump the version in `package.json`, tag it, push the tag:

```bash
git tag v1.1.0
git push --tags
```

`.github/workflows/publish.yml` runs the offline checks, verifies the tag matches the version, then publishes to npm through GitHub OIDC trusted publishing — no npm token lives in the repository. It relies on the package's npm settings naming this repository (`creekmoon/dsh-openrouter-provider-router`) and workflow (`publish.yml`) as a trusted publisher.

## Repository tags

GitHub topics: `dsh` `deepseek-harness` `dsh-plugin` `dsh-bundle` `openrouter` `openrouter-provider` `provider-routing` `llm-routing` `settings-ui`. The `keywords` in `package.json` match, so the repository turns up when searching by DSH plugin convention.

## License

MIT, see [LICENSE](LICENSE).
