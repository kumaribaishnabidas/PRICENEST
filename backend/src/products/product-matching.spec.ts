import { findProductMatchCandidates } from './product-matching';

describe('findProductMatchCandidates', () => {
  const source = {
    id: 'source',
    name: 'Wireless Headphones X',
    brand: 'Acme Audio',
    category: 'Audio',
    variants: [{ gtin: '12345678', mpn: 'AA-X1' }],
  };

  it('ranks an exact GTIN match highest', () => {
    const result = findProductMatchCandidates(source, [{
      id: 'candidate',
      name: 'Different title',
      brand: 'Other',
      variants: [{ gtin: '12345678' }],
    }]);
    expect(result[0]).toMatchObject({ productId: 'candidate', score: 100, evidence: ['Exact GTIN match'] });
  });

  it('matches normalized MPN with the same brand', () => {
    const result = findProductMatchCandidates(source, [{
      id: 'candidate',
      name: 'Another title',
      brand: 'ACME AUDIO',
      variants: [{ mpn: 'aa x1' }],
    }]);
    expect(result[0]).toMatchObject({ score: 90, evidence: ['Exact MPN and brand match'] });
  });

  it('uses normalized name and brand as weaker evidence', () => {
    const result = findProductMatchCandidates(source, [{
      id: 'candidate',
      name: 'Wireless-Headphones X',
      brand: 'Acme Audio',
      category: 'Audio',
      variants: [],
    }]);
    expect(result[0]).toMatchObject({ score: 80 });
  });

  it('matches two or more normalized variant attributes with the same brand', () => {
    const result = findProductMatchCandidates({
      ...source,
      variants: [{ attributes: { Color: 'Midnight Blue', Storage: '256 GB', wireless: true } }],
    }, [{
      id: 'candidate',
      name: 'Different title',
      brand: 'ACME AUDIO',
      variants: [{ attributes: { color: 'midnight-blue', storage: '256 gb', wireless: true } }],
    }]);
    expect(result[0]).toMatchObject({
      productId: 'candidate',
      score: 70,
      evidence: ['Two or more matching variant attributes and brand'],
    });
  });

  it('does not match on one attribute or mismatched brands', () => {
    const sourceWithAttributes = {
      ...source,
      variants: [{ attributes: { color: 'Blue', storage: '256 GB' } }],
    };
    expect(findProductMatchCandidates(sourceWithAttributes, [{
      id: 'one-attribute',
      name: 'Different title',
      brand: source.brand,
      variants: [{ attributes: { color: 'Blue', storage: '128 GB' } }],
    }])).toEqual([]);
    expect(findProductMatchCandidates(sourceWithAttributes, [{
      id: 'different-brand',
      name: 'Different title',
      brand: 'Other',
      variants: [{ attributes: { color: 'Blue', storage: '256 GB' } }],
    }])).toEqual([]);
  });

  it('does not suggest matches based on name alone', () => {
    expect(findProductMatchCandidates(source, [{
      id: 'candidate',
      name: source.name,
      brand: 'Different Brand',
      variants: [],
    }])).toEqual([]);
  });

  it('excludes the source and sorts by score', () => {
    const result = findProductMatchCandidates(source, [
      source,
      { id: 'weak', name: source.name, brand: source.brand, variants: [] },
      { id: 'strong', name: 'Other', brand: 'Other', variants: [{ gtin: '12345678' }] },
    ]);
    expect(result.map((item) => item.productId)).toEqual(['strong', 'weak']);
  });
});
