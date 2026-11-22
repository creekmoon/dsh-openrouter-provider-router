# 供应商路由器（DSH-OpenRouter-Provider）

[中文](README.md) · [English](README.en.md)

给 DeepSeek Harness 用的插件：在设置里把某个 OpenRouter 模型固定到你指定的几家上游供应商。

OpenRouter 默认会在同一模型的多个供应商之间自己挑、自己回退。同一个模型，不同供应商的价格、精度、上下文和可用性差别很大 —— 这个插件把「谁来回这个请求、按什么顺序」写死，落成请求体里的 `provider.order` 与 `provider.allow_fallbacks: false`。勾选多家且规格不一致时，插件还会按共同上限收敛请求的输出长度，避免请求被某家端点过滤掉。

**安装方式**：已发布到 npm，在 **插件 → 添加插件** 里填包名 `@creekmoon/dsh-openrouter-provider-router` 即可。

## 它能做什么

- **按模型指定供应商**：一条规则对应一个模型（或「所有 OpenRouter 模型」），清单页一眼看到每条规则交给了谁、是否允许回退。
- **像选商品一样挑供应商**：表格按输入价升序，同一行给出输入/输出单价（$/1M）、精度、上下文、可用性（点色 + 百分比），勾选即加入。
- **按共同上限兼容**：勾选多家时，输入与输出上限取已选里最小的一家；编辑页只在规格确实不一致时标出「最大输入限制为 X（某家要求）」与「最大输出限制为 Y（某家要求）」，Host 会把超出的 `max_tokens` / `max_completion_tokens` 向下收敛到输出上限。
- **没有候选清单也能用**：`~` 别名、`openrouter/auto` 这类路由模型、以及通配规则没有固定供应商清单，直接在表格下方填 slug 即可。

## 它不做什么

- 只改写本机 DSH 发往 `openrouter.ai` 的 `POST /api/v1/chat/completions`；其它域名、其它路由原样放行。
- 只处理 body 是 JSON 字符串的请求；不代理、不转发、不重试，也不读取你的 OpenRouter 余额。
- 不替你验证 slug 是否可用：填了该模型不支持的供应商，请求会被 OpenRouter 返回 4xx。

## 安装

要求 DSH 0.2.x（在 0.2.2-rc.3 上验证），并且已经配好 OpenRouter 渠道与 API Key。

### 首选：从 npm 装

包已发布到 npm：`@creekmoon/dsh-openrouter-provider-router`。

1. 打开侧边栏的 **插件** 页面，点 **添加插件**（Add plugin）。
2. 在包名输入框填 `@creekmoon/dsh-openrouter-provider-router`，确认安装。
3. 装完重新打开设置，左侧导航出现 **供应商路由器**。

也可以让 Agent 代装：`plugin_manager` 的 `install_bundle`，`target` 直接填包名。

### 备选：从源码装（要改代码时）

```bash
git clone https://github.com/creekmoon/dsh-openrouter-provider-router.git
```

Gitee 镜像：`https://gitee.com/creekmoon/dsh-openrouter-provider-router.git`，克隆后步骤一样。在 **添加插件** 里选这个本地目录即可——本地目录是链接安装，改完代码禁用再启用就能生效。走这条路让 Agent 装时，`target` 填该目录的绝对路径。

## 用起来

打开 **设置 → 供应商路由器**，看到的是已经存下来的指定；点末位的 **新建指定**，或某条上的 **编辑**。

![指定清单](docs/screenshots/provider-router-list.png)

编辑页先确认模型，再在供应商表格里勾选。勾选顺序就是尝试顺序：第 1 家是首选，其余是回退，标签可以直接拖动调整。表格按输入价升序，超过 8 家时先折叠，点底部的「展开其余 N 家」看全部。表格上方可以选**服务层级**：标准 / 省钱 flex / 更快 priority——选 flex 或 priority 后，保存的规则会随请求带上 `service_tier`；flex 更便宜但忙时会被降优先级。

「取消 / 保存」以浮动操作条固定在内容区右下角，供应商列表再长也不用滚到底才能保存；有未保存改动时，操作条里会同时显示提示。

勾选多家且规格不一致时，层级下方会出现一行兼容提示：最大输入取已选里最小的上下文，最大输出取已选里最小的输出，并标出要求这个上限的供应商。例如「最大输入限制为 1,000,000（stepfun/fp8 要求）· 最大输出限制为 393,216（stepfun/fp8 要求）」。只选一家或各家规格一致时不显示，避免占地方。输入上限同时是可用上下文的提示；真正写进请求的是输出上限，Host 只向下收敛、不会把调用方原本更小的值调大。

![指定供应商](docs/screenshots/provider-router-editor.png)

换模型时第一项是「所有 OpenRouter 模型」（通配，覆盖全部模型），也可以搜索名称/id，或直接粘贴 OpenRouter 模型页地址。选别名模型时，编辑页会按 OpenRouter 的 `alias_target` 显示它指向的具体模型的供应商清单（别名自己没有 endpoints）。

![选择模型](docs/screenshots/provider-router-picker.png)

保存后立即生效，不需要重启 DSH。

## 界面语言

界面跟随 **设置 → 通用 → 语言** 即时切换，不用重载页面。插件自带简体中文与英文两套完整文案（`client.js` 的 `zh` / `en` 字典，键一一对应，测试会拦住只写一侧的键）。

插件清单里显示的标题与描述来自 `locale/zh.json` 与 `locale/en.json`；日语、西语等其它 DSH 内置语言回退到英文。规则文件内容、日志和报错里的 slug 保持原样，不翻译。

