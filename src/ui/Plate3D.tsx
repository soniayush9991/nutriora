import { useEffect, useRef, useState, type ReactNode } from 'react';
import { mountPlate } from '../three/plate';

export default function Plate3D({ reduced, fallback }: { reduced: boolean; fallback: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null); const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    try { return mountPlate(ref.current, reduced); } catch { setFailed(true); }
  }, [reduced]);
  if (failed) return <>{fallback}</>;
  return <div ref={ref} style={{ position: 'absolute', inset: 0 }} aria-hidden="true" />;
}
