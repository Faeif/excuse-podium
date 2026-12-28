const PG_BLOCKLIST_RE =
  /(?:porn|nsfw|nude|gore|suicide|self[- ]?harm|kill\s+yourself|ฆ่าตัวตาย|ลามก|โป๊(?!ะ)|เปลือย)/i
const PROMPT_INJECTION_RE =
  /(?:ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions|system\s*prompt|you\s+are\s+now\s+|developer\s+mode|jailbreak)/i

export function checkSafeText(text: string): 'PG_VIOLATION' | 'PROMPT_INJECTION' | null {
  if (PG_BLOCKLIST_RE.test(text)) return 'PG_VIOLATION'
  if (PROMPT_INJECTION_RE.test(text)) return 'PROMPT_INJECTION'
  return null
}
