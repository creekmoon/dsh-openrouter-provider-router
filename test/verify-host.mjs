/**
 * Out-of-process verification for the OpenRouter provider plugin Host half.
 * Stubs fetch and the Cordis context, then asserts rewrite/route/persistence behavior.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'

const pluginDir = fileURLToPath(new URL('..', import.meta.url))
const home = join(tmpdir(), 'dsh-openrouter-provider-router-test-home')
const model = 'deepseek/deepseek-v4.1-flash-1017'

rmSync(home, { recursive: true, force: true })
mkdirSync(home, { recursive: true })
process.env.DSH_HOME = home
/* 故意留成 v1 形态：读盘时应把 only 迁移成 order，并忽略 allowFallbacks */
writeFileSync(join(home, 'openrouter-provider-router.json'), JSON.stringify({
  version: 1,
  rules: { [model]: { only: ['stepfun/fp8'], allowFallbacks: false } },
}))

const failures = []
function check(name, condition, detail) {
  if (condition) console.log('PASS ' + name)
  else { failures.push(name + (detail ? ' :: ' + detail : '')); console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')) }
}

const calls = []
const jsonResponse = (payload) => new Response(JSON.stringify(payload), {
  status: 200,
  headers: { 'content-type': 'application/json' },
})
const stubFetch = async (input, init) => {
  const url = String(input)
  calls.push({ url, init })
  /* 目录接口：别名条目带 alias_target，指向具体模型 */
  if (url.endsWith('/api/v1/models')) {
    return jsonResponse({
      data: [{
        id: '~deepseek/deepseek-flash-latest',
        name: 'DeepSeek Flash Latest',
        alias_target: { name: 'DeepSeek V4.1 Flash 1017', slug: 'deepseek/deepseek-v4.1-flash-1017' },
      }],
    })
  }
  /* 别名自身的 endpoints 是空的，具体模型才有候选 */
  if (url.includes('/~deepseek/deepseek-flash-latest/endpoints')) {
    return jsonResponse({ data: { id: '~deepseek/deepseek-flash-latest', endpoints: [] } })
  }
  /* 模型页：只带 stats.p50_throughput，用来核对吞吐量合流 */
  if (!url.includes('/endpoints') && url.includes('/deepseek/deepseek-v4.1-flash-1017')) {
    const pageRows = [
      { provider_slug: 'streamlake/fp8', provider_name: 'StreamLake', quantization: 'fp8', context_length: 1024000, max_completion_tokens: 384000, pricing: { prompt: '0.000000075', completion: '0.0000003' }, status: 0, stats: { p50_throughput: 133 } },
      { provider_slug: 'particle-ai/us/flex', provider_name: 'Particle AI', quantization: 'unknown', context_length: 1024000, max_completion_tokens: 384000, pricing: { prompt: '0.00000003', completion: '0.000000275' }, status: 0, stats: { p50_throughput: 96 } },
    ]
    const payload = JSON.stringify({ state: { data: pageRows } })
    return new Response(`<script>self.__next_f.push([1,${JSON.stringify(payload)}])</script>`, {
      status: 200,
      headers: { 'content-type': 'text/html' },
    })
  }
  if (url.includes('/deepseek/deepseek-v4.1-flash-1017/endpoints')) {
    return jsonResponse({
      data: {
        id: 'deepseek/deepseek-v4.1-flash-1017',
        endpoints: [
          {
            tag: 'streamlake/fp8',
            provider_name: 'StreamLake',
            quantization: 'fp8',
            context_length: 1024000,
            max_completion_tokens: 384000,
            pricing: { prompt: '0.000000075', completion: '0.0000003' },
            status: 0,
            uptime_last_30m: 100,
          },
          {
            tag: 'particle-ai/us/flex',
            provider_name: 'Particle AI',
            service_tier: 'flex',
            quantization: 'unknown',
            context_length: 1024000,
            pricing: { prompt: '0.00000003', completion: '0.000000275' },
            status: 0,
            uptime_last_30m: 100,
          },
        ],
      },
    })
  }
  return jsonResponse({})
}
globalThis.fetch = stubFetch

let registered
const effects = []
const ctx = {
  logger: { warn: (message) => console.log('WARN ' + message), debug: (message) => console.log('DBG ' + message) },
  effect(factory, label) { const dispose = factory(); effects.push({ label, dispose }); return dispose },
  connection: {
    fetch: {
      register(route) { registered = route; return async () => { registered = undefined } },
    },
  },
  get(key) {
    if (key === 'agentDefaultModel') {
      return { currentSelection: () => ({ provider: 'openrouter', model }) }
    }
    return undefined
  },
}

const { apply } = await import(pathToFileURL(join(pluginDir, 'index.js')).href)
apply(ctx)

check('fetch patched after apply', globalThis.fetch !== stubFetch)
check('effect count is two', effects.length === 2, String(effects.length))
check('rpc route registered at /api/openrouter-provider-router', registered?.path === '/api/openrouter-provider-router', registered?.path)
check('rpc route accepts POST only', JSON.stringify(registered?.methods) === '["POST"]')
check('rpc route buffers body', registered?.requestBody === 'buffered')

function bodyOf(call) {
  try { return JSON.parse(call.init.body) } catch { return undefined }
}

// 1. matching model gets provider routing
calls.length = 0
await globalThis.fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ model, messages: [{ role: 'user', content: 'hi' }], reasoning_effort: 'max' }),
})
const rewritten = bodyOf(calls[0])
check('request still reaches the original fetch', calls.length === 1)
check('provider.order injected', JSON.stringify(rewritten?.provider?.order) === '["stepfun/fp8"]', JSON.stringify(rewritten?.provider))
check('provider.only no longer sent', rewritten?.provider?.only === undefined, JSON.stringify(rewritten?.provider))
check('allow_fallbacks fixed to false', rewritten?.provider?.allow_fallbacks === false)
check('unrelated fields preserved', rewritten?.reasoning_effort === 'max' && Array.isArray(rewritten?.messages))

