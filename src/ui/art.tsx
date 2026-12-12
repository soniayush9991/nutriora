// Decorative illustrations (no photo assets ship with the app). Purely presentational.
export function BowlArt({ height = 170 }: { height?: number }) {
  return (
    <svg viewBox="0 0 360 190" width="100%" height={height} role="img" aria-label="Illustration of a nourishing bowl with grains, greens and tomatoes" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="bgw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f6ead3" /><stop offset="1" stopColor="#e6d3b1" /></linearGradient>
        <radialGradient id="bwl" cx=".5" cy=".3" r=".8"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#e9e4da" /></radialGradient>
        <filter id="sh" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#4b3a1c" floodOpacity=".25" /></filter>
      </defs>
      <rect width="360" height="190" fill="url(#bgw)" />
      <path d="M0 150 Q90 120 180 140 T360 130 V190 H0Z" fill="#d9c29a" opacity=".55" />
      <g filter="url(#sh)">
        <ellipse cx="185" cy="112" rx="128" ry="58" fill="url(#bwl)" />
        <ellipse cx="185" cy="98" rx="112" ry="40" fill="#efe2bd" />
        {Array.from({ length: 70 }, (_, i) => { const a = (i * 137.5) % 360, r = 18 + ((i * 29) % 78); return <ellipse key={i} cx={150 + Math.cos(a) * r * .8} cy={98 + Math.sin(a) * r * .28} rx="4" ry="1.8" fill="#fffaf0" transform={`rotate(${a} ${150 + Math.cos(a) * r * .8} ${98 + Math.sin(a) * r * .28})`} />; })}
        <g>{[[230, 86], [248, 98], [218, 102], [262, 84]].map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="13" fill="#2f7d32" /><circle cx={x - 6} cy={y - 5} r="7" fill="#4caf50" /><circle cx={x + 6} cy={y - 3} r="6" fill="#3d9a43" /></g>)}</g>
        {[[120, 90, 12], [140, 104, 10], [106, 104, 9]].map(([x, y, r], i) => <g key={i}><circle cx={x} cy={y} r={r} fill="#e04436" /><circle cx={x - r / 3} cy={y - r / 3} r={r / 3} fill="#ff8a7a" opacity=".6" /></g>)}
        <g>{[[190, 80], [204, 76], [176, 76]].map(([x, y], i) => <rect key={i} x={x} y={y} width="14" height="14" rx="3" fill="#f7f1e3" stroke="#e6dcc4" />)}</g>
        <path d="M262 108 q18 -4 26 6 q-14 8 -26 -6z" fill="#7cb342" />
        <ellipse cx="292" cy="100" rx="16" ry="11" fill="#a5c86b" /><ellipse cx="292" cy="100" rx="9" ry="6" fill="#e9f1c9" />
      </g>
      <g opacity=".9"><path d="M330 30 c-20 10 -24 30 -10 44 c10 -14 14 -30 10 -44z" fill="#6aa84f" /><path d="M300 12 c-6 18 2 32 18 36 c0 -16 -6 -30 -18 -36z" fill="#8bc34a" /></g>
    </svg>
  );
}
