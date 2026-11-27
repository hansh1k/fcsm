import * as THREE from 'three';
import {CLUB_CREST_SRC} from '../data/clubData.ts';
import {createBrushedMetalTexture} from './materials.ts';

const SHIELD_WIDTH = 2.08;
const SHIELD_HEIGHT = 2.8;
const SHIELD_HALF_W = SHIELD_WIDTH / 2; // 1.04
const SHIELD_HALF_H = SHIELD_HEIGHT / 2; // 1.40
const CURVE_START_Y = -0.34;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Exact, mathematically smooth FC Slavia-Mozyr shield silhouette matching the official crest:
 * straight vertical upper walls, clean flat crown (or castellated battlements), and silky U-curve bottom.
 */
function createShieldShape(scaleX = 1, scaleY = 1, withBattlements = false): THREE.Shape {
  const hw = SHIELD_HALF_W * scaleX;
  const hh = SHIELD_HALF_H * scaleY;
  const csY = CURVE_START_Y * scaleY;

  const s = new THREE.Shape();
  if (withBattlements) {
    const merlon = 0.068 * scaleY;
    s.moveTo(-hw, hh + merlon);
    s.lineTo(-0.46 * scaleX, hh + merlon);
    s.lineTo(-0.46 * scaleX, hh);
    s.lineTo(-0.23 * scaleX, hh);
    s.lineTo(-0.23 * scaleX, hh + merlon);
    s.lineTo(0.23 * scaleX, hh + merlon);
    s.lineTo(0.23 * scaleX, hh);
    s.lineTo(0.46 * scaleX, hh);
    s.lineTo(0.46 * scaleX, hh + merlon);
    s.lineTo(hw, hh + merlon);
  } else {
    s.moveTo(-hw, hh);
    s.lineTo(hw, hh);
  }

  s.lineTo(hw, csY);
  s.bezierCurveTo(hw, -0.98 * scaleY, 0.56 * scaleX, -hh, 0, -hh);
  s.bezierCurveTo(-0.56 * scaleX, -hh, -hw, -0.98 * scaleY, -hw, csY);
  s.closePath();
  return s;
}

/**
 * Precision hollow outer brushed-gold frame matching the official crest proportions.
 */
function createShieldRimShape(): THREE.Shape {
  const outer = createShieldShape(1.042, 1.032, true);
  const inner = createShieldShape(0.962, 0.962, false);
  outer.holes.push(inner);
  return outer;
}

/**
 * Maps planar vertex coordinates onto normalized [0..1] UVs spanning the inner shield bounds
 * so the official crest artwork fits edge-to-edge inside the brushed-gold bevel with zero distortion.
 */