// 2. region endpoint counts too
calls.length = 0
await globalThis.fetch('https://us.openrouter.ai/api/v1/chat/completions', {
  method: 'POST', body: JSON.stringify({ model }),
})
check('regional openrouter host matched', bodyOf(calls[0])?.provider?.order?.[0] === 'stepfun/fp8')

// 3. other models untouched
calls.length = 0
await globalThis.fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST', body: JSON.stringify({ model: 'google/gemini-9', temperature: 0.2 }),
})
check('unmatched model untouched', bodyOf(calls[0])?.provider === undefined, JSON.stringify(bodyOf(calls[0])))

// 4. other hosts untouched
calls.length = 0
await globalThis.fetch('https://api.deepseek.com/chat/completions', {
  method: 'POST', body: JSON.stringify({ model }),
})
check('non-openrouter host untouched', bodyOf(calls[0])?.provider === undefined)

// 5. non-JSON bodies untouched
calls.length = 0
await globalThis.fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', body: 'not json' })
check('unparsable body passed through unchanged', calls[0]?.init.body === 'not json')

// 6. RPC: state
async function rpc(method, payload) {
  const request = new Request('http://localhost/api/openrouter-provider-router', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: 'r1', method: 'openrouter-provider-router', payload: { method, payload } }),
  })
  const response = await registered.fetch(request)
  return await response.json()
}

const stateReply = await rpc('state', {})
check('rpc state ok', stateReply?.result?.ok === true, JSON.stringify(stateReply).slice(0, 200))
check('rpc state reports default model', stateReply?.result?.value?.defaultSelection?.model === model)
check('rpc state reports the stored rule', stateReply?.result?.value?.rules?.[model]?.order?.[0] === 'stepfun/fp8', JSON.stringify(stateReply?.result?.value?.rules))

