// Photography used across the app (files live in /public/images), plus a swipeable carousel.
import { useEffect, useRef, useState } from 'react';
import type { MealType } from '../domain/types';

/** focus = CSS object-position, so small square crops centre on the food */
export interface Photo { src: string; alt: string; w: number; h: number; focus?: string }
const p = (src: string, alt: string, w: number, h: number, focus?: string): Photo => ({ src: `/images/${src}`, alt, w, h, focus });
export const PHOTOS = {
  fruitPlate: p('fruit-salad-plate.jpg', 'Grapefruit, cherries, cherry tomatoes and boiled eggs beside a bowl of avocado, chicken and apple salad', 1400, 975),
  tomatoSalad: p('tomato-salad.jpg', 'Bowl of red and yellow tomato salad with lettuce and dill', 1400, 933),
  salmonPasta: p('salmon-pasta.jpg', 'Bowl of pasta salad with smoked salmon, walnuts and greens', 1400, 931, '48% 45%'),
  breakfastSpread: p('breakfast-spread.jpg', 'Breakfast table with blueberries, granola, nuts and seeds, avocado and tomato', 675, 1200, '45% 38%'),
  oatBowl: p('oat-bowl.jpg', 'Top-down bowl of oats with banana, almonds, mulberries and chia seeds', 900, 900, '45% 62%'),
  beanSalad: p('bean-salad.jpg', 'Bowl of chickpea and bean salad with lettuce and sun-dried tomatoes', 900, 900, '52% 58%'),
  scaleBerries: p('scale-berries.jpg', 'Kitchen scale with berries, surrounded by avocado, strawberries, almonds and seeds', 1400, 933, '45% 62%'),
};
export const MEAL_PHOTO: Record<MealType, Photo> = { breakfast: PHOTOS.oatBowl, lunch: PHOTOS.beanSalad, snack: PHOTOS.breakfastSpread, dinner: PHOTOS.salmonPasta };

export function PhotoThumb({ photo, size = 64, className = '' }: { photo: Photo; size?: number; className?: string }) {
  return <img className={`photo-thumb ${className}`} src={photo.src} alt="" width={size} height={size} loading="lazy" decoding="async" style={{ width: size, height: size, objectPosition: photo.focus }} />;
}

const reduced = () => typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion'));

/** Swipeable, snap-scrolling carousel. Auto-advances every 5 s unless the user interacts or prefers reduced motion. */
export function Carousel({ slides, label, aspect = '16 / 10' }: { slides: { photo: Photo; caption?: string }[]; label: string; aspect?: string }) {
  const track = useRef<HTMLDivElement>(null); const [i, setI] = useState(0); const [paused, setPaused] = useState(false);
  const goTo = (n: number) => { const t = track.current; if (!t) return; t.scrollTo({ left: n * t.clientWidth, behavior: reduced() ? 'auto' : 'smooth' }); };
  useEffect(() => {
    if (paused || reduced() || slides.length < 2) return;
    const id = window.setInterval(() => { if (!document.hidden) goTo((i + 1) % slides.length); }, 5000);
    return () => window.clearInterval(id);
  }, [i, paused, slides.length]);
  return (
    <section className="carousel glass" aria-roledescription="carousel" aria-label={label}
      onPointerDown={() => setPaused(true)} onFocus={() => setPaused(true)} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="carousel-track" ref={track} style={{ aspectRatio: aspect }} onScroll={(e) => { const t = e.currentTarget; setI(Math.round(t.scrollLeft / Math.max(1, t.clientWidth))); }}>
        {slides.map((s, n) => (
          <figure key={s.photo.src} className="carousel-slide" role="group" aria-roledescription="slide" aria-label={`${n + 1} of ${slides.length}`}>
            <img src={s.photo.src} alt={s.photo.alt} width={s.photo.w} height={s.photo.h} loading={n === 0 ? 'eager' : 'lazy'} decoding="async" />
            {s.caption && <figcaption>{s.caption}</figcaption>}
          </figure>))}
      </div>
      {slides.length > 1 && <div className="carousel-dots">{slides.map((_, n) => <button key={n} type="button" aria-label={`Show slide ${n + 1}`} aria-current={i === n ? 'true' : undefined} onClick={() => { setPaused(true); goTo(n); }}><i /></button>)}</div>}
    </section>
  );
}

/** Full-width photo banner with an optional caption over a soft scrim. */
export function PhotoBanner({ photo, height = 150, children }: { photo: Photo; height?: number; children?: React.ReactNode }) {
  return <div className="photo-banner glass" style={{ height }}><img src={photo.src} alt={photo.alt} loading="lazy" decoding="async" style={{ objectPosition: photo.focus }} />{children && <div className="photo-banner-text">{children}</div>}</div>;
}
