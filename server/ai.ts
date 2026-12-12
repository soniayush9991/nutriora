// AI provider calls. No automatic retries: a failed request stops and returns a safe, specific message.
import { CATALOG, CATALOG_BY_ID } from '../src/data/foods.ts';
import { hasMedicalDisclosure, type PlanInput } from '../src/domain/wellness.ts';
import { HttpError } from './http.ts';

export interface AiConfig { anthropicKey?: string; anthropicBase: string; openaiKey?: string; openaiBase: string; model: string; imageModel: string }

export function mapUpstream(status: number, body: any): HttpError {
  const type = String(body?.error?.type ?? ''); const msg = String(body?.error?.message ?? '');
  if (status === 402 || /credit|billing|balance|quota/i.test(`${type} ${msg}`)) return new HttpError(402, 'ai_credits', 'AI processing is paused because the AI service has no credits available. Nothing was saved. Please try again later.');
  if (status === 429) return new HttpError(429, 'ai_busy', 'The AI service is busy right now. We did not retry automatically — please wait a moment and try again.');
  if (status === 401 || status === 403) return new HttpError(502, 'ai_access_denied', 'The AI service denied access. We did not retry or switch to another service.');
  if (status === 400 && /image|media/i.test(msg)) return new HttpError(422, 'bad_image', 'The AI service could not use that image. Try a clearer JPG, PNG or WebP photo.');
  return new HttpError(502, 'ai_error', 'The AI service returned an error. Nothing was saved.');
}
export function extractJson(text: string): any {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new HttpError(502, 'ai_unreadable', 'The AI answer could not be read. Nothing was saved — please try again.');
  try { return JSON.parse(text.slice(a, b + 1)); } catch { throw new HttpError(502, 'ai_unreadable', 'The AI answer could not be read. Nothing was saved — please try again.'); }
}
async function call(cfg: AiConfig, body: object, signal?: AbortSignal): Promise<Response> {
  if (!cfg.anthropicKey) throw new HttpError(503, 'ai_not_configured', 'AI features are not configured on this server (no ANTHROPIC_API_KEY).');
  let r: Response;
  try {
    r = await fetch(`${cfg.anthropicBase}/v1/messages`, { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-api-key': cfg.anthropicKey, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: cfg.model, ...body }) });
  } catch { throw new HttpError(502, 'ai_unreachable', 'Could not reach the AI service. Nothing was saved.'); }
  return r;
}
async function complete(cfg: AiConfig, system: string, content: unknown[], maxTokens: number): Promise<string> {
  const r = await call(cfg, { max_tokens: maxTokens, system, messages: [{ role: 'user', content }] });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw mapUpstream(r.status, j);
  if (j.stop_reason === 'refusal') throw new HttpError(422, 'ai_refused', 'The AI declined to process this. Nothing was saved.');
  return (j.content ?? []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('');
}

const catalogList = () => CATALOG.map((f) => `${f.id}: ${f.name} [${f.unit}]`).join('\n');
const confidence = (c: unknown) => (c === 'high' || c === 'medium' ? c : 'low');

export async function analyzeMeal(cfg: AiConfig, image: string, mediaType: string) {
  const system = `You identify foods in a meal photo for a nutrition diary. Reply with ONLY JSON:
{"summary": string, "items": [{"foodId": string|null, "label": string, "amount": number, "confidence": "high"|"medium"|"low", "note": string, "componentOf": string|null}]}
Rules:
- foodId MUST be an id from the catalogue below, or null if nothing fits (then describe it in label). Never invent ids.
- For mixed dishes use the dish id if one exists; otherwise list likely components with componentOf set to the dish name.
- amount = estimated edible portion in grams (or ml for foods marked [ml]). These are estimates from the image only.
- Use "low" confidence when the dish, recipe or portion is unclear. If the image has no food, return an empty items array.
- Never output nutrition values.
CATALOGUE:\n${catalogList()}`;
  const text = await complete(cfg, system, [
    { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
    { type: 'text', text: 'Identify the foods and estimate portions. JSON only.' }], 1500);
  const j = extractJson(text);
  const items = (Array.isArray(j.items) ? j.items : []).slice(0, 20).map((it: any) => ({
    foodId: typeof it.foodId === 'string' && CATALOG_BY_ID.has(it.foodId) ? it.foodId : null,
    label: String(it.label ?? 'Unknown food').slice(0, 80),
    amount: Math.max(1, Math.min(3000, Number(it.amount) || 100)),
    confidence: confidence(it.confidence), note: it.note ? String(it.note).slice(0, 160) : undefined,
    componentOf: it.componentOf ? String(it.componentOf).slice(0, 60) : undefined,
  }));
  return { summary: String(j.summary ?? '').slice(0, 300), items };
}

export async function parseVoice(cfg: AiConfig, transcript: string) {
  const system = `You turn a spoken food log into structured items. Reply with ONLY JSON:
{"items": [{"phrase": string, "foodId": string|null, "quantity": number|null, "servingHint": string|null, "amount": number|null, "meal": "breakfast"|"lunch"|"dinner"|"snack"|null}]}
Rules:
- foodId MUST come from the catalogue below, or null when there is no clear match. NEVER guess a match.
- quantity = how many servings the speaker said (e.g. "two rotis" → 2). amount = grams/ml ONLY if the speaker stated a weight/volume.
- If the speaker gave no portion, quantity and amount MUST be null. Do not assume portions.
- servingHint = the unit word spoken (katori, cup, piece, glass...), else null. meal only if explicitly mentioned.
- Never output nutrition values.
CATALOGUE:\n${catalogList()}`;
  const text = await complete(cfg, system, [{ type: 'text', text: `Transcript: """${transcript.slice(0, 2000)}"""` }], 1200);
  const j = extractJson(text);
  const meals = ['breakfast', 'lunch', 'dinner', 'snack'];
  const posNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 10000 ? v : null);
  return (Array.isArray(j.items) ? j.items : []).slice(0, 20).map((it: any) => ({
    phrase: String(it.phrase ?? '').slice(0, 100),
    foodId: typeof it.foodId === 'string' && CATALOG_BY_ID.has(it.foodId) ? it.foodId : null,
    quantity: posNum(it.quantity), amount: posNum(it.amount),
    servingHint: it.servingHint ? String(it.servingHint).slice(0, 30) : null, meal: meals.includes(it.meal) ? it.meal : null,
  }));
}

export const PLAN_SYSTEM = `You draft a ONE-DAY example menu for a healthy ADULT in India, as general nutrition information only.
Reply with ONLY JSON:
{"summary": string, "meals": [{"meal": "Breakfast"|"Lunch"|"Snack"|"Dinner", "items": [{"food": string, "quantity": string, "kcal": number, "protein": number, "carbs": number, "fat": number}]}], "totals": {"kcal": number, "protein": number, "carbs": number, "fat": number}, "notes": [string], "clinicianReview": boolean}
Safety rules (strict):
- Respect the dietary preference (Jain = no meat, fish, eggs, root vegetables, onion, garlic) and NEVER include any listed allergen.
- Use familiar Indian foods with practical household quantities. All numbers are approximate estimates.
- Do NOT recommend supplements, medicines, therapeutic or disease-specific diets, fasting protocols, or extreme calorie levels. Do not interpret lab results. Do not promise weight loss or any physical outcome.
- If medical conditions are disclosed, set clinicianReview true and include a note advising review by a doctor or registered dietitian before changing diet. Do not tailor treatment to the condition.
- Keep it to at most 4 meals and 5 items per meal. No text outside the JSON.`;

export function planPrompt(i: PlanInput): string {
  const med = hasMedicalDisclosure(i.conditions);
  return `Dietary preference: ${i.diet}\nGoal: ${i.goal}\nAllergies: ${i.allergies || 'none stated'}\nMedical conditions (disclosed): ${med ? i.conditions : 'none stated'}\nLifestyle: ${i.lifestyle || 'not stated'}\n${i.includeContext && i.context ? `Recent nutrition context (from the user's own diary): ${i.context}\n` : ''}Draft the one-day menu now.`;
}

/** Streams plan text. Calls onDelta for each text chunk. Throws HttpError on failure. */
export async function streamPlan(cfg: AiConfig, input: PlanInput, onDelta: (t: string) => void, signal: AbortSignal): Promise<void> {
  const r = await call(cfg, { max_tokens: 2500, stream: true, system: PLAN_SYSTEM, messages: [{ role: 'user', content: planPrompt(input) }] }, signal);
  if (!r.ok) throw mapUpstream(r.status, await r.json().catch(() => ({})));
  const reader = r.body!.getReader(); const dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const line = block.split('\n').find((l) => l.startsWith('data:')); if (!line) continue;
      let ev: any; try { ev = JSON.parse(line.slice(5)); } catch { continue; }
      if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') onDelta(ev.delta.text);
      else if (ev.type === 'error') throw mapUpstream(ev.error?.type === 'overloaded_error' ? 429 : 500, ev);
      else if (ev.type === 'message_delta' && ev.delta?.stop_reason === 'refusal') throw new HttpError(422, 'ai_refused', 'The AI declined to process this. Nothing was saved.');
    }
  }
}

export async function editPortrait(cfg: AiConfig, image: Buffer, mime: string, description: string): Promise<{ image: string; mime: string }> {
  if (!cfg.openaiKey) throw new HttpError(503, 'ai_not_configured', 'Portrait creation is not configured on this server (no OPENAI_API_KEY for image editing).');
  const prompt = `Create a realistic, illustrative portrait of the same adult person in the photo. Keep their identity, age, face shape and skin tone unchanged and natural. Style requested by the user: "${description}". Show them looking well-rested and energetic in a natural setting. Do not alter their apparent age or skin tone, do not add text, and do not depict medical or body-transformation claims.`;
  const form = new FormData();
  form.set('model', cfg.imageModel); form.set('prompt', prompt); form.set('size', '1024x1024');
  form.set('image', new Blob([new Uint8Array(image)], { type: mime }), `source.${mime.split('/')[1]}`);
  let r: Response;
  try { r = await fetch(`${cfg.openaiBase}/v1/images/edits`, { method: 'POST', headers: { authorization: `Bearer ${cfg.openaiKey}` }, body: form }); }
  catch { throw new HttpError(502, 'ai_unreachable', 'Could not reach the image service. Nothing was saved.'); }
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (/safety|moderation|policy/i.test(JSON.stringify(j))) throw new HttpError(422, 'ai_refused', 'The image service declined this photo or description. Nothing was saved.');
    throw mapUpstream(r.status, j);
  }
  const b64 = j.data?.[0]?.b64_json;
  if (typeof b64 !== 'string') throw new HttpError(502, 'ai_error', 'The image service returned no picture. Nothing was saved.');
  return { image: b64, mime: 'image/png' };
}

export interface LabExtract { testName: string; value: number; unit: string; refLow: number | null; refHigh: number | null; date: string | null }
/** Reads a lab report (image or PDF) and returns rows exactly as printed. No interpretation, flags or advice. */
export async function extractLabs(cfg: AiConfig, data: string, mediaType: string): Promise<{ items: LabExtract[]; reportDate: string | null }> {
  const system = `You transcribe laboratory report values for a personal health record. Reply with ONLY JSON:
{"reportDate": "YYYY-MM-DD"|null, "items": [{"testName": string, "value": number, "unit": string, "refLow": number|null, "refHigh": number|null, "date": "YYYY-MM-DD"|null}]}
Rules:
- Copy test names, numeric results, units and reference ranges exactly as printed. Do not convert units.
- Only include rows with a numeric result. Skip text-only results, headers and comments.
- If a reference range is "< X" use refLow null, refHigh X; if "> X" use refLow X, refHigh null; if none printed, both null.
- Never interpret, flag, judge or advise. Never guess values you cannot read; leave them out instead.
- If the document is not a lab report, return an empty items array.`;
  const block = mediaType === 'application/pdf'
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
    : { type: 'image', source: { type: 'base64', media_type: mediaType, data } };
  const text = await complete(cfg, system, [block, { type: 'text', text: 'Transcribe the numeric results. JSON only.' }], 2500);
  const j = extractJson(text);
  const isDate = (d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  const fin = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const items = (Array.isArray(j.items) ? j.items : []).slice(0, 40).flatMap((it: any) => {
    const value = fin(it.value); const testName = String(it.testName ?? '').trim().slice(0, 80); const unit = String(it.unit ?? '').trim().slice(0, 20);
    if (value === null || !testName) return [];
    return [{ testName, value, unit, refLow: fin(it.refLow), refHigh: fin(it.refHigh), date: isDate(it.date) ? it.date : null }];
  });
  return { items, reportDate: isDate(j.reportDate) ? j.reportDate : null };
}
