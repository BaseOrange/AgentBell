/**
 * Map a DSH request's model/provider identity to a stable AgentBell brand key.
 * Keys match the offline SVG registry in apps/mobile/src/brands.ts. Model
 * wins over provider because gateways such as opencodego route many brands;
 * the provider is only a fallback for neutral or unavailable model ids.
 */
export function brandFromModel(provider: unknown, model: unknown): string | null {
  return matchBrand(modelText(model), MODEL_BRANDS) ?? matchBrand(providerText(provider), PROVIDER_BRANDS);
}

function scalarText(value: unknown): string {
  if (typeof value === 'string') return value.trim().toLowerCase();
  if (value && typeof value === 'object') {
    const record = value as { id?: unknown; model?: unknown; provider?: unknown; name?: unknown };
    if (typeof record.id === 'string') return record.id.trim().toLowerCase();
    if (typeof record.model === 'string') return record.model.trim().toLowerCase();
    if (typeof record.provider === 'string') return record.provider.trim().toLowerCase();
    if (typeof record.name === 'string') return record.name.trim().toLowerCase();
  }
  return '';
}

function modelText(value: unknown): string {
  return scalarText(value).slice(0, 200);
}

function providerText(value: unknown): string {
  return scalarText(value).slice(0, 200);
}

function matchBrand(text: string, rules: ReadonlyArray<readonly [RegExp, string]>): string | null {
  if (!text) return null;
  for (const [pattern, brand] of rules) {
    if (pattern.test(text)) return brand;
  }
  return null;
}

// Order matters: routing products before their parent brand.
const MODEL_BRANDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/claude[-_ ]?code/, 'claude-code'],
  [/claude|anthropic/, 'claude'],
  [/codex/, 'codex'],
  [/(?:^|[^a-z0-9])(?:gpt|chatgpt|openai)(?:$|[^a-z0-9])|openai\/|(?:^|[^a-z0-9])o[1-9](?:$|[^a-z0-9])/, 'openai'],
  [/deepseek/, 'deepseek'],
  [/kimi|moonshot/, 'kimi'],
  [/glm|chatglm|zhipu/, 'zhipu'],
  [/minimax|abab\d/, 'minimax'],
  [/grok/, 'grok'],
  [/gemini|gemma/, 'gemini'],
  [/qwen|qwq|qvq|tongyi/, 'qwen'],
  [/doubao|skylark/, 'doubao'],
  [/hunyuan/, 'hunyuan'],
  [/wenxin|ernie/, 'wenxin'],
  [/(?:^|[^a-z0-9])spark(?:$|[^a-z0-9])/, 'spark'],
  [/baichuan/, 'baichuan'],
  [/(?:^|[^a-z0-9])yi(?:[-_/]|$)/, 'yi'],
  [/sensenova/, 'sensenova'],
  [/stepfun|(?:^|[^a-z0-9])step[-_]?\d/, 'stepfun'],
  [/longcat/, 'longcat'],
  [/internlm/, 'internlm'],
  [/siliconcloud|siliconflow/, 'siliconcloud'],
  [/ollama/, 'ollama'],
  [/mistral|mixtral|codestral|pixtral|magistral/, 'mistral'],
  [/cohere|command-r/, 'cohere'],
  [/perplexity|(?:^|[^a-z0-9])sonar(?:$|[^a-z0-9])/, 'perplexity'],
  [/copilot/, 'copilot'],
  [/(?:^|[^a-z0-9])cursor(?:$|[^a-z0-9])/, 'cursor'],
  [/windsurf|codeium/, 'windsurf'],
  [/(?:^|[^a-z0-9])trae(?:$|[^a-z0-9])/, 'trae'],
  [/opencode|open[-_ ]code/, 'opencode'],
  [/qoder/, 'qoder'],
  [/work[-_ ]?buddy/, 'workbuddy'],
  [/manus/, 'manus'],
  [/(?:^|[^a-z0-9])cline(?:$|[^a-z0-9])/, 'cline'],
  [/roocode|roo[-_ ]code/, 'roocode'],
  [/antigravity/, 'antigravity'],
  [/(?:^|[^a-z0-9])kiro(?:$|[^a-z0-9])/, 'kiro'],
  [/junie/, 'junie'],
  [/(?:^|[^a-z0-9])devin(?:$|[^a-z0-9])/, 'devin'],
  [/(?:^|[^a-z0-9])amp(?:$|[^a-z0-9])/, 'amp'],
];

const PROVIDER_BRANDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/deepseek/, 'deepseek'],
  [/moonshot|kimi/, 'kimi'],
  [/zhipu|bigmodel|(?:^|[^a-z0-9])zai(?:$|[^a-z0-9])|glm/, 'zhipu'],
  [/minimax/, 'minimax'],
  [/anthropic|claude/, 'claude'],
  [/openai|azure/, 'openai'],
  [/(?:^|[^a-z0-9])xai(?:$|[^a-z0-9])|grok/, 'grok'],
  [/google|gemini|vertex/, 'gemini'],
  [/qwen|dashscope|alibaba|aliyun|bailian/, 'qwen'],
  [/doubao|volc|byteplus|bytedance|(?:^|[^a-z0-9])ark(?:$|[^a-z0-9])/, 'doubao'],
  [/tencent|hunyuan/, 'hunyuan'],
  [/baidu|wenxin|qianfan/, 'wenxin'],
  [/iflytek|xfyun|spark/, 'spark'],
  [/baichuan/, 'baichuan'],
  [/(?:^|[^a-z0-9])yi(?:$|[^a-z0-9])/, 'yi'],
  [/sensenova/, 'sensenova'],
  [/stepfun/, 'stepfun'],
  [/longcat|meituan/, 'longcat'],
  [/internlm/, 'internlm'],
  [/siliconcloud|siliconflow/, 'siliconcloud'],
  [/ollama/, 'ollama'],
  [/mistral/, 'mistral'],
  [/cohere/, 'cohere'],
  [/perplexity/, 'perplexity'],
  [/copilot/, 'copilot'],
  [/cursor/, 'cursor'],
  [/windsurf|codeium/, 'windsurf'],
  [/(?:^|[^a-z0-9])trae(?:$|[^a-z0-9])/, 'trae'],
  [/opencode/, 'opencode'],
  [/qoder/, 'qoder'],
  [/work[-_ ]?buddy/, 'workbuddy'],
  [/manus/, 'manus'],
  [/cline/, 'cline'],
  [/roocode|roo[-_ ]code/, 'roocode'],
  [/antigravity/, 'antigravity'],
  [/kiro/, 'kiro'],
  [/junie/, 'junie'],
  [/devin/, 'devin'],
];
