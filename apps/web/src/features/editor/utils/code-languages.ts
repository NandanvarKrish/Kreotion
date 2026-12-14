export interface CodeLanguageOption {
  value: string;
  label: string;
}

export const CODE_BLOCK_LANGUAGES: readonly CodeLanguageOption[] = [
  { value: 'plaintext', label: 'Plain text' },
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'java', label: 'Java' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'json', label: 'JSON' },
  { value: 'sql', label: 'SQL' },
  { value: 'bash', label: 'Bash' },
  { value: 'rust', label: 'Rust' },
  { value: 'go', label: 'Go' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'yaml', label: 'YAML' },
];

const LANGUAGE_ALIASES: Record<string, string> = {
  py: 'python',
  python3: 'python',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  'c++': 'cpp',
  cxx: 'cpp',
  cc: 'cpp',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  md: 'markdown',
  yml: 'yaml',
  xml: 'html',
  plain: 'plaintext',
  text: 'plaintext',
  txt: 'plaintext',
};

const KNOWN_LANGUAGE_SET = new Set(CODE_BLOCK_LANGUAGES.map((l) => l.value));

export function resolveCodeLanguageValue(raw: unknown): {
  selectValue: string;
  isFallback: boolean;
} {
  const rawStr = typeof raw === 'string' ? raw.trim() : '';
  if (!rawStr) {
    return { selectValue: 'plaintext', isFallback: false };
  }
  const lower = rawStr.toLowerCase();
  const mapped = LANGUAGE_ALIASES[lower] ?? lower;
  if (KNOWN_LANGUAGE_SET.has(mapped)) {
    return { selectValue: mapped, isFallback: false };
  }
  return { selectValue: rawStr, isFallback: true };
}
