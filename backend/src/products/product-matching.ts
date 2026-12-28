export interface MatchVariant {
  gtin?: string | null;
  mpn?: string | null;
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
