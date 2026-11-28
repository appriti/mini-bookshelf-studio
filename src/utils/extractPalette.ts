function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function saturation(rgb: [number, number, number]): number {
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  return max === 0 ? 0 : (max - min) / max;
}

/**
 * Extracts 4 visually distinct color swatches from a cover image URL or Data URL
 * using an offscreen 32x32 canvas. Returns null if CORS or image load fails.
 */
export function extractPaletteFromImageUrl(
  imageUrl: string
): Promise<[string, string, string, string] | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!imageUrl.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, 32, 32);
        const { data } = ctx.getImageData(0, 0, 32, 32);

        const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();

        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // Quantize into 24-step RGB buckets
          const qr = Math.round(r / 24) * 24;
          const qg = Math.round(g / 24) * 24;
          const qb = Math.round(b / 24) * 24;
          const key = `${qr},${qg},${qb}`;
          const existing = buckets.get(key);
          if (existing) {
            existing.r += r;
            existing.g += g;
            existing.b += b;
            existing.count += 1;
          } else {
            buckets.set(key, { r, g, b, count: 1 });
          }
        }

        const ranked = Array.from(buckets.values())
          .map((bucket) => {
            const rgb: [number, number, number] = [
              bucket.r / bucket.count,
              bucket.g / bucket.count,
              bucket.b / bucket.count,
            ];
            // Weight richness slightly so vibrant cover tones outrank pure white margins
            const score = bucket.count * (1 + saturation(rgb) * 1.4);
            return { rgb, score };
          })
          .sort((a, b) => b.score - a.score);

        const chosen: [number, number, number][] = [];
        for (const candidate of ranked) {
          if (chosen.every((prev) => colorDistance(prev, candidate.rgb) > 46)) {
            chosen.push(candidate.rgb);
            if (chosen.length === 4) break;
          }
        }

        for (const candidate of ranked) {
          if (chosen.length >= 4) break;
          if (!chosen.includes(candidate.rgb)) {
            chosen.push(candidate.rgb);
          }
        }

        const fallbacks: [number, number, number][] = [
          [44, 66, 63],
          [184, 93, 59],
          [232, 216, 190],
          [94, 114, 97],
        ];
        while (chosen.length < 4) {
          chosen.push(fallbacks[chosen.length]);
        }

        resolve([
          toHex(...chosen[0]),
          toHex(...chosen[1]),
          toHex(...chosen[2]),
          toHex(...chosen[3]),
        ]);
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}
