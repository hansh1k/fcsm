import * as THREE from 'three';

/**
 * Generates a subtle brushed-metal bump/roughness texture procedurally.
 */
export function createBrushedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      const shade = 112 + Math.floor(Math.sin(y * 0.45) * 18 + Math.random() * 24);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, 256, 1 + (y % 3 === 0 ? 1 : 0));
    }
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const len = 18 + Math.random() * 90;
      const alpha = 0.06 + Math.random() * 0.1;
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(255,255,255,${alpha})`
          : `rgba(20,16,14,${alpha})`;
      ctx.fillRect(x, y, len, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the right-half striped shield panel texture matching the reference video:
 * diagonal black-and-white zebra strip on the inner column, followed by solid obsidian black,
 * pearl white, and deep crimson edge bars.
 */
export function createRightStripesTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Column 1 (0..42%): Diagonal black-and-white stripes
    const diagEnd = Math.floor(w * 0.42);
    const blackEnd = Math.floor(w * 0.59);
    const whiteEnd = Math.floor(w * 0.77);

    ctx.fillStyle = '#0e0e10';
    ctx.fillRect(0, 0, diagEnd, h);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, diagEnd, h);
    ctx.clip();

    const stripeGrad = ctx.createLinearGradient(0, 0, diagEnd, h);
    stripeGrad.addColorStop(0, '#f3f1ed');
    stripeGrad.addColorStop(0.5, '#ffffff');
    stripeGrad.addColorStop(1, '#dedad4');
    ctx.fillStyle = stripeGrad;

    const pitch = 112;
    const thickness = 52;
    for (let offset = -h; offset < w + h; offset += pitch) {
      ctx.beginPath();
      ctx.moveTo(0, offset);
      ctx.lineTo(diagEnd, offset - diagEnd * 0.92);
      ctx.lineTo(diagEnd, offset - diagEnd * 0.92 + thickness);
      ctx.lineTo(0, offset + thickness);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Column 2 (42..59%): Solid satin obsidian black bar
    const blackGrad = ctx.createLinearGradient(diagEnd, 0, blackEnd, 0);
    blackGrad.addColorStop(0, '#0a0a0c');
    blackGrad.addColorStop(0.5, '#19191d');
    blackGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = blackGrad;
    ctx.fillRect(diagEnd, 0, blackEnd - diagEnd, h);

    // Column 3 (59..77%): Crisp brushed silver-white bar
    const whiteGrad = ctx.createLinearGradient(blackEnd, 0, whiteEnd, 0);
    whiteGrad.addColorStop(0, '#d8d5d0');
    whiteGrad.addColorStop(0.45, '#f8f6f3');
    whiteGrad.addColorStop(1, '#cfcbc5');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(blackEnd, 0, whiteEnd - blackEnd, h);

    // Column 4 (77..100%): Deep crimson red outer bar
    const redGrad = ctx.createLinearGradient(whiteEnd, 0, w, 0);
    redGrad.addColorStop(0, '#8f161b');
    redGrad.addColorStop(0.45, '#be1e26');
    redGrad.addColorStop(1, '#6f1115');
    ctx.fillStyle = redGrad;
    ctx.fillRect(whiteEnd, 0, w - whiteEnd, h);

    // Subtle hairline recessed seam shadows between stripes
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(diagEnd - 3, 0, 6, h);
    ctx.fillRect(blackEnd - 2, 0, 4, h);
    ctx.fillRect(whiteEnd - 2, 0, 4, h);

    // Subtle top-to-bottom glossy shading
    const vignette = ctx.createLinearGradient(0, 0, 0, h);
    vignette.addColorStop(0, 'rgba(255,255,255,0.08)');
    vignette.addColorStop(0.5, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an embossed brushed-gold heraldic ribbon texture for «МАЗЫР».
 */
export function createRibbonTexture(text: string): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rich sculpted gold gradient across the ribbon
    const base = ctx.createLinearGradient(0, 0, w, h * 0.7);
    base.addColorStop(0, '#966b22');
    base.addColorStop(0.18, '#d4a43f');
    base.addColorStop(0.45, '#f2cf6c');
    base.addColorStop(0.68, '#d8a63c');
    base.addColorStop(1, '#855c1c');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // Horizontal brushed metal grain
    for (let y = 0; y < h; y += 2) {
      const a = 0.03 + Math.random() * 0.04;
      ctx.fillStyle = y % 4 === 0 ? `rgba(255,244,200,${a})` : `rgba(40,25,6,${a})`;
      ctx.fillRect(0, y, w, 1);
    }

    // Top & bottom beveled gold rim borders
    ctx.fillStyle = 'rgba(255, 242, 194, 0.72)';
    ctx.fillRect(0, 10, w, 8);
    ctx.fillStyle = 'rgba(72, 46, 12, 0.68)';
    ctx.fillRect(0, h - 18, w, 10);

    // Subtle inset double lines
    ctx.strokeStyle = 'rgba(84, 54, 14, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 24, w - 36, h - 48);

    // Embossed bronze-gold serif/display lettering «МАЗЫР»
    ctx.font = '700 132px "Oswald", "Georgia", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Bright bevel highlight below-right
    ctx.fillStyle = 'rgba(255, 240, 178, 0.75)';
    ctx.fillText(text, w / 2 + 3, h / 2 + 7);

    // Deep engraved dark bronze letter body
    const textGrad = ctx.createLinearGradient(0, 56, 0, 198);
    textGrad.addColorStop(0, '#3e2908');
    textGrad.addColorStop(0.5, '#5c3c0e');
    textGrad.addColorStop(1, '#2a1a04');
    ctx.fillStyle = textGrad;
    ctx.fillText(text, w / 2, h / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp alpha-cutout metallic gold Cyrillic character texture
 * for individual staggered 3D drop-in letters («ФК СЛАВІЯ»).
 */
export function createGoldLetterTexture(char: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.font = '700 202px "Oswald", "Georgia", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Dark sculpted bronze outer stroke for crisp bevel edge
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#6c4912';
    ctx.strokeText(char, size / 2, size / 2 + 8);

    // Forged gold metallic fill
    const grad = ctx.createLinearGradient(0, 32, 0, 224);
    grad.addColorStop(0, '#fff2ba');
    grad.addColorStop(0.32, '#f5ce5b');
    grad.addColorStop(0.65, '#d49d2d');
    grad.addColorStop(1, '#9c6c18');
    ctx.fillStyle = grad;
    ctx.fillText(char, size / 2, size / 2 + 8);

    // Specular inner rim highlight
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 250, 220, 0.72)';
    ctx.strokeText(char, size / 2, size / 2 + 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a detailed procedural eagle feather texture:
 * obsidian-black plumage with diagonal barb lines and burnished gold tips.
 */
export function createFeatherTexture(goldTipRatio = 0.34): THREE.CanvasTexture {
  const w = 128;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Base feather gradient (dark obsidian root -> bronze-gold mid -> luminous gold tip)
    const grad = ctx.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, '#0d0c0d');
    grad.addColorStop(Math.max(0.1, 1 - goldTipRatio - 0.25), '#171514');
    grad.addColorStop(Math.max(0.2, 1 - goldTipRatio), '#6f4e1a');
    grad.addColorStop(Math.max(0.3, 1 - goldTipRatio * 0.45), '#d4a138');
    grad.addColorStop(1, '#f7d877');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Diagonal fine feather barbs radiating from central rachis
    ctx.lineWidth = 1.6;
    for (let y = 12; y < h - 12; y += 6) {
      const tipFactor = 1 - y / h;
      const isGoldZone = tipFactor > 1 - goldTipRatio;
      ctx.strokeStyle = isGoldZone
        ? `rgba(255, 232, 152, ${0.22 + Math.random() * 0.16})`
        : `rgba(180, 142, 72, ${0.08 + Math.random() * 0.1})`;

      ctx.beginPath();
      ctx.moveTo(w * 0.5, y);
      ctx.lineTo(4, y - 22);
      ctx.moveTo(w * 0.5, y);
      ctx.lineTo(w - 4, y - 22);
      ctx.stroke();
    }

    // Central glossy feather shaft (rachis)
    const shaftGrad = ctx.createLinearGradient(w * 0.46, 0, w * 0.54, 0);
    shaftGrad.addColorStop(0, '#2a2216');
    shaftGrad.addColorStop(0.5, '#d6b05c');
    shaftGrad.addColorStop(1, '#1c1711');
    ctx.fillStyle = shaftGrad;
    ctx.fillRect(w * 0.47, 8, w * 0.06, h - 16);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp heraldic banner texture («ФК СЛАВІЯ» or «МАЗЫР»).
 */
export function createBannerTextTexture(
  text: string,
  options: {
    bgTop: string;
    bgBottom: string;
    textColor: string;
    borderColor: string;
    fontSize?: number;
    subText?: string;
  }
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, options.bgTop);
    grad.addColorStop(1, options.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle metallic sheen band
    const sheen = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.48, 'rgba(242,201,76,0.14)');
    sheen.addColorStop(0.54, 'rgba(255,255,255,0.22)');
    sheen.addColorStop(0.62, 'rgba(242,201,76,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Double gold hairline border
    ctx.strokeStyle = options.borderColor;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(242, 201, 76, 0.45)';
    ctx.strokeRect(22, 22, canvas.width - 44, canvas.height - 44);

    // Main lettering
    const size = options.fontSize ?? 116;
    ctx.font = `700 ${size}px "Oswald", "Impact", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = options.textColor;
    const centerY = options.subText ? canvas.height * 0.43 : canvas.height * 0.52;
    ctx.fillText(text, canvas.width / 2, centerY);

    if (options.subText) {
      ctx.shadowBlur = 6;
      ctx.font = '600 44px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f2c94c';
      ctx.fillText(options.subText, canvas.width / 2, canvas.height * 0.78);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an engraved plaque texture for trophy pedestals.
 */
export function createPlaqueTexture(
  season: string,
  shortTitle: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 192);
    grad.addColorStop(0, '#2a1d14');
    grad.addColorStop(0.5, '#5d3827');
    grad.addColorStop(1, '#1e1510');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 192);

    ctx.strokeStyle = '#f2c94c';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 176);

    ctx.fillStyle = '#f2c94c';
    ctx.font = '700 64px "Oswald", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(season, 256, 74);

    ctx.fillStyle = '#ede3da';
    ctx.font = '600 30px "Onest", sans-serif';
    ctx.fillText(shortTitle.toUpperCase(), 256, 138);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft radial glow texture for crest halo and embers.
 */
export function createRadialGlowTexture(
  innerColor: string,
  midColor: string,
  outerColor: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.35, midColor);
    grad.addColorStop(0.75, outerColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft elliptical contact shadow texture for trophy plinths.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
    grad.addColorStop(0, 'rgba(0,0,0,0.82)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
