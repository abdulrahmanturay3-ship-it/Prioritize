import type { SearchGroundingSource } from './types';

export interface GroundingChunkLike {
  web?: {
    uri?: string | null;
    title?: string | null;
  } | null;
}

/**
 * Safely filters and deduplicates Google Search grounding chunks.
 * Only permits http: and https: URLs so unsafe schemes never reach links.
 */
export function extractSafeGroundingSources(
  chunks: ReadonlyArray<GroundingChunkLike> | undefined | null,
  maxItems = 6
): SearchGroundingSource[] {
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: SearchGroundingSource[] = [];

  for (const chunk of chunks) {
    const rawUri = chunk?.web?.uri?.trim();
    if (!rawUri) continue;
    let safeUri: string;
    try {
      const parsed = new URL(rawUri);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      safeUri = parsed.toString();
    } catch {
      continue;
    }
    if (seen.has(safeUri)) continue;
    seen.add(safeUri);

    const rawTitle = chunk?.web?.title?.trim();
    let fallbackHost = safeUri;
    try {
      fallbackHost = new URL(safeUri).hostname.replace(/^www\./, '');
    } catch {
      // Keep safeUri
    }
    sources.push({
      title: (rawTitle || fallbackHost).slice(0, 120),
      uri: safeUri,
    });
    if (sources.length >= maxItems) break;
  }

  return sources;
}

/**
 * Extracts crisp actionable task suggestions from a grounded markdown response
 * when the model lists numbered or bulleted next steps.
 */
export function extractSuggestedStepsFromText(text: string, maxSteps = 4): string[] {
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of lines) {
    const bulletMatch = rawLine.trim().match(/^(?:[-*]|\d+[.)])\s+(.+)$/);
    if (!bulletMatch) continue;
    const rawBody = bulletMatch[1].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
    const boldLead = rawBody.match(/^\*\*([^*:]{6,90})\*\*/);
    const candidate = boldLead
      ? boldLead[1]
      : (rawBody.replace(/\*\*/g, '').split(':')[0] ?? rawBody);
    const cleaned = candidate.replace(/[\s.:-]+$/, '').trim();
    if (cleaned.length < 6 || cleaned.length > 90) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= maxSteps) break;
  }

  return out;
}

/**
 * Converts normalized Float32 PCM audio (-1.0..1.0) into 16-bit little-endian PCM bytes.
 */
export function float32ToPcm16Bytes(samples: Float32Array): Uint8Array {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(i * 2, int16, true);
  }
  return new Uint8Array(buffer);
}

/**
 * Converts 16-bit little-endian PCM bytes back into normalized Float32 samples (-1.0..1.0).
 */
export function pcm16BytesToFloat32(bytes: Uint8Array): Float32Array {
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(sampleCount);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  for (let i = 0; i < sampleCount; i += 1) {
    const sample = view.getInt16(i * 2, true);
    out[i] = sample < 0 ? sample / 0x8000 : sample / 0x7fff;
  }
  return out;
}

export function isUuidString(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
