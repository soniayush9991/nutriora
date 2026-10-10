import { useEffect, useState } from 'react';

export interface Route { path: string; params: URLSearchParams }
const read = (): Route => {
  const h = window.location.hash.replace(/^#/, '') || '/';
  const [path, q] = h.split('?');
  return { path: path || '/', params: new URLSearchParams(q ?? '') };
};
export function useRoute(): Route {
  const [r, setR] = useState(read);
  useEffect(() => { const on = () => { setR(read()); window.scrollTo(0, 0); }; window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  return r;
}
export const go = (to: string) => { window.location.hash = '#' + to; };
export const back = (fallback = '/') => { if (window.history.length > 1) window.history.back(); else go(fallback); };
