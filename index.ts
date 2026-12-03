import https from 'node:https';
import { randomUUID } from 'node:crypto';
import { createAssistantMessageEventStream, getCurrentSystemPrompt, getCurrentTools } from '@earendil-works/pi-ai';
import type { AssistantMessage } from '@earendil-works/pi-ai';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

const api = 'gigachat-native';
const baseUrl = 'https://api.giga.chat/v1';
const ids = ['GigaChat-3-Lightning', 'GigaChat-3-Pro', 'GigaChat-3-Ultra'];
// Published context windows: https://developers.sber.ru/docs/ru/gigachat/models/gigachat-2-pro
const contextWindows: Record<string, number> = Object.fromEntries(ids.map(id => [id, 128_000]));
const text = (content) => typeof content === 'string' ? content : content.map(part => {
  if (part.type === 'image') throw new Error('GigaChat: images are not supported by this extension');
  return part.type === 'text' ? part.text : '';
}).join('');

function post(url, body, headers, signal) {
  return new Promise<any>((resolve, reject) => {
    const req = https.request(url, {
      method: 'POST', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(90_000)]) : AbortSignal.timeout(90_000),
      rejectUnauthorized: process.env.GIGACHAT_INSECURE_TLS !== '1',
      headers: { Accept: 'application/json', 'Content-Length': Buffer.byteLength(body), ...headers },
    }, async response => {
      try {
        resolve({ status: response.statusCode, headers: response.headers,
          json: async () => { const chunks = []; for await (const chunk of response) chunks.push(chunk); return JSON.parse(Buffer.concat(chunks).toString('utf8')); },
          discard: () => response.resume() });
      } catch (error) { reject(error); }
    });
    req.on('error', reject);
    req.end(body);
  });
}

