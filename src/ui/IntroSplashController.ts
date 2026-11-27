import {CLUB_CREST_SRC} from '../data/clubData.ts';

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  isCrimson: boolean;
}

interface ShieldPoint {
  x: number;
  y: number;
}

const TOTAL_DURATION_MS = 4500;
const BG_COLOR = '#0c0b0b';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Generates normalized FC Slavia-Mozyr castellated shield contour points in [-1..1] X, [-1.35..1.35] Y
 * (Y downwards for Canvas2D). Matches the official club crest silhouette.
 */
function buildShieldContour(): ShieldPoint[] {
  const hw = 1.0;
  const hh = 1.35;
  const merlon = 0.068;
  const curveStartY = 0.34;
  const pts: ShieldPoint[] = [];

  const pushSegment = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    steps: number
  ) => {
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      pts.push({x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t});
    }
  };

  // Top castellated battlements (left -> right)
  pushSegment(-hw, -hh - merlon, -0.45, -hh - merlon, 8);
  pushSegment(-0.45, -hh - merlon, -0.45, -hh, 3);
  pushSegment(-0.45, -hh, -0.22, -hh, 5);
  pushSegment(-0.22, -hh, -0.22, -hh - merlon, 3);
  pushSegment(-0.22, -hh - merlon, 0.22, -hh - merlon, 8);
  pushSegment(0.22, -hh - merlon, 0.22, -hh, 3);
  pushSegment(0.22, -hh, 0.45, -hh, 5);
  pushSegment(0.45, -hh, 0.45, -hh - merlon, 3);
  pushSegment(0.45, -hh - merlon, hw, -hh - merlon, 8);

  // Right vertical wall
  pushSegment(hw, -hh - merlon, hw, curveStartY, 16);

  // Bottom U-curve right -> tip
  const curveSteps = 28;
  for (let i = 0; i < curveSteps; i++) {
    const t = i / curveSteps;
    const inv = 1 - t;
    const x =
      inv * inv * inv * hw +
      3 * inv * inv * t * hw +
      3 * inv * t * t * 0.56 +
      t * t * t * 0;
    const y =
      inv * inv * inv * curveStartY +
      3 * inv * inv * t * 0.96 +
      3 * inv * t * t * hh +
      t * t * t * hh;
    pts.push({x, y});
  }

  // Bottom U-curve tip -> left
  for (let i = 0; i < curveSteps; i++) {
    const t = i / curveSteps;
    const inv = 1 - t;
    const x =
      inv * inv * inv * 0 +
      3 * inv * inv * t * -0.56 +
      3 * inv * t * t * -hw +
      t * t * t * -hw;
    const y =
      inv * inv * inv * hh +
      3 * inv * inv * t * hh +
      3 * inv * t * t * 0.96 +
      t * t * t * curveStartY;
    pts.push({x, y});
  }

  // Left vertical wall back to top-left
  pushSegment(-hw, curveStartY, -hw, -hh - merlon, 16);
  pts.push({x: -hw, y: -hh - merlon});

  return pts;
}

/**
 * Draws the closed smooth shield path on a 2D canvas context.
 */
function traceShieldPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  withBattlements: boolean
): void {
  const hw = 1.0 * scale;
  const hh = 1.35 * scale;
  const merlon = 0.068 * scale;
  const csY = 0.34 * scale;

  ctx.beginPath();
  if (withBattlements) {
    ctx.moveTo(cx - hw, cy - hh - merlon);
    ctx.lineTo(cx - 0.45 * scale, cy - hh - merlon);
    ctx.lineTo(cx - 0.45 * scale, cy - hh);
    ctx.lineTo(cx - 0.22 * scale, cy - hh);
    ctx.lineTo(cx - 0.22 * scale, cy - hh - merlon);
    ctx.lineTo(cx + 0.22 * scale, cy - hh - merlon);
    ctx.lineTo(cx + 0.22 * scale, cy - hh);
    ctx.lineTo(cx + 0.45 * scale, cy - hh);
    ctx.lineTo(cx + 0.45 * scale, cy - hh - merlon);
    ctx.lineTo(cx + hw, cy - hh - merlon);
  } else {
    ctx.moveTo(cx - hw, cy - hh);
    ctx.lineTo(cx + hw, cy - hh);
  }

  ctx.lineTo(cx + hw, cy + csY);
  ctx.bezierCurveTo(
    cx + hw,
    cy + 0.96 * scale,
    cx + 0.56 * scale,
    cy + hh,
    cx,
    cy + hh
  );
  ctx.bezierCurveTo(
    cx - 0.56 * scale,
    cy + hh,
    cx - hw,
    cy + 0.96 * scale,
    cx - hw,
    cy + csY
  );
  ctx.closePath();
}

