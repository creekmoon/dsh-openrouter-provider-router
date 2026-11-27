# Provider router (DSH-OpenRouter-Provider-Router)

[中文](README.md) · [English](README.en.md)

A DeepSeek Harness plugin that pins a selected OpenRouter model to your chosen upstream providers and calls them in a defined order, all from a dedicated Settings page.

By default, OpenRouter selects and falls back among the providers serving the same model; their prices, quantization, context lengths and uptime can differ substantially. This plugin gives you explicit control over which provider responds and which one takes over after a failure, avoiding the uncertain cost and experience of automatic routing.

**Recommended installation**: install from npm by entering `@creekmoon/dsh-openrouter-provider-router` under **Plugins → Add plugin**.

## What it does

- **Pins providers per model**: each rule covers one model or all OpenRouter models. The list page shows each rule's primary provider and fallback order at a glance.
- **Compares providers in one table**: candidates are sorted by output price (input price breaks a tie), with input/output price ($/1M), quantization, context length and 30-minute throughput on each row; tick a row to add it.
- **Reconciles different provider limits**: when multiple providers are selected, the editor shows their common context and output ceilings and automatically lowers oversized output lengths in requests, reducing compatibility issues when switching providers.
- **Supports models without a candidate list**: `~` aliases, router models such as `openrouter/auto`, and the wildcard rule have no fixed candidate list, so provider slugs can be entered directly.

## Boundaries

- It affects only chat requests sent through OpenRouter by this DSH instance; other model channels are unaffected.
- It does not proxy or forward requests, retry on OpenRouter's behalf, or read the account balance.
- It does not verify that a manually entered slug serves the target model; OpenRouter may reject an incompatible provider.

## Install

Requires DSH 0.2.x (verified on 0.2.2-rc.3) and an OpenRouter channel configured with an API key.

1. Open **Plugins** in the sidebar and click **Add plugin**.
2. Enter `@creekmoon/dsh-openrouter-provider-router` in the package field and confirm.
3. Reopen Settings after installation; **Provider router** appears in the left navigation.

## Usage

Open **Settings → Provider router** to view saved pins. Click **New pin** at the bottom of the list or **Edit** on a rule card.

![Pin list](docs/screenshots/provider-router-list.png)

In the editor, confirm the model and tick providers in call order: the first is the primary and the rest are fallbacks in sequence. Drag the tags to reorder them. The candidate table is sorted by output price (input price breaks a tie) and shows up to 8 providers by default; click **Show N more** at the bottom to reveal the full list.

Above the table, choose a **service tier**: Standard / Cheaper (flex) / Faster (priority). flex costs less but may receive lower processing priority during busy periods; priority is processed first and billed at a higher rate.

The **Cancel / Save** action bar stays in the bottom-right of the content area, so it remains accessible with long provider lists. It also indicates when there are unsaved changes.

When selected providers have different limits, a compatibility note below the service tier shows their common context and output ceilings and identifies where each limit comes from. The note stays hidden with one provider or identical limits.

![Pin providers](docs/screenshots/provider-router-editor.png)

When changing the model, the first option is **All OpenRouter models**, a wildcard rule covering every model. Search by name or id, or paste an OpenRouter model page URL directly. For an alias model, the editor shows the provider list of its current target model.

![Pick a model](docs/screenshots/provider-router-picker.png)

Changes take effect immediately after saving; no DSH restart is required.

## Interface language

The interface follows **Settings → General → Language** and switches immediately without a page refresh. The plugin supports Simplified Chinese and English; other DSH built-in languages, including Japanese and Spanish, display English.

## License

MIT; see [LICENSE](LICENSE).
