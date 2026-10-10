export const SKIN = [
  { id: 'skin1', label: 'Light', hex: '#f6d7c0' }, { id: 'skin2', label: 'Light brown', hex: '#e8b48f' },
  { id: 'skin3', label: 'Medium brown', hex: '#c98a5e' }, { id: 'skin4', label: 'Brown', hex: '#9b6240' }, { id: 'skin5', label: 'Deep brown', hex: '#6b4128' },
];
export const HAIR_COLOR = [
  { id: 'hair1', label: 'Black', hex: '#1e1a18' }, { id: 'hair2', label: 'Dark brown', hex: '#4a3022' }, { id: 'hair3', label: 'Chestnut', hex: '#8a5a34' },
  { id: 'hair4', label: 'Grey', hex: '#9aa0a6' }, { id: 'hair5', label: 'Henna', hex: '#a8431f' },
];
export const HAIR_STYLE = [{ id: 'short', label: 'Short' }, { id: 'long', label: 'Long' }, { id: 'curly', label: 'Curly' }, { id: 'bun', label: 'Bun' }, { id: 'bald', label: 'None' }];
export const SHIRT = [
  { id: 'shirt1', label: 'Teal', hex: '#0f766e' }, { id: 'shirt2', label: 'Saffron', hex: '#e8a317' }, { id: 'shirt3', label: 'Orange', hex: '#f07c32' },
  { id: 'shirt4', label: 'Berry', hex: '#b0305c' }, { id: 'shirt5', label: 'Leaf green', hex: '#5a9e4b' }, { id: 'shirt6', label: 'Navy', hex: '#26436b' },
];
export interface Avatar { skin: string; hairColor: string; hairStyle: string; shirt: string }
export const DEFAULT_AVATAR: Avatar = { skin: 'skin2', hairColor: 'hair1', hairStyle: 'short', shirt: 'shirt1' };
const has = (list: { id: string }[], id: unknown) => typeof id === 'string' && list.some((x) => x.id === id);
export function validateAvatar(v: any): { ok: true; value: Avatar } | { ok: false; error: string } {
  if (!v || !has(SKIN, v.skin) || !has(HAIR_COLOR, v.hairColor) || !has(HAIR_STYLE, v.hairStyle) || !has(SHIRT, v.shirt)) return { ok: false, error: 'Invalid avatar choice.' };
  return { ok: true, value: { skin: v.skin, hairColor: v.hairColor, hairStyle: v.hairStyle, shirt: v.shirt } };
}