/**
 * Bespoke full-screen broadcast-grade intro splash for FC «Славия-Мозырь».
 * Rendered live on the exact site obsidian background (#0c0b0b) with zero video artifacts:
 * architectural floodlight sweep, precision gold shield contour trace, official crest emergence,
 * metallic gold sheen wave, drifting embers, and masked club typography.
 */
export class IntroSplashController {
  private readonly splashEl: HTMLElement | null;
  private readonly canvasEl: HTMLCanvasElement | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly skipBtn: HTMLButtonElement | null;
  private readonly progressBarEl: HTMLElement | null;

  private readonly shieldContour = buildShieldContour();
  private crestOffscreen: HTMLCanvasElement | null = null;
  private embers: EmberParticle[] = [];

  private active = false;
  private leaving = false;
  private copyShown = false;
  private startTime = 0;
  private rafId: number | null = null;
  private fadeTimer: number | null = null;
  private onCompleteCallback: (() => void) | null = null;

  private viewportW = 1280;
  private viewportH = 720;

  private readonly boundKeyDown: (e: KeyboardEvent) => void;
  private readonly boundResize: () => void;

  constructor() {
    this.splashEl = document.getElementById('intro-splash');
    this.canvasEl = document.getElementById(
      'intro-canvas'
    ) as HTMLCanvasElement | null;
    this.ctx = this.canvasEl?.getContext('2d') ?? null;
    this.skipBtn = document.getElementById(
      'btn-skip-intro'
    ) as HTMLButtonElement | null;
    this.progressBarEl = document.getElementById('intro-progress-bar');

    this.boundKeyDown = (e: KeyboardEvent) => {
      if (!this.active) return;
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.finish();
      }
    };

    this.boundResize = () => {
      this.resizeCanvas();
    };