function applyPlanarShieldUVs(
  geometry: THREE.BufferGeometry,
  scaleX: number,
  scaleY: number
): void {
  const pos = geometry.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  const hw = SHIELD_HALF_W * scaleX;
  const hh = SHIELD_HALF_H * scaleY;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uvs[i * 2] = clamp01((x + hw) / (hw * 2));
    uvs[i * 2 + 1] = clamp01((y + hh) / (hh * 2));
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Luxury CNC-machined 3D Enamel & Brushed-Gold Club Crest for FC «Славия-Мозырь».
 * Built around the authentic official crest artwork with synchronized PBR albedo,
 * embossed gold bump relief, and per-pixel gold metalness/roughness maps so light
 * sweeps naturally over the gold eagle, «ФК СЛАВІЯ» lettering, and lacquered crimson enamel.
 */
export class ClubLogo3D {
  public readonly root = new THREE.Group();
  private readonly emblemGroup = new THREE.Group();
  private readonly disposables: Array<{dispose: () => void}> = [];

  private enamelFaceMat!: THREE.MeshPhysicalMaterial;
  private sheenLightMesh!: THREE.Mesh;
  private sheenMat!: THREE.ShaderMaterial;

  private reducedMotion = false;
  private readonly targetPos = new THREE.Vector3(0, 0.16, -2.95);
  private readonly currentPos = new THREE.Vector3(0, 0.16, -2.95);
  private readonly targetScale = new THREE.Vector3(0.58, 0.58, 0.58);
  private readonly currentScale = new THREE.Vector3(0.58, 0.58, 0.58);

  constructor() {
    this.root.name = 'SlaviaClubLogo3D';
    this.root.position.copy(this.currentPos);
    this.root.scale.copy(this.currentScale);
    this.root.add(this.emblemGroup);

    this.buildEmblemGeometry();
    this.loadOfficialCrestPbrMaps();
  }

  private track<T extends {dispose: () => void}>(resource: T): T {
    this.disposables.push(resource);
    return resource;
  }

  private buildEmblemGeometry(): void {
    const brushedTex = this.track(createBrushedMetalTexture());

    // 1. Machined Matte-Obsidian Back Chassis (gives subtle architectural depth)
    const obsidianChassisMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0e0d10,
        metalness: 0.45,
        roughness: 0.58,
        clearcoat: 0.1,
        clearcoatRoughness: 0.52,
        envMapIntensity: 0.35,
        bumpMap: brushedTex,
        bumpScale: 0.006,
      })
    );

    const chassisGeo = this.track(
      new THREE.ExtrudeGeometry(createShieldShape(1.015, 1.01, true), {
        depth: 0.16,
        curveSegments: 48,
        bevelEnabled: true,
        bevelThickness: 0.032,
        bevelSize: 0.022,
        bevelSegments: 6,
      })
    );
    chassisGeo.translate(0, 0, -0.14);
    const chassisMesh = new THREE.Mesh(chassisGeo, obsidianChassisMat);
    chassisMesh.castShadow = true;
    chassisMesh.receiveShadow = true;
    this.emblemGroup.add(chassisMesh);

    // 2. Dark Satin Obsidian-Anthracite Outer Frame & Battlements
    const darkFrameMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0x17161a,
        metalness: 0.55,
        roughness: 0.48,
        clearcoat: 0.14,
        clearcoatRoughness: 0.46,
        envMapIntensity: 0.4,
        bumpMap: brushedTex,
        bumpScale: 0.007,
      })
    );

    const rimGeo = this.track(
      new THREE.ExtrudeGeometry(createShieldRimShape(), {
        depth: 0.21,
        curveSegments: 48,
        bevelEnabled: true,
        bevelThickness: 0.034,
        bevelSize: 0.018,
        bevelSegments: 6,
      })
    );
    rimGeo.translate(0, 0, -0.11);
    const rimMesh = new THREE.Mesh(rimGeo, darkFrameMat);
    rimMesh.castShadow = true;
    rimMesh.receiveShadow = true;
    this.emblemGroup.add(rimMesh);

    // 3. Satin Enamel & Embossed Crest Face (controlled reflectivity, no over-exposure)
    this.enamelFaceMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xf2f0ed,
        metalness: 0.2,
        roughness: 0.55,
        clearcoat: 0.16,
        clearcoatRoughness: 0.52,
        envMapIntensity: 0.34,
        bumpScale: 0.028,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );

    const faceShape = createShieldShape(0.966, 0.966, false);
    const faceGeo = this.track(new THREE.ShapeGeometry(faceShape, 48));
    applyPlanarShieldUVs(faceGeo, 0.966, 0.966);
    const faceMesh = new THREE.Mesh(faceGeo, this.enamelFaceMat);
    faceMesh.position.z = 0.068;
    faceMesh.receiveShadow = true;
    this.emblemGroup.add(faceMesh);

    // 4. Delicate, Controlled Light-Sheen Overlay across the Enamel Face
    this.sheenMat = this.track(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: {value: 0},
          uPointer: {value: new THREE.Vector2(0, 0)},
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          uniform float uTime;
          uniform vec2 uPointer;

          void main() {
            // Thin, restrained diagonal glint + soft pointer highlight without washing out colors
            float sweepPos = mod(uTime * 0.18, 3.2) - 1.0;
            float diag = (vUv.x * 0.85 + vUv.y * 0.55) - sweepPos;
            float sweepBand = exp(-diag * diag * 78.0) * 0.055;

            vec2 ptrUv = vec2(0.5 + uPointer.x * 0.36, 0.5 - uPointer.y * 0.36);
            float ptrGlow = exp(-dot(vUv - ptrUv, vUv - ptrUv) * 14.0) * 0.028;

            float energy = sweepBand + ptrGlow;
            vec3 sheenCol = mix(vec3(0.96, 0.86, 0.64), vec3(1.0, 0.97, 0.92), 0.4);
            gl_FragColor = vec4(sheenCol * energy, energy);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const sheenGeo = this.track(new THREE.ShapeGeometry(faceShape, 48));
    applyPlanarShieldUVs(sheenGeo, 0.966, 0.966);
    this.sheenLightMesh = new THREE.Mesh(sheenGeo, this.sheenMat);
    this.sheenLightMesh.position.z = 0.074;
    this.emblemGroup.add(this.sheenLightMesh);
  }

  /**
   * Loads the official club crest image, crops out the outer black margin cleanly,
   * and synthesizes synchronized Albedo, Emboss Bump, Metalness, and Roughness maps
   * so gold lines/letters/eagle gleam like forged metal while crimson & black gleam like enamel.
   */
  private loadOfficialCrestPbrMaps(): void {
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
          const i = (y * srcW + x) * 4;
          if (data[i] > 55 || data[i + 1] > 55 || data[i + 2] > 55) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX <= minX || maxY <= minY) return;

      // Tight inset so the outer gold edge meets the extruded 3D brushed gold rim seamlessly
      const insetX = Math.max(4, Math.floor((maxX - minX) * 0.018));
      const insetY = Math.max(4, Math.floor((maxY - minY) * 0.018));
      const cropX = Math.max(0, minX + insetX);
      const cropY = Math.max(0, minY + insetY);
      const cropW = Math.max(1, maxX - minX - insetX * 2);
      const cropH = Math.max(1, maxY - minY - insetY * 2);

      const texW = 1024;
      const texH = 1380;

      // 1. Albedo Canvas (sRGB)
      const albedoCanvas = document.createElement('canvas');
      albedoCanvas.width = texW;
      albedoCanvas.height = texH;
      const aCtx = albedoCanvas.getContext('2d');
      if (!aCtx) return;
      aCtx.imageSmoothingEnabled = true;
      aCtx.imageSmoothingQuality = 'high';
      aCtx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, texW, texH);

      // 2. Synthesize Embossed Bump + Metalness + Roughness maps at 512x690 for crisp, fast PBR
      const mapW = 512;
      const mapH = 690;
      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = mapW;
      sampleCanvas.height = mapH;
      const sCtx = sampleCanvas.getContext('2d');
      if (!sCtx) return;
      sCtx.drawImage(albedoCanvas, 0, 0, mapW, mapH);

      const srcPixels = sCtx.getImageData(0, 0, mapW, mapH).data;
      const bumpImg = sCtx.createImageData(mapW, mapH);
      const metalImg = sCtx.createImageData(mapW, mapH);
      const roughImg = sCtx.createImageData(mapW, mapH);

      for (let i = 0; i < srcPixels.length; i += 4) {
        const r = srcPixels[i];
        const g = srcPixels[i + 1];
        const b = srcPixels[i + 2];

        // Detect golden elements (high red & green, low blue)
        const goldScore = clamp01(((r + g) * 0.5 - b * 1.35 - 55) / 135);
        // Detect bright white stripe
        const whiteScore = clamp01((Math.min(r, g, b) - 180) / 70);
        // Detect black obsidian eagle/header body
        const darkScore = clamp01((55 - Math.max(r, g, b)) / 55);

        // Height: gold outlines & lettering raised high, eagle slightly raised, crimson base recessed
        const bumpVal = Math.round(
          clamp01(0.28 + goldScore * 0.72 + whiteScore * 0.14 + darkScore * 0.08) * 255
        );
        // Metalness: restrained satin gold accents, dielectric enamel
        const metalVal = Math.round(clamp01(0.04 + goldScore * 0.42 + whiteScore * 0.06) * 255);
        // Roughness: satin finish prevents harsh white specular blowout
        const roughVal = Math.round(clamp01(0.58 - goldScore * 0.1 + darkScore * 0.08) * 255);

        bumpImg.data[i] = bumpVal;
        bumpImg.data[i + 1] = bumpVal;
        bumpImg.data[i + 2] = bumpVal;
        bumpImg.data[i + 3] = 255;

        metalImg.data[i] = metalVal;
        metalImg.data[i + 1] = metalVal;
        metalImg.data[i + 2] = metalVal;
        metalImg.data[i + 3] = 255;

        roughImg.data[i] = roughVal;
        roughImg.data[i + 1] = roughVal;
        roughImg.data[i + 2] = roughVal;
        roughImg.data[i + 3] = 255;
      }

      const makeCanvasTex = (
        imgData: ImageData,
        isSrgb: boolean,
        blurPx = 0
      ): THREE.CanvasTexture => {
        const c = document.createElement('canvas');
        c.width = imgData.width;
        c.height = imgData.height;
        const ctx = c.getContext('2d')!;
        if (blurPx > 0) {
          const tmp = document.createElement('canvas');
          tmp.width = imgData.width;
          tmp.height = imgData.height;
          tmp.getContext('2d')!.putImageData(imgData, 0, 0);
          ctx.filter = `blur(${blurPx}px)`;
          ctx.drawImage(tmp, 0, 0);
        } else {
          ctx.putImageData(imgData, 0, 0);
        }
        const tex = this.track(new THREE.CanvasTexture(c));
        tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        return tex;
      };

      const albedoTex = this.track(new THREE.CanvasTexture(albedoCanvas));
      albedoTex.colorSpace = THREE.SRGBColorSpace;
      albedoTex.anisotropy = 8;
      albedoTex.needsUpdate = true;

      const bumpTex = makeCanvasTex(bumpImg, false, 1.2);
      const metalTex = makeCanvasTex(metalImg, false, 0);
      const roughTex = makeCanvasTex(roughImg, false, 0);

      this.enamelFaceMat.map = albedoTex;
      this.enamelFaceMat.bumpMap = bumpTex;
      this.enamelFaceMat.metalnessMap = metalTex;
      this.enamelFaceMat.roughnessMap = roughTex;
      this.enamelFaceMat.metalness = 1.0; // modulated by metalnessMap
      this.enamelFaceMat.roughness = 1.0; // modulated by roughnessMap
      this.enamelFaceMat.needsUpdate = true;
    };
    img.src = CLUB_CREST_SRC;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  /**
   * Smooth background scroll-depth choreography, pointer-reactive 3D tilt parallax,
   * subtle floating motion, and animated golden specular sweep.
   */
  public update(
    dt: number,
    time: number,
    pointerX: number,
    pointerY: number,
    scrollProgress: number,
    viewportAspect = 1.6
  ): void {
    const heroToTrophy = clamp01(scrollProgress / 0.35);
    const trophyToLower = clamp01((scrollProgress - 0.35) / 0.45);
    const portraitBlend = 1 - THREE.MathUtils.smoothstep(viewportAspect, 0.5, 0.95);

    const floatY = this.reducedMotion ? 0 : Math.sin(time * 1.15) * 0.045;
    const lateralShift = THREE.MathUtils.lerp(1.32, 0.24, portraitBlend);
    const desiredX =
      THREE.MathUtils.lerp(0, lateralShift, trophyToLower) +
      (this.reducedMotion ? 0 : pointerX * THREE.MathUtils.lerp(0.26, 0.08, portraitBlend));
    const desiredY =
      THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(0.16, 0.04, portraitBlend),
        THREE.MathUtils.lerp(1.02, 0.84, portraitBlend),
        heroToTrophy
      ) +
      THREE.MathUtils.lerp(0, -0.34, trophyToLower) +
      floatY +
      (this.reducedMotion ? 0 : pointerY * THREE.MathUtils.lerp(0.13, 0.05, portraitBlend));
    const desiredZ =
      THREE.MathUtils.lerp(-2.95, -4.65, heroToTrophy) -
      trophyToLower * 1.05;
    const baseScale = THREE.MathUtils.lerp(0.58, 0.46, portraitBlend);
    const desiredScale =
      THREE.MathUtils.lerp(baseScale, baseScale * 0.76, heroToTrophy) *
      THREE.MathUtils.lerp(1, 0.86, trophyToLower);

    this.targetPos.set(desiredX, desiredY, desiredZ);
    this.targetScale.setScalar(desiredScale);

    const damp = this.reducedMotion ? 1 : 1 - Math.exp(-4.6 * dt);
    this.currentPos.lerp(this.targetPos, damp);
    this.currentScale.lerp(this.targetScale, damp);
    this.root.position.copy(this.currentPos);
    this.root.scale.copy(this.currentScale);

    // Responsive 3D parallax rotation & gentle idle breathing
    const targetRotY =
      (this.reducedMotion ? 0 : pointerX * 0.38 + Math.sin(time * 0.62) * 0.09);
    const targetRotX =
      (this.reducedMotion ? 0 : pointerY * -0.22 + Math.cos(time * 0.5) * 0.045);
    const rotDamp = this.reducedMotion ? 1 : 1 - Math.exp(-5.4 * dt);

    this.emblemGroup.rotation.y = THREE.MathUtils.lerp(
      this.emblemGroup.rotation.y,
      targetRotY,
      rotDamp
    );
    this.emblemGroup.rotation.x = THREE.MathUtils.lerp(
      this.emblemGroup.rotation.x,
      targetRotX,
      rotDamp
    );

    this.sheenMat.uniforms.uTime.value = this.reducedMotion ? 0 : time;
    this.sheenMat.uniforms.uPointer.value.set(pointerX, pointerY);
  }

  /**
   * Anchors the 3D club emblem at a fixed spatial centerpiece (e.g., center of the Store 3D kit ring)
   * while preserving its signature floating motion, cursor-tracking 3D tilt, and animated light sheen.
   */
  public updateAnchored(
    dt: number,
    time: number,
    pointerX: number,
    pointerY: number,
    anchorPos: THREE.Vector3,
    anchorScale: number
  ): void {
    const floatY = this.reducedMotion ? 0 : Math.sin(time * 1.15) * 0.04;
    const parallaxX = this.reducedMotion ? 0 : pointerX * 0.075;
    const parallaxY = this.reducedMotion ? 0 : -pointerY * 0.038;

    this.targetPos.set(
      anchorPos.x + parallaxX,
      anchorPos.y + floatY + parallaxY,
      anchorPos.z
    );
    this.targetScale.setScalar(anchorScale);

    const damp = this.reducedMotion || dt === 0 ? 1 : 1 - Math.exp(-5.0 * dt);
    this.currentPos.lerp(this.targetPos, damp);
    this.currentScale.lerp(this.targetScale, damp);
    this.root.position.copy(this.currentPos);
    this.root.scale.copy(this.currentScale);

    // Same responsive 3D cursor-tracking parallax & idle breathing as the main stage crest
    const targetRotY = this.reducedMotion
      ? 0
      : pointerX * 0.42 + Math.sin(time * 0.62) * 0.09;
    const targetRotX = this.reducedMotion
      ? 0
      : pointerY * -0.24 + Math.cos(time * 0.5) * 0.045;
    const rotDamp = this.reducedMotion || dt === 0 ? 1 : 1 - Math.exp(-5.4 * dt);

    this.emblemGroup.rotation.y = THREE.MathUtils.lerp(
      this.emblemGroup.rotation.y,
      targetRotY,
      rotDamp
    );
    this.emblemGroup.rotation.x = THREE.MathUtils.lerp(
      this.emblemGroup.rotation.x,
      targetRotX,
      rotDamp
    );

    this.sheenMat.uniforms.uTime.value = this.reducedMotion ? 0 : time;
    this.sheenMat.uniforms.uPointer.value.set(pointerX, pointerY);
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
