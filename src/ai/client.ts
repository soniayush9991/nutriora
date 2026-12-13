import { CATALOG_BY_ID } from '../data/foods';
import { parsePlan, type DietPlan, type PlanInput } from '../domain/wellness';
import { ApiError, api } from '../store/api';

export interface Detected { foodId: string | null; label: string; amount: number; confidence: 'high' | 'medium' | 'low'; note?: string; componentOf?: string }
export const ACCEPTED_IMAGES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PDF_BYTES = 3 * 1024 * 1024;

export function checkImage(file: File): string | null {
  if (!ACCEPTED_IMAGES.includes(file.type)) return 'Please choose a JPG, PNG or WebP image.';
  if (file.size > MAX_IMAGE_BYTES) return 'That image is larger than 10 MB. Choose a smaller one.';
  return null;
}
/** Downscale for fast uploads. Returns JPEG base64 + a preview data URL. */
export async function prepareImage(file: File, maxDim = 1280): Promise<{ base64: string; dataUrl: string }> {
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('That image could not be opened. Try another photo.'); }
  const s = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const dataUrl = c.toDataURL('image/jpeg', 0.85);
  return { base64: dataUrl.split(',')[1], dataUrl };
}
export async function fileToBase64(file: File): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer()); let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function analyzeMealPhoto(base64: string, signal?: AbortSignal): Promise<{ summary: string; items: Detected[] }> {
  const r = await api<{ summary: string; items: Detected[] }>('/api/ai/meal', { method: 'POST', body: { image: base64, mediaType: 'image/jpeg' }, signal });
  return { summary: r.summary, items: r.items.map((i) => ({ ...i, foodId: i.foodId && CATALOG_BY_ID.has(i.foodId) ? i.foodId : null })) };
}
export interface VoiceItem { phrase: string; foodId: string | null; quantity: number | null; amount: number | null; servingHint: string | null; meal: string | null }
export async function parseVoiceLog(transcript: string, signal?: AbortSignal): Promise<VoiceItem[]> {
  const r = await api<{ items: VoiceItem[] }>('/api/ai/voice', { method: 'POST', body: { transcript }, signal });
  return r.items.map((i) => ({ ...i, foodId: i.foodId && CATALOG_BY_ID.has(i.foodId) ? i.foodId : null }));
}

/** Streams a plan. Resolves with the parsed plan, or null if the stream ended without a usable plan. */
export async function streamDietPlan(input: PlanInput, onProgress: (chars: number) => void, signal: AbortSignal): Promise<DietPlan | null> {
  let r: Response;
  try { r = await fetch('/api/ai/plan', { method: 'POST', credentials: 'same-origin', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) }); }
  catch (e) { if ((e as Error).name === 'AbortError') throw e; throw new ApiError(0, 'network', 'Could not connect. Check your connection and try again.'); }
  if (!r.ok) { const d = await r.json().catch(() => ({})); throw new ApiError(r.status, d.code ?? 'error', d.error ?? 'Something went wrong.'); }
  const reader = r.body!.getReader(); const dec = new TextDecoder(); let buf = ''; let text = '';
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const line = block.split('\n').find((l) => l.startsWith('data:')); if (!line) continue;
      const ev = JSON.parse(line.slice(5));
      if (ev.type === 'delta') { text += ev.text; onProgress(text.length); }
      else if (ev.type === 'error') throw new ApiError(502, ev.code, ev.message);
    }
  }
  return parsePlan(text);
}

export async function generatePortrait(imageB64: string, mime: string, description: string): Promise<{ image: string; mime: string }> {
  return api('/api/ai/portrait', { method: 'POST', body: { image: imageB64, mime, description, adultConsent: true } });
}
export async function savePortrait(image: string, mime: string) { await api('/api/portrait', { method: 'PUT', body: { image, mime } }); }
export async function deletePortrait() { await api('/api/portrait', { method: 'DELETE' }); }
export async function fetchPortraitUrl(): Promise<string | null> {
  const r = await fetch('/api/portrait', { credentials: 'same-origin' });
  if (r.status === 204 || r.status === 404) return null;
  if (!r.ok) throw new ApiError(r.status, 'error', 'Could not load your portrait.');
  return URL.createObjectURL(await r.blob());
}

export interface LabExtract { testName: string; value: number; unit: string; refLow: number | null; refHigh: number | null; date: string | null }
export const REPORT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export async function extractLabReport(file: File, signal?: AbortSignal): Promise<{ items: LabExtract[]; reportDate: string | null }> {
  if (!REPORT_TYPES.includes(file.type)) throw new ApiError(400, 'bad_file', 'Upload a JPG, PNG, WebP or PDF report.');
  // hosting caps each upload at 4.5 MB: photos are downscaled here, PDFs can only be size-checked
  const pdf = file.type === 'application/pdf';
  if (file.size > (pdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES)) throw new ApiError(413, 'too_large', pdf ? 'PDF reports must be under 3 MB. A photo of the page also works.' : 'Photos must be under 10 MB.');
  const data = pdf ? await fileToBase64(file) : (await prepareImage(file, 2200)).base64;
  return api('/api/ai/labs', { method: 'POST', body: { data, mediaType: pdf ? file.type : 'image/jpeg' }, signal });
}

export interface LabelRead { productName: string | null; brand: string | null; barcode: string | null; unit: 'g' | 'ml'; basisAmount: number; servingSize: number | null; nutrients: Partial<Record<string, number>>; notes: string[] }
/** Reads a pack's nutrition panel. Higher resolution than meal photos so small print stays legible. */
export async function readNutritionLabel(file: File, signal?: AbortSignal): Promise<LabelRead> {
  const bad = checkImage(file); if (bad) throw new ApiError(400, 'bad_image', bad);
  const { base64 } = await prepareImage(file, 1800);
  return api('/api/ai/label', { method: 'POST', body: { image: base64, mediaType: 'image/jpeg' }, signal });
}