export default function (pi: ExtensionAPI) {
  let cached: { token: string; expiry: number } | undefined;
  async function token(signal, key) {
    if (cached && Date.now() < cached.expiry - 60_000) return cached.token;
    if (!key) throw new Error('Set GIGACHAT_TOKEN to the GigaChat authorization key');
    const response = await post('https://ngw.devices.sberbank.ru:9443/api/v2/oauth',
      new URLSearchParams({ scope: process.env.GIGACHAT_SCOPE || 'GIGACHAT_API_PERS' }).toString(),
      { 'Content-Type': 'application/x-www-form-urlencoded', RqUID: randomUUID(), Authorization: `Basic ${key}` }, signal);
    if (response.status !== 200) { response.discard(); throw new Error(`GigaChat OAuth HTTP ${response.status}`); }
    const data = await response.json();
    if (typeof data.access_token !== 'string' || !data.access_token) throw new Error('GigaChat OAuth returned no token');
    const expiry = Number(data.expires_at);
    cached = { token: data.access_token, expiry: expiry > 0 ? (expiry < 1e12 ? expiry * 1000 : expiry) : Date.now() + 1_800_000 };
    return cached.token;
  }
  pi.registerProvider('gigachat', {
    baseUrl, api, apiKey: '$GIGACHAT_TOKEN',
    models: ids.map(id => ({ id, name: id, input: ['text'], reasoning: false, contextWindow: contextWindows[id] ?? 8192, maxTokens: 4096,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } })),
    streamSimple(model, context, options) {
      const stream = createAssistantMessageEventStream();
      const output: AssistantMessage = { role: 'assistant', api, provider: model.provider, model: model.id, timestamp: Date.now(), content: [], stopReason: 'stop',
        usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } } };
      void (async () => {
        try {
          const messages: any[] = [];
          const system = getCurrentSystemPrompt(context.messages);
          if (system) messages.push({ role: 'system', content: system });
          const tools = getCurrentTools(context.messages) ?? [];
          const nameToWire = name => 'Pi' + Buffer.from(name).toString('hex').replace(/[0-9a-f]/g, c => String.fromCharCode(65 + parseInt(c, 16)));
          for (const msg of context.messages) {
            if (msg.role === 'user') messages.push({ role: 'user', content: text(msg.content) });
            if (msg.role === 'assistant') {
              if (msg.stopReason === 'error' || msg.stopReason === 'aborted') continue;
              const call = msg.content.find(block => block.type === 'toolCall');
              messages.push({ role: 'assistant', content: text(msg.content), ...(call && {
                function_call: { name: nameToWire(call.name), arguments: call.arguments },
                ...(call.id.startsWith('giga:') && { functions_state_id: call.id.slice(5) }),
              }) });
            }
            if (msg.role === 'toolResult') messages.push({ role: 'function', name: nameToWire(msg.toolName), content: JSON.stringify({ result: text(msg.content), isError: msg.isError }) });
          }
          const payload = { model: model.id, messages, stream: false, max_tokens: options?.maxTokens ?? model.maxTokens,
            ...(tools.length && { function_call: 'auto', functions: tools.map(tool => ({ name: nameToWire(tool.name), description: tool.description, parameters: tool.parameters })) }) };
          const replacement = await options?.onPayload?.(payload, model);
          const body = JSON.stringify(replacement ?? payload);
          const send = async () => post(`${baseUrl}/chat/completions`, body, { 'Content-Type': 'application/json', Authorization: `Bearer ${await token(options?.signal, options?.apiKey ?? process.env.GIGACHAT_TOKEN)}` }, options?.signal);
          let response = await send();
          if (response.status === 401) { response.discard(); cached = undefined; response = await send(); }
          const headers = Object.fromEntries(Object.entries(response.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v)]));
          await options?.onResponse?.({ status: response.status, headers }, model);
          if (response.status !== 200) {
            let detail = '';
            try { detail = JSON.stringify(await response.json()); } catch { response.discard(); }
            throw new Error(`GigaChat chat HTTP ${response.status}: ${detail || 'empty or invalid response'}`);
          }
          const data = await response.json();
          await options?.onProviderStreamEvent?.(data, model);
          const choice = data.choices?.[0];
          if (!choice?.message || ['error', 'blacklist'].includes(choice.finish_reason)) throw new Error(`GigaChat returned ${choice?.finish_reason ?? 'no message'}`);
          const { content, function_call: call, functions_state_id: state } = choice.message;
          const tool = call && tools.find(item => nameToWire(item.name) === call.name);
          if (call && !tool) throw new Error('GigaChat requested an unknown tool');
          const arguments_ = call && (typeof call.arguments === 'string' ? JSON.parse(call.arguments) : call.arguments);
          if (call && (!arguments_ || typeof arguments_ !== 'object' || Array.isArray(arguments_))) throw new Error('GigaChat returned invalid tool arguments');
          output.usage.cacheRead = data.usage?.precached_prompt_tokens ?? 0;
          output.usage.input = Math.max(0, (data.usage?.prompt_tokens ?? 0) - output.usage.cacheRead);
          output.usage.output = data.usage?.completion_tokens ?? 0;
          output.usage.totalTokens = output.usage.input + output.usage.cacheRead + output.usage.output;
          output.responseModel = data.model;
          stream.push({ type: 'start', partial: output });
          if (content) {
            const contentIndex = output.content.push({ type: 'text', text: '' }) - 1;
            stream.push({ type: 'text_start', contentIndex, partial: output });
            output.content[contentIndex] = { type: 'text', text: content };
            stream.push({ type: 'text_delta', contentIndex, delta: content, partial: output });
            stream.push({ type: 'text_end', contentIndex, content, partial: output });
          }
          if (tool) {
            const id = state ? `giga:${state}` : randomUUID();
            const contentIndex = output.content.push({ type: 'toolCall', id, name: tool.name, arguments: {} }) - 1;
            stream.push({ type: 'toolcall_start', contentIndex, partial: output });
            const toolCall = { type: 'toolCall' as const, id, name: tool.name, arguments: arguments_ };
            output.content[contentIndex] = toolCall;
            stream.push({ type: 'toolcall_end', contentIndex, toolCall, partial: output });
          }
          output.stopReason = tool ? 'toolUse' : choice.finish_reason === 'length' ? 'length' : 'stop';
          stream.push({ type: 'done', reason: output.stopReason, message: output });
        } catch (error) {
          output.stopReason = options?.signal?.aborted ? 'aborted' : 'error';
          output.errorMessage = error instanceof Error ? error.message : 'GigaChat request failed';
          stream.push({ type: 'error', reason: output.stopReason, error: output });
        } finally { stream.end(); }
      })();
      return stream;
    },
  });
}
