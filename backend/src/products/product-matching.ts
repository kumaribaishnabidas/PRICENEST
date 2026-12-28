export interface MatchVariant {
  gtin?: string | null;
  mpn?: string | null;
  attributes?: unknown;
}

export interface MatchProduct {
  id: string;
  name: string;
  brand?: string | null;
  category?: string | null;
  variants: MatchVariant[];
}

export interface ProductMatchCandidate {
  productId: string;
  name: string;
  brand: string | null;
  score: number;
  evidence: string[];
}

function normalize(value?: string | null): string {
  return (value ?? '').normalize('NFKC').trim().toLocaleLowerCase('en-US')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ');
}

function normalizedIdentifier(value?: string | null): string {
  return (value ?? '').replace(/[^a-z0-9]/gi, '').toLocaleLowerCase('en-US');
}

function normalizedAttributeValue(value: unknown): string | null {
  if (typeof value === 'string') return normalize(value);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return String(value);
  return null;
}

function matchingAttributeCount(left?: unknown, right?: unknown): number {
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object' || Array.isArray(left) || Array.isArray(right)) return 0;
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const rightAttributes = new Map(
    Object.entries(rightRecord).map(([key, value]) => [normalize(key), normalizedAttributeValue(value)]),
  );
  let matches = 0;
  for (const [key, value] of Object.entries(leftRecord)) {
    const normalizedKey = normalize(key);
    const leftValue = normalizedAttributeValue(value);
    if (normalizedKey && leftValue !== null && rightAttributes.get(normalizedKey) === leftValue) {
      matches += 1;
    }
  }
  return matches;
}

export function findProductMatchCandidates(
  source: MatchProduct,
  candidates: MatchProduct[],
): ProductMatchCandidate[] {
  const sourceName = normalize(source.name);
  const sourceBrand = normalize(source.brand);
  const sourceCategory = normalize(source.category);

  return candidates
    .filter((candidate) => candidate.id !== source.id)
    .map((candidate) => {
      let score = 0;
      const evidence: string[] = [];
      const candidateName = normalize(candidate.name);
      const candidateBrand = normalize(candidate.brand);
      const candidateCategory = normalize(candidate.category);

      for (const left of source.variants) {
        for (const right of candidate.variants) {
          const leftGtin = normalizedIdentifier(left.gtin);
          const rightGtin = normalizedIdentifier(right.gtin);
          if (leftGtin && rightGtin && leftGtin === rightGtin) {
            score = Math.max(score, 100);
            evidence.push('Exact GTIN match');
          }
          const leftMpn = normalizedIdentifier(left.mpn);
          const rightMpn = normalizedIdentifier(right.mpn);
          if (leftMpn && rightMpn && leftMpn === rightMpn && sourceBrand && sourceBrand === candidateBrand) {
            score = Math.max(score, 90);
            evidence.push('Exact MPN and brand match');
          }
          if (sourceBrand && sourceBrand === candidateBrand && matchingAttributeCount(left.attributes, right.attributes) >= 2) {
            score = Math.max(score, 70);
            evidence.push('Two or more matching variant attributes and brand');
          }
        }
      }

      if (sourceName && sourceName === candidateName && sourceBrand && sourceBrand === candidateBrand) {
        score = Math.max(score, sourceCategory && sourceCategory === candidateCategory ? 80 : 75);
        evidence.push('Normalized product name and brand match');
      }

      return {
        productId: candidate.id,
        name: candidate.name,
        brand: candidate.brand ?? null,
        score,
        evidence: [...new Set(evidence)],
      };
    })
    .filter((candidate) => candidate.score >= 70)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, 20);
}
