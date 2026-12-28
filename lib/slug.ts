export function toSlug(input: string, fallback = 'item'): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return base || fallback
}

export function uniqueSlug(input: string, fallback = 'item'): string {
  const base = toSlug(input, fallback)
  const suffix = Math.random().toString(36).slice(2, 6)
  return `${base}-${suffix}`
}

export function parseBulkCategories(raw: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const part of raw.split(/[\n,]+/)) {
    const clean = part.trim().replace(/\s+/g, ' ').slice(0, 60)
    if (!clean) continue
    const key = clean.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(clean)
  }
  return result
}