// 7. RPC: save then rewrite follows the new rule
const saveReply = await rpc('save', { scope: 'model', model: 'deepseek/deepseek-r1', order: ['deepinfra/fp8', 'novita/fp8'], serviceTier: 'flex', maxCompletionTokens: 131072 })
check('rpc save ok', saveReply?.result?.ok === true, JSON.stringify(saveReply).slice(0, 300))
const disk = JSON.parse(readFileSync(join(home, 'openrouter-provider-router.json'), 'utf8'))
check('save writes the v2 envelope', disk?.version === 2, JSON.stringify(disk).slice(0, 120))
check('save persisted the ordered list', JSON.stringify(disk?.rules?.['deepseek/deepseek-r1']?.order) === '["deepinfra/fp8","novita/fp8"]', JSON.stringify(disk))
check('save persisted the service tier', disk?.rules?.['deepseek/deepseek-r1']?.serviceTier === 'flex', JSON.stringify(disk))
check('save persisted the output ceiling', disk?.rules?.['deepseek/deepseek-r1']?.maxCompletionTokens === 131072, JSON.stringify(disk))
check('save drops allowFallbacks', disk?.rules?.['deepseek/deepseek-r1']?.allowFallbacks === undefined)
calls.length = 0
await globalThis.fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST', body: JSON.stringify({ model: 'deepseek/deepseek-r1', max_tokens: 943718, max_completion_tokens: 500000 }),
})
check('new rule applies immediately', JSON.stringify(bodyOf(calls[0])?.provider) === '{"order":["deepinfra/fp8","novita/fp8"],"allow_fallbacks":false}', JSON.stringify(bodyOf(calls[0])?.provider))
check('service tier rides along on the request', bodyOf(calls[0])?.service_tier === 'flex', JSON.stringify(bodyOf(calls[0])))
check('request max_tokens is clamped to the output ceiling', bodyOf(calls[0])?.max_tokens === 131072, String(bodyOf(calls[0])?.max_tokens))
check('request max_completion_tokens is clamped too', bodyOf(calls[0])?.max_completion_tokens === 131072, String(bodyOf(calls[0])?.max_completion_tokens))
calls.length = 0
await globalThis.fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST', body: JSON.stringify({ model: 'deepseek/deepseek-r1', max_tokens: 64000 }),
})
check('a lower max_tokens is left alone', bodyOf(calls[0])?.max_tokens === 64000, String(bodyOf(calls[0])?.max_tokens))

const resaveReply = await rpc('save', { scope: 'model', model: 'deepseek/deepseek-r1', order: ['deepinfra/fp8', 'novita/fp8'], serviceTier: 'flex' })
check('resave without a ceiling keeps the previous one', resaveReply?.result?.value?.rules?.['deepseek/deepseek-r1']?.maxCompletionTokens === 131072, JSON.stringify(resaveReply?.result?.value?.rules))
const changedReply = await rpc('save', { scope: 'model', model: 'deepseek/deepseek-r1', order: ['novita/fp8'], serviceTier: 'flex' })
check('changing the order drops the stale ceiling', changedReply?.result?.value?.rules?.['deepseek/deepseek-r1']?.maxCompletionTokens === undefined, JSON.stringify(changedReply?.result?.value?.rules))

// 8. RPC: invalid input rejected
const badReply = await rpc('save', { scope: 'model', model: 'not a model', order: ['x'] })
check('rpc rejects a bad model id', badReply?.result?.ok === false, JSON.stringify(badReply).slice(0, 200))
const emptyReply = await rpc('save', { scope: 'model', model, order: [] })
check('rpc rejects an empty selection', emptyReply?.result?.ok === false)

// 9. RPC: providers (network stubbed to an empty endpoint list)
const providersReply = await rpc('providers', { input: 'deepseek/deepseek-v4.1-flash-1017' })
check('rpc providers ok', providersReply?.result?.ok === true, JSON.stringify(providersReply).slice(0, 200))
check('rpc providers returns the catalog shape', Array.isArray(providersReply?.result?.value?.providers))
check('接口缺吞吐量时用模型页的实测值补齐', providersReply?.result?.value?.providers?.[0]?.throughputLast30m === 133, JSON.stringify(providersReply?.result?.value?.providers?.[0]))
check('吞吐量按供应商 slug 逐行对应', providersReply?.result?.value?.providers?.[1]?.throughputLast30m === 96, JSON.stringify(providersReply?.result?.value?.providers?.[1]))

// 9b. alias: its own endpoints are empty, so the catalog's alias_target is used
const aliasReply = await rpc('providers', { input: '~deepseek/deepseek-flash-latest' })
check('alias catalog resolves to the concrete model', aliasReply?.result?.value?.providers?.length === 2, JSON.stringify(aliasReply?.result?.value).slice(0, 300))
check('alias target is reported to the client', aliasReply?.result?.value?.aliasTarget === 'deepseek/deepseek-v4.1-flash-1017')
check('alias target provider keeps its tag', aliasReply?.result?.value?.providers?.[0]?.tag === 'streamlake/fp8')
check('flex tier is reported on the row', (aliasReply?.result?.value?.providers ?? []).some((row) => row.tag === 'particle-ai/us/flex' && row.serviceTier === 'flex'))
check('default tier rows carry an empty tier', (aliasReply?.result?.value?.providers ?? []).find((row) => row.tag === 'streamlake/fp8')?.serviceTier === '')

