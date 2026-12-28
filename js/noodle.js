// Noodle, a hognose snake who says the instructions. Hognoses have an upturned nose, and play dead when things go wrong.
(function (root) {
  const COIL = 'M134 122 C150 146 20 152 20 116 C20 88 116 88 116 112 C116 130 54 128 56 100 C58 78 92 86 92 58 L92 46';
  const SVG = `<svg viewBox="0 0 160 152" aria-hidden="true"><g class="flop">
    <path d="${COIL}" fill="none" stroke="#16131c" stroke-width="31" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${COIL}" fill="none" stroke="#e0b878" stroke-width="25" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${COIL}" fill="none" stroke="#8a5a34" stroke-width="15" stroke-dasharray="13 15" stroke-dashoffset="-14" class="back"/>
    <path d="${COIL}" fill="none" stroke="#fbeccd" stroke-width="15" stroke-dasharray="3 7" class="belly"/>
    <g class="head">
      <path class="tongue" d="M131 47 h13 l7 -5 M144 47 l7 5" fill="none" stroke="#d3132b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="jaw" d="M84 46 C98 62 120 58 130 48 Z" fill="#fbeccd" stroke="#16131c" stroke-width="3" stroke-linejoin="round"/>
      <path d="M74 44 C70 20 92 10 110 16 C120 19 126 24 133 22 C141 20 141 30 137 38 C133 47 124 50 112 50 C96 52 78 56 74 44 Z" fill="#e0b878" stroke="#16131c" stroke-width="3" stroke-linejoin="round"/>
      <path d="M80 42 C86 36 92 34 98 34 L112 20 L104 17 C92 18 78 26 80 42 Z" fill="#8a5a34"/>
      <g class="eye"><circle cx="110" cy="30" r="7" fill="#fff" stroke="#16131c" stroke-width="2.5"/><circle cx="112" cy="31" r="3.4" fill="#16131c"/></g>
      <path class="out" d="M104 24 l12 12 M116 24 l-12 12" stroke="#16131c" stroke-width="4" stroke-linecap="round"/>
      <circle cx="132" cy="29" r="1.8" fill="#16131c"/>
    </g></g></svg>`;
  root.Noodle = { SVG };
})(typeof globalThis !== 'undefined' ? globalThis : window);
