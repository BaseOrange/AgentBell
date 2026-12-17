/**
 * Offline agent / model brand registry. Keys match `SessionView.agent` (DSH's
 * reducer now emits the model brand; older rows use `dsh`), label and logo
 * stay on the phone — no network request is needed to draw a row.
 */
export interface BrandDef {
  key: string;
  label: string;
  /** Extra spellings accepted from other connectors (normalized before lookup). */
  aliases?: readonly string[];
}

export const BRAND_DEFS: readonly BrandDef[] = [
  { key: 'deepseek', label: 'DeepSeek', aliases: ['dsh'] },
  { key: 'kimi', label: 'Kimi', aliases: ['moonshot'] },
  { key: 'zhipu', label: 'GLM', aliases: ['glm', 'chatglm', 'zhipuai'] },
  { key: 'minimax', label: 'MiniMax', aliases: ['abab'] },
  { key: 'claude', label: 'Claude', aliases: ['anthropic'] },
  { key: 'claude-code', label: 'Claude Code', aliases: ['claudecode'] },
  { key: 'openai', label: 'OpenAI', aliases: ['gpt', 'chatgpt'] },
  { key: 'codex', label: 'Codex' },
  { key: 'grok', label: 'Grok', aliases: ['xai', 'xai-grok'] },
  { key: 'gemini', label: 'Gemini', aliases: ['googlegemini', 'geminicli'] },
  { key: 'opencode', label: 'OpenCode', aliases: ['opencodego'] },
  { key: 'qoder', label: 'Qoder' },
  { key: 'workbuddy', label: 'WorkBuddy' },
  { key: 'qwen', label: 'Qwen', aliases: ['tongyi', 'qwq', 'qvq'] },
  { key: 'doubao', label: '豆包', aliases: ['skylark'] },
  { key: 'mistral', label: 'Mistral' },
  { key: 'cohere', label: 'Cohere' },
  { key: 'copilot', label: 'Copilot', aliases: ['githubcopilot'] },
  { key: 'cursor', label: 'Cursor' },
  { key: 'windsurf', label: 'Windsurf', aliases: ['codeium'] },
  { key: 'trae', label: 'Trae' },
  { key: 'hunyuan', label: '混元', aliases: ['tencent'] },
  { key: 'wenxin', label: '文心', aliases: ['ernie', 'yiyan'] },
  { key: 'spark', label: '星火', aliases: ['iflytek', 'xfyun'] },
  { key: 'baichuan', label: '百川' },
  { key: 'yi', label: 'Yi', aliases: ['zeroone', '01ai'] },
  { key: 'sensenova', label: 'SenseNova', aliases: ['sense', 'ririxin'] },
  { key: 'stepfun', label: 'StepFun', aliases: ['step'] },
  { key: 'longcat', label: 'LongCat' },
  { key: 'internlm', label: 'InternLM', aliases: ['shusheng', 'puyu'] },
  { key: 'siliconcloud', label: 'SiliconCloud', aliases: ['siliconflow'] },
  { key: 'ollama', label: 'Ollama' },
  { key: 'perplexity', label: 'Perplexity' },
  { key: 'manus', label: 'Manus' },
  { key: 'cline', label: 'Cline' },
  { key: 'roocode', label: 'Roo Code', aliases: ['roo'] },
  { key: 'antigravity', label: 'Antigravity' },
  { key: 'kiro', label: 'Kiro' },
  { key: 'junie', label: 'Junie' },
  { key: 'devin', label: 'Devin' },
  { key: 'amp', label: 'Amp' },
];

/** Brand keys for which an SVG ships in `src/assets/brands/`. */
export const BRAND_KEYS: readonly string[] = BRAND_DEFS.map((brand) => brand.key);

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const BRAND_BY_KEY = new Map<string, BrandDef>();
const BRAND_PREFIXES: Array<{ prefix: string; brand: BrandDef }> = [];
for (const brand of BRAND_DEFS) {
  const names = [brand.key, brand.label, ...(brand.aliases ?? [])];
  for (const name of names) {
    const normalized = normalizeKey(name);
    BRAND_BY_KEY.set(normalized, brand);
    // Model ids often carry a suffix (`deepseek-v4`, `claude-sonnet`); only
    // prefixes of four or more characters take part, so short keys stay exact.
    if (normalized.length >= 4) BRAND_PREFIXES.push({ prefix: normalized, brand });
  }
}
BRAND_PREFIXES.sort((a, b) => b.prefix.length - a.prefix.length);

/** Known brand for a session, or null when the agent has no bundled logo yet. */
export function brandFor(agent: string | null | undefined): BrandDef | null {
  if (!agent) return null;
  const normalized = normalizeKey(agent);
  const exact = BRAND_BY_KEY.get(normalized);
  if (exact) return exact;
  return BRAND_PREFIXES.find(({ prefix }) => normalized.startsWith(prefix))?.brand ?? null;
}

/** Plain-text fallback used beside a custom/unknown connector's initial mark. */
export function agentLabel(agent: string | null | undefined): string {
  const known = brandFor(agent);
  if (known) return known.label;
  const cleaned = (agent ?? '').trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!cleaned) return 'Agent';
  return Array.from(cleaned).slice(0, 18).join('');
}

/** One or two glyphs for the fallback monogram of an unknown agent. */
export function agentInitial(agent: string | null | undefined): string {
  const label = agentLabel(agent);
  const words = label.split(' ').filter(Boolean);
  if (words.length > 1) return (Array.from(words[0]!)[0]! + Array.from(words[1]!)[0]!).toUpperCase();
  return (Array.from(words[0] ?? 'A')[0] ?? 'A').toUpperCase();
}
