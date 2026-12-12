// Liquid lens adapted from bericeone/antigravity-observer-liquid-glass (MIT).
const IDS = { svgDefs: 'lens' };
let liquidLensReady = false;
function createLiquidLensDataUrl() {
  try {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const innerFlat = 0.72;
    for (let y = 0; y < size; y++) {
      const v = (y + 0.5) / size;
      const cy = v - 0.5;
      const ay = Math.abs(cy) / 0.5;
      const ay4 = ay * ay * ay * ay;
      for (let x = 0; x < size; x++) {
        const u = (x + 0.5) / size;
        const cx = u - 0.5;
        const ax = Math.abs(cx) / 0.5;
        const dist = Math.pow(ax * ax * ax * ax + ay4, 0.25);
        let r = 128;
        let g = 128;
        if (dist > innerFlat) {
          const t = Math.min(1, (dist - innerFlat) / (1 - innerFlat));
          const bevel = t * t * (3 - 2 * t);
          const strength = bevel * 0.92;
          r = Math.max(0, Math.min(255, Math.round((0.5 - cx * strength) * 255)));
          g = Math.max(0, Math.min(255, Math.round((0.5 - cy * strength) * 255)));
        }
        const idx = (y * size + x) * 4;
        d[idx] = r;
        d[idx + 1] = g;
        d[idx + 2] = 128;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

function injectLiquidGlassDefs() {
  if (document.getElementById(IDS.svgDefs) || !document.body) return;
  const dataUrl = createLiquidLensDataUrl();
  if (!dataUrl) return;
  const wrap = document.createElement('div');
  wrap.id = IDS.svgDefs;
  wrap.setAttribute('aria-hidden', 'true');
  wrap.style.cssText =
    'position:fixed;left:-9999px;top:-9999px;width:0;height:0;overflow:hidden;pointer-events:none;';
  wrap.innerHTML = `
        <svg width="0" height="0" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
          <defs>
            <filter id="gn-liquid-lens" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
              <feImage href="${dataUrl}" xlink:href="${dataUrl}" x="0%" y="0%" width="100%" height="100%" preserveAspectRatio="none" result="lensMap" />
              <feDisplacementMap in="SourceGraphic" in2="lensMap" scale="24" xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </defs>
        </svg>
      `;
  document.body.appendChild(wrap);
  liquidLensReady = true;
}

injectLiquidGlassDefs();