## 规则存在哪

`$DSH_HOME/openrouter-provider.json`，Windows 下通常是 `C:\Users\<你>\.dsh\openrouter-provider.json`；清单页底部也会显示实际路径。

```json
{
  "version": 2,
  "rules": {
    "deepseek/deepseek-v4.1-flash-1017": { "order": ["stepfun/fp8", "wafer/us"], "maxCompletionTokens": 393216 },
    "*": { "order": ["deepseek", "novita/fp8"] }
  }
}
```

- 键是模型 id，`*` 表示所有 OpenRouter 模型；单独指定的模型优先于 `*`。
- `order` 是供应商顺序，**顺序即优先级**：第 1 家是首选，后面依次回退。
- 可选 `serviceTier`：`flex` 或 `priority`；不写就是标准档。
- 可选 `maxCompletionTokens`：保存时按已选供应商的最小输出上限写入；Host 发请求时只在调用方自带的 `max_tokens` / `max_completion_tokens` 更大时下调到该值。旧规则没有这个字段时照常工作，重新保存一次即可补上。
- 别名规则会额外存一条 `target`（OpenRouter 目录里的 `alias_target`）：发请求时用它替换 `model`，所以实际发给 OpenRouter 的是具体模型，不是 `~alias`。别名指向会变，钉住时等于快照当前解析结果；要跟最新，重新保存一次即可刷新。
- 插件发请求时只带 `provider.order`，并把 `provider.allow_fallbacks` 固定为 `false` —— 名单外永不接管，名单内全部不可用时请求直接失败。
- 旧版文件（`version: 1`、用 `only`）仍可读：读进来会把 `only` 当成顺序，保存后自动升级成 `version: 2`。
- 手改这个文件也可以，不需要重启：下一次打开设置（或任何一个页面操作触发读取）就会读到最新内容。

## 不生效时先看这几条

- **默认模型是别名**：规则按请求里的 `model` 精确匹配（只忽略 `~` 前缀）。会话默认模型是 `~deepseek/deepseek-flash-latest`、而你把规则挂在具体模型上，就不会命中；保存后清单页状态行会明确提示这一点。
- **请求没走 OpenRouter**：DeepSeek 官方、Kimi 等其它渠道不受影响。
- **返回 4xx**：这个 slug 不服务该模型，回到编辑页换成表格里勾得到的供应商。
- **名单内全挂**：请求直接失败，不会偷偷换到名单外。恢复方式：回编辑页加一家供应商，或删掉这条指定回到自动路由。

装完设置里没有出现「供应商路由器」？先关掉设置重新打开；仍然是空的就整页刷新（Ctrl+R），再到 **设置 → 插件** 的插件列表看有没有同步失败，点重试。

## 怎么实现的

Host 半 `index.js` 在进程内包了一层 `globalThis.fetch`：只有命中规则的 OpenRouter 请求才会被补上 `provider.order` 与 `provider.allow_fallbacks: false`，并在规则带 `maxCompletionTokens` 时把过大的输出上限收敛到该值，其余原样放行。浏览器半 `client.js` 注册一个 `settings.section`，两半通过 DSH 的认证通道 `POST /api/openrouter-provider` 读写状态。

供应商清单来自 `GET /api/v1/models/<id>/endpoints`（缓存 60 秒），模型目录来自 `GET /api/v1/models`（缓存 10 分钟）；接口不可用时抓模型页 HTML 兜底。界面尺寸与配色沿用 DSH 官方设置页的令牌与规格。

无构建步骤，改完在插件列表里禁用再启用即可。改代码前先看 `AGENTS.md` 与 `rules/通用开发规范_rule.md`；中英两份 README 必须同一轮同步改。

```bash
node test/run.mjs              # 5 个离线检查
node test/verify-catalog.mjs   # 可选：联网核对真实接口与页面解析
```

| 检查 | 覆盖内容 |
|---|---|
| `test/verify-host.mjs` | fetch 注入、区域域名、非 OpenRouter 主机、非 JSON body、RPC 读写与落盘、卸载还原 |
| `test/audit-client.mjs` | 中英双语键全解析、字典外无中文文案、元数据双语齐全、模块 id 与包名一致、官方尺寸闸门 |
| `test/check-layout.mjs` | 564px 内容列下表格列宽与窄宽断点的可用像素 |
| `test/render-smoke.mjs` | 18 个状态下三视图不抛错，结构与文案断言 |
| `test/check-docs.mjs` | 中英双份 README 互链、截图路径、标签词与 `package.json` 关键词一致、AGENTS.md 的规则路由真实可达 |

设计稿在 `designs/provider-router-redesign/`（画布，10 块画板：清单、空态、选模型、编辑、展开、别名、窄宽、省钱档、限制提示、无清单状态）。

## 发版

改 `package.json` 的版本号，打 tag 再推：

```bash
git tag v1.1.0
git push --tags
```

`.github/workflows/publish.yml` 会跑离线检查、校验 tag 与版本一致，然后用 GitHub OIDC 可信发布把包推到 npm，仓库里不放任何 npm token。前提是该包在 npm 设置里已配好 GitHub Actions 可信发布（仓库 `creekmoon/dsh-openrouter-provider-router`、工作流 `publish.yml`）。

## 仓库标签

GitHub topics：`dsh` `deepseek-harness` `dsh-plugin` `dsh-bundle` `openrouter` `openrouter-provider` `provider-routing` `llm-routing` `settings-ui`。`package.json` 的 `keywords` 与之一致，按 DSH 插件规范检索时能搜到本仓库。

## 许可

MIT，见 [LICENSE](LICENSE)。