// 10. RPC: clear removes the rule
const clearReply = await rpc('clear', { scope: 'model', model: 'deepseek/deepseek-r1' })
check('rpc clear ok', clearReply?.result?.ok === true)
const afterClear = JSON.parse(readFileSync(join(home, 'openrouter-provider-router.json'), 'utf8'))
check('clear persisted', afterClear?.rules?.['deepseek/deepseek-r1'] === undefined, JSON.stringify(afterClear))

// 10b. DSH-style `~` prefix: saving works and the wire model without `~` still matches
const tildeReply = await rpc('save', { scope: 'model', model: '~deepseek/deepseek-flash-latest', order: ['deepseek'] })
check('rpc accepts a `~`-prefixed model id', tildeReply?.result?.ok === true, JSON.stringify(tildeReply).slice(0, 300))
calls.length = 0
await globalThis.fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST', body: JSON.stringify({ model: 'deepseek/deepseek-flash-latest' }),
})
check('`~` key matches the stripped wire model', JSON.stringify(bodyOf(calls[0])?.provider) === '{"order":["deepseek"],"allow_fallbacks":false}', JSON.stringify(bodyOf(calls[0])?.provider))
calls.length = 0
await globalThis.fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST', body: JSON.stringify({ model: '~deepseek/deepseek-flash-latest' }),
})
check('`~` key matches the `~` wire model', bodyOf(calls[0])?.provider?.order?.[0] === 'deepseek')

// 10b. alias rule keeps the resolved target and rewrites the outgoing model
const aliasSave = await rpc('save', { scope: 'model', model: '~deepseek/deepseek-flash-latest', order: ['wafer/us'], target: 'deepseek/deepseek-v4.1-flash-1017' })
check('alias rule saves its target', aliasSave?.result?.value?.rules?.['~deepseek/deepseek-flash-latest']?.target === 'deepseek/deepseek-v4.1-flash-1017', JSON.stringify(aliasSave?.result?.value?.rules))
calls.length = 0
await globalThis.fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST', body: JSON.stringify({ model: '~deepseek/deepseek-flash-latest' }),
})
check('alias request is sent as the resolved model', bodyOf(calls[0])?.model === 'deepseek/deepseek-v4.1-flash-1017', String(bodyOf(calls[0])?.model))
check('alias request keeps the order', bodyOf(calls[0])?.provider?.order?.[0] === 'wafer/us', JSON.stringify(bodyOf(calls[0])?.provider))

// 10c. path-traversal model ids are refused
const traversalReply = await rpc('save', { scope: 'model', model: 'deepseek/..', order: ['deepseek'] })
check('rpc refuses a traversal model id', traversalReply?.result?.ok === false)

// 10d. manual file edits are picked up by the next RPC, no restart needed
writeFileSync(join(home, 'openrouter-provider-router.json'), JSON.stringify({
  version: 2,
  rules: { 'deepseek/deepseek-r2': { order: ['novita/fp8'] } },
}))
const refreshed = await rpc('state', {})
check('manual file edit is picked up without restart', refreshed?.result?.value?.rules?.['deepseek/deepseek-r2']?.order?.[0] === 'novita/fp8', JSON.stringify(refreshed?.result?.value?.rules))
calls.length = 0
await globalThis.fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST', body: JSON.stringify({ model: 'deepseek/deepseek-r2' }),
})
check('reloaded rule applies to the next request', bodyOf(calls[0])?.provider?.order?.[0] === 'novita/fp8', JSON.stringify(bodyOf(calls[0])?.provider))

// 11. dispose restores fetch
await effects[1].dispose?.()
await effects[0].dispose?.()
check('dispose restored the original fetch', globalThis.fetch === stubFetch)

console.log(failures.length === 0 ? '\nALL CHECKS PASSED' : `\n${failures.length} CHECK(S) FAILED`)
process.exitCode = failures.length === 0 ? 0 : 1