    this.preloadCleanCrest();
    this.bindEvents();
  }

  /**
   * Loads the official club crest and cleanly crops out the dark outer margin
   * so it fits edge-to-edge inside our vector shield silhouette with zero box edge.
   */
  private preloadCleanCrest(): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      const srcW = img.naturalWidth;
      const srcH = img.naturalHeight;
      if (!srcW || !srcH) return;

      const probe = document.createElement('canvas');
      probe.width = srcW;
      probe.height = srcH;
      const pCtx = probe.getContext('2d');
      if (!pCtx) return;
      pCtx.drawImage(img, 0, 0);

      const {data} = pCtx.getImageData(0, 0, srcW, srcH);
      let minX = srcW;
      let minY = srcH;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < srcH; y += 2) {
        for (let x = 0; x < srcW; x += 2) {
          const idx = (y * srcW + x) * 4;
          if (data[idx] > 48 || data[idx + 1] > 48 || data[idx + 2] > 48) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX <= minX || maxY <= minY) return;

      const padX = Math.max(2, Math.floor((maxX - minX) * 0.01));
      const padY = Math.max(2, Math.floor((maxY - minY) * 0.01));
      const cropX = Math.max(0, minX + padX);
      const cropY = Math.max(0, minY + padY);
      const cropW = Math.max(1, maxX - minX - padX * 2);
      const cropH = Math.max(1, maxY - minY - padY * 2);

      const out = document.createElement('canvas');
      out.width = 768;
      out.height = 1040;
      const oCtx = out.getContext('2d');
      if (!oCtx) return;
      oCtx.imageSmoothingEnabled = true;
      oCtx.imageSmoothingQuality = 'high';
      oCtx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, out.width, out.height);
      this.crestOffscreen = out;
    };
    img.src = CLUB_CREST_SRC;
  }

  private bindEvents(): void {
    this.skipBtn?.addEventListener('click', () => this.finish());
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('orientationchange', this.boundResize);
  }

  private resizeCanvas(): void {
    if (!this.canvasEl || !this.ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewportW = window.innerWidth;
    this.viewportH = window.innerHeight;
    this.canvasEl.width = Math.round(this.viewportW * dpr);
    this.canvasEl.height = Math.round(this.viewportH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private seedEmbers(): void {
    this.embers = [];
    const count = 42;
    for (let i = 0; i < count; i++) {
      this.embers.push({
        x: Math.random() * this.viewportW,
        y: Math.random() * this.viewportH,
        vx: (Math.random() - 0.5) * 14,
        vy: -(10 + Math.random() * 24),
        size: 0.9 + Math.random() * 2.1,
        alpha: 0.16 + Math.random() * 0.52,
        phase: Math.random() * Math.PI * 2,
        isCrimson: i % 5 === 0,
      });
    }
  }

  private clearTimersAndLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.fadeTimer !== null) {
      window.clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  public play(options: {unmute?: boolean; onComplete?: () => void} = {}): void {
    this.onCompleteCallback = options.onComplete ?? null;

    if (!this.splashEl || !this.canvasEl || !this.ctx) {
      this.invokeComplete();
      return;
    }

    this.clearTimersAndLoop();
    this.active = true;
    this.leaving = false;
    this.copyShown = false;

    document.body.classList.add('intro-active');
    this.splashEl.hidden = false;
    this.splashEl.classList.remove('is-leaving', 'is-copy-visible');
    if (this.progressBarEl) {
      this.progressBarEl.style.width = '0%';
    }

    this.resizeCanvas();
    this.seedEmbers();
    this.startTime = performance.now();

    const tick = (now: number) => {
      if (!this.active) return;
      const elapsed = now - this.startTime;
      const progress = clamp01(elapsed / TOTAL_DURATION_MS);

      if (this.progressBarEl) {
        this.progressBarEl.style.width = `${(progress * 100).toFixed(2)}%`;
      }

      if (!this.copyShown && elapsed >= 1580) {
        this.copyShown = true;
        this.splashEl?.classList.add('is-copy-visible');
      }

      this.renderFrame(elapsed);

      if (elapsed >= TOTAL_DURATION_MS) {
        this.finish();
        return;
      }

      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private renderFrame(elapsedMs: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.viewportW;
    const h = this.viewportH;
    const tSec = elapsedMs / 1000;

    // 1. Exact site obsidian background (#0c0b0b)
    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, w, h);

    // Center crest above the editorial typography block (responsive for mobile portrait & short landscape)
    const cx = w * 0.5;
    const isShortLandscape = h < 500 && w > h;
    const isMobilePortrait = w < 640 && h >= w;
    const cy = isShortLandscape
      ? h * 0.36
      : isMobilePortrait
        ? h * 0.37
        : h * 0.42;
    const baseScale = isShortLandscape
      ? Math.min(w * 0.12, h * 0.17, 72)
      : isMobilePortrait
        ? Math.min(w * 0.24, h * 0.145, 96)
        : Math.min(w * 0.145, h * 0.165, 118);

    // 2. Subtle architectural stadium floodlight sweeps (matching club crimson & warm gold)
    const beamIntro = easeOutCubic(elapsedMs / 1100);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Warm gold floodlight beam from upper-left
    const goldBeamX = cx - w * 0.24 + Math.sin(tSec * 0.45) * 40;
    const goldGrad = ctx.createRadialGradient(
      goldBeamX,
      h * 0.08,
      10,
      cx,
      cy,
      Math.max(w, h) * 0.62
    );
    goldGrad.addColorStop(0, `rgba(242, 201, 76, ${(0.095 * beamIntro).toFixed(4)})`);
    goldGrad.addColorStop(0.42, `rgba(197, 121, 75, ${(0.042 * beamIntro).toFixed(4)})`);
    goldGrad.addColorStop(1, 'rgba(12, 11, 11, 0)');
    ctx.fillStyle = goldGrad;
    ctx.fillRect(0, 0, w, h);

    // Deep crimson stadium accent from lower-right
    const redBeamX = cx + w * 0.22 - Math.cos(tSec * 0.38) * 36;
    const redGrad = ctx.createRadialGradient(
      redBeamX,
      h * 0.82,
      10,
      cx,
      cy,
      Math.max(w, h) * 0.55
    );
    redGrad.addColorStop(0, `rgba(217, 30, 42, ${(0.085 * beamIntro).toFixed(4)})`);
    redGrad.addColorStop(0.45, `rgba(122, 28, 36, ${(0.032 * beamIntro).toFixed(4)})`);
    redGrad.addColorStop(1, 'rgba(12, 11, 11, 0)');
    ctx.fillStyle = redGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 3. Delicate architectural gold axis lines drawing outward from behind the shield
    const axisProgress = easeOutCubic((elapsedMs - 140) / 950);
    if (axisProgress > 0) {
      const lineSpan = Math.min(w * 0.38, 420) * axisProgress;
      const lineFade = 0.26 * (1 - clamp01((elapsedMs - 3400) / 900) * 0.5);
      ctx.save();
      const hLineGrad = ctx.createLinearGradient(
        cx - lineSpan,
        cy,
        cx + lineSpan,
        cy
      );
      hLineGrad.addColorStop(0, 'rgba(242, 201, 76, 0)');
      hLineGrad.addColorStop(0.35, `rgba(242, 201, 76, ${lineFade.toFixed(3)})`);
      hLineGrad.addColorStop(0.5, `rgba(255, 240, 194, ${(lineFade * 1.4).toFixed(3)})`);
      hLineGrad.addColorStop(0.65, `rgba(242, 201, 76, ${lineFade.toFixed(3)})`);
      hLineGrad.addColorStop(1, 'rgba(242, 201, 76, 0)');
      ctx.strokeStyle = hLineGrad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - lineSpan, cy);
      ctx.lineTo(cx + lineSpan, cy);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Floating golden & crimson stadium dust embers
    const emberFadeIn = clamp01(elapsedMs / 900);
    for (const p of this.embers) {
      p.x += p.vx * 0.016;
      p.y += p.vy * 0.016;
      if (p.y < -12) {
        p.y = h + 12;
        p.x = Math.random() * w;
      }
      if (p.x < -12) p.x = w + 12;
      if (p.x > w + 12) p.x = -12;

      const twinkle = 0.65 + 0.35 * Math.sin(tSec * 2.4 + p.phase);
      const a = p.alpha * twinkle * emberFadeIn;
      ctx.fillStyle = p.isCrimson
        ? `rgba(217, 30, 42, ${(a * 0.85).toFixed(3)})`
        : `rgba(242, 201, 76, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Crest Reveal Dynamics (Scale settle + Official Crest clipped cleanly into Shield)
    const crestReveal = easeInOutCubic((elapsedMs - 820) / 1180);
    const scaleBoost = 0.92 + 0.08 * easeOutCubic((elapsedMs - 650) / 1450);
    const scale = baseScale * scaleBoost;

    if (crestReveal > 0 && this.crestOffscreen) {
      ctx.save();
      traceShieldPath(ctx, cx, cy, scale * 0.992, true);
      ctx.clip();

      // Draw official crest inside the shield silhouette with vertical curtain + opacity fade
      const drawW = scale * 2.04;
      const drawH = scale * 2.79;
      const drawX = cx - drawW * 0.5;
      const drawY = cy - drawH * 0.5 - scale * 0.032;

      // Soft vertical light-curtain clip so the crest emerges organically from top/center
      const revealH = drawH * (0.15 + 0.85 * crestReveal);
      ctx.save();
      ctx.beginPath();
      ctx.rect(drawX - 4, drawY + (drawH - revealH) * 0.5, drawW + 8, revealH + 8);
      ctx.clip();

      ctx.globalAlpha = easeOutCubic(crestReveal);
      ctx.drawImage(this.crestOffscreen, drawX, drawY, drawW, drawH);
      ctx.restore();

      // Diagonal molten-gold specular light sheen sweeping cleanly across the crest
      const sheenT = clamp01((elapsedMs - 1550) / 1150);
      if (sheenT > 0 && sheenT < 1) {
        const sweepOffset = -drawW * 1.4 + sheenT * drawW * 3.0;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.translate(cx + sweepOffset, cy);
        ctx.rotate(-0.42);
        const sheenGrad = ctx.createLinearGradient(-drawW * 0.45, 0, drawW * 0.45, 0);
        sheenGrad.addColorStop(0, 'rgba(255, 245, 210, 0)');
        sheenGrad.addColorStop(0.42, 'rgba(242, 201, 76, 0.34)');
        sheenGrad.addColorStop(0.5, 'rgba(255, 252, 240, 0.62)');
        sheenGrad.addColorStop(0.58, 'rgba(242, 201, 76, 0.32)');
        sheenGrad.addColorStop(1, 'rgba(255, 245, 210, 0)');
        ctx.fillStyle = sheenGrad;
        ctx.fillRect(-drawW * 0.45, -drawH, drawW * 0.9, drawH * 2);
        ctx.restore();
      }

      ctx.restore();
    }

    // 6. Precision Gold Shield Contour Trace (0.05s -> 1.15s) + Settled Brushed-Gold Rim
    const traceProgress = easeInOutCubic((elapsedMs - 60) / 1080);
    if (traceProgress > 0) {
      const totalPts = this.shieldContour.length;
      const drawnCount = Math.max(2, Math.floor(traceProgress * totalPts));

      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Soft outer gold halo along traced edge (never circular — follows exact shield shape!)
      ctx.beginPath();
      for (let i = 0; i < drawnCount; i++) {
        const pt = this.shieldContour[i];
        const px = cx + pt.x * scale;
        const py = cy + pt.y * scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      if (traceProgress >= 0.999) ctx.closePath();

      const rimGlowAlpha = 0.24 + 0.28 * (1 - crestReveal * 0.5);
      ctx.strokeStyle = `rgba(242, 201, 76, ${rimGlowAlpha.toFixed(3)})`;
      ctx.lineWidth = 7;
      ctx.stroke();

      // Crisp metallic brushed-gold edge stroke
      const rimGrad = ctx.createLinearGradient(
        cx - scale,
        cy - scale * 1.4,
        cx + scale,
        cy + scale * 1.35
      );
      rimGrad.addColorStop(0, '#fff2c2');
      rimGrad.addColorStop(0.32, '#f2c94c');
      rimGrad.addColorStop(0.68, '#c5794b');
      rimGrad.addColorStop(1, '#f2c94c');
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Glowing spark tip while the contour is actively being drawn
      if (traceProgress < 0.99) {
        const tip = this.shieldContour[drawnCount - 1];
        const tx = cx + tip.x * scale;
        const ty = cy + tip.y * scale;
        const sparkGrad = ctx.createRadialGradient(tx, ty, 0, tx, ty, 16);
        sparkGrad.addColorStop(0, 'rgba(255, 252, 236, 0.95)');
        sparkGrad.addColorStop(0.35, 'rgba(242, 201, 76, 0.65)');
        sparkGrad.addColorStop(1, 'rgba(242, 201, 76, 0)');
        ctx.fillStyle = sparkGrad;
        ctx.beginPath();
        ctx.arc(tx, ty, 16, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public finish(): void {
    if (!this.active || this.leaving) return;
    this.leaving = true;
    this.clearTimersAndLoop();

    if (this.progressBarEl) {
      this.progressBarEl.style.width = '100%';
    }
    if (this.splashEl) {
      this.splashEl.classList.add('is-leaving');
    }
    document.body.classList.remove('intro-active');

    // Reveal the page immediately as the splash dissolves on the same #0c0b0b backdrop
    this.invokeComplete();

    this.fadeTimer = window.setTimeout(() => {
      if (this.splashEl) {
        this.splashEl.hidden = true;
        this.splashEl.classList.remove('is-leaving', 'is-copy-visible');
      }
      this.active = false;
      this.leaving = false;
    }, 800);
  }

  private invokeComplete(): void {
    const cb = this.onCompleteCallback;
    this.onCompleteCallback = null;
    cb?.();
  }

  public dispose(): void {
    this.clearTimersAndLoop();
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('orientationchange', this.boundResize);
    document.body.classList.remove('intro-active');
  }
}
