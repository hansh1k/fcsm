import * as THREE from 'three';
import type {StoreKitItem} from '../data/storeData.ts';

export interface KitRing3DCallbacks {
  onSelect: (kit: StoreKitItem, index: number) => void;
  onHover?: (kit: StoreKitItem | null) => void;
}

interface KitSlotRig {
  kit: StoreKitItem;
  index: number;
  baseAngle: number;
  root: THREE.Group;
  garmentPivot: THREE.Group;
  garmentMesh: THREE.Mesh;
  garmentMat: THREE.MeshStandardMaterial;
  backMesh: THREE.Mesh;
  backMat: THREE.MeshStandardMaterial;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  pedestalRing: THREE.Mesh;
  pedestalMat: THREE.MeshStandardMaterial;
  hitboxMesh: THREE.Mesh;
  aspectRatio: number;
  baseHeight: number;
  currentScale: number;
  currentOpacity: number;
  currentLift: number;
  currentPushZ: number;
}

/**
 * Builds a subtly curved 3D apparel geometry (gentle convex chest contour + slight shoulder taper)
 * so transparent studio kit PNGs feel sculptural and volumetric inside the 3D carousel ring.
 */
function createCurvedGarmentGeometry(width: number, height: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 24, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (width * 0.5); // -1..1
    const ny = y / (height * 0.5); // -1..1
    // Gentle horizontal torso curve + subtle vertical drape
    const curveZ = (1 - nx * nx) * 0.14 + Math.cos(ny * Math.PI * 0.5) * 0.04;
    pos.setZ(i, curveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Interactive 3D Circular Ring Showcase for FC «Славия-Мозырь» match kits:
 * - Arranges all 6 attached Joma kits in a true 3D orbital ring with an illuminated studio track
 * - Clicking any kit, dragging/swiping horizontally, or using controls smoothly rotates the ring
 *   so the selected kit glides forward into the hero foreground while the other 5 recede into
 *   the curved background arc with realistic depth scaling & atmospheric lighting.
 */
export class KitRing3D {
  private readonly container: HTMLElement;
  private readonly kits: StoreKitItem[];
  private readonly callbacks: KitRing3DCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textureLoader = new THREE.TextureLoader();

  private ringCenterGroup = new THREE.Group();
  private floorTrackMesh!: THREE.Mesh;
  private innerTrackMesh!: THREE.Mesh;
  private spotlightConeMesh!: THREE.Mesh;
  private keySpotLight!: THREE.SpotLight;
  private rimLight!: THREE.PointLight;
  private slots: KitSlotRig[] = [];
  private hitTargets: THREE.Object3D[] = [];
  private loadedTextures: THREE.Texture[] = [];

  private selectedIndex = 0;
  private hoveredIndex: number | null = null;
  private currentRingAngle = 0;
  private targetRingAngle = 0;
  private autoRotate = false;
  private reducedMotion = false;
  private isActive = false;
  private isSoftwareGl = false;
  private disposed = false;

  // Pointer drag/swipe & mouse inspect state
  private pointerDown = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private dragAxisLock: 'none' | 'x' | 'y' = 'none';
  private dragStartAngle = 0;
  private dragMoved = false;
  private pointerNormX = 0;
  private pointerNormY = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2(99, 99);
  private readonly resizeObserver: ResizeObserver | null = null;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private elapsed = 0;

  private readonly boundPointerDown: (e: PointerEvent) => void;
  private readonly boundPointerMove: (e: PointerEvent) => void;
  private readonly boundPointerUp: (e: PointerEvent) => void;
  private readonly boundPointerLeave: () => void;
  private readonly boundResize: () => void;

  constructor(
    container: HTMLElement,
    kits: StoreKitItem[],
    callbacks: KitRing3DCallbacks
  ) {
    this.container = container;
    this.kits = kits;
    this.callbacks = callbacks;

    this.boundPointerDown = (e) => this.onPointerDown(e);
    this.boundPointerMove = (e) => this.onPointerMove(e);
    this.boundPointerUp = (e) => this.onPointerUp(e);
    this.boundPointerLeave = () => this.onPointerLeave();
    this.boundResize = () => this.handleResize();

    this.initScene();
    this.buildStageEnvironment();
    this.buildKitRing();
    this.bindEvents();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    this.handleResize();
    this.renderSingleFrame(0);
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const rendererName = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);
    } catch {
      return false;
    }
  }

  private initScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    const maxDpr = this.isSoftwareGl ? 1 : window.innerWidth < 768 ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.domElement.className = 'kit-ring-canvas';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1.35, 0.1, 45);
    this.camera.position.set(0, 0.62, 6.2);
    this.camera.lookAt(0, 0.04, 0);

    // Studio 3-point lighting tailored to crisp textiles & brushed gold pedestals
    const hemi = new THREE.HemisphereLight(0xfff5e8, 0x1a1514, 1.45);
    this.scene.add(hemi);

    const frontKey = new THREE.DirectionalLight(0xfff9f0, 1.45);
    frontKey.position.set(1.2, 3.8, 5.2);
    this.scene.add(frontKey);

    this.keySpotLight = new THREE.SpotLight(0xf6d575, 4.4, 14, Math.PI * 0.24, 0.62, 1.2);
    this.keySpotLight.position.set(0, 4.4, 2.8);
    this.keySpotLight.target.position.set(0, 0.1, 1.8);
    this.scene.add(this.keySpotLight, this.keySpotLight.target);

    this.rimLight = new THREE.PointLight(0xd91e2a, 2.2, 9, 1.4);
    this.rimLight.position.set(-2.6, 1.4, -1.6);
    this.scene.add(this.rimLight);

    const goldRim = new THREE.PointLight(0xf2c94c, 1.6, 9, 1.5);
    goldRim.position.set(2.8, 1.2, -1.2);
    this.scene.add(goldRim);

    this.scene.add(this.ringCenterGroup);
  }

  private buildStageEnvironment(): void {
    // Architectural obsidian studio floor disc under the circular ring
    const floorGeo = new THREE.CircleGeometry(3.45, 72);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x110f0f,
      roughness: 0.42,
      metalness: 0.28,
      transparent: true,
      opacity: 0.86,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -1.22;
    this.ringCenterGroup.add(floorMesh);

    // Outer metallic orbital ring track connecting all 6 kit pedestals
    const outerTrackGeo = new THREE.RingGeometry(2.28, 2.34, 96);
    const outerTrackMat = new THREE.MeshBasicMaterial({
      color: 0xf2c94c,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    });
    this.floorTrackMesh = new THREE.Mesh(outerTrackGeo, outerTrackMat);
    this.floorTrackMesh.rotation.x = -Math.PI / 2;
    this.floorTrackMesh.position.y = -1.2;
    this.ringCenterGroup.add(this.floorTrackMesh);

    // Subtle crimson inner orbital accent ring
    const innerTrackGeo = new THREE.RingGeometry(1.72, 1.75, 96);
    const innerTrackMat = new THREE.MeshBasicMaterial({
      color: 0xd91e2a,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    this.innerTrackMesh = new THREE.Mesh(innerTrackGeo, innerTrackMat);
    this.innerTrackMesh.rotation.x = -Math.PI / 2;
    this.innerTrackMesh.position.y = -1.2;
    this.ringCenterGroup.add(this.innerTrackMesh);

    // Soft foreground spotlight pool highlighting the active kit position
    const poolCanvas = document.createElement('canvas');
    poolCanvas.width = 256;
    poolCanvas.height = 256;
    const pCtx = poolCanvas.getContext('2d');
    if (pCtx) {
      const grad = pCtx.createRadialGradient(128, 128, 10, 128, 128, 124);
      grad.addColorStop(0, 'rgba(242, 201, 76, 0.38)');
      grad.addColorStop(0.45, 'rgba(217, 30, 42, 0.16)');
      grad.addColorStop(1, 'rgba(12, 11, 11, 0)');
      pCtx.fillStyle = grad;
      pCtx.fillRect(0, 0, 256, 256);
    }
    const poolTex = new THREE.CanvasTexture(poolCanvas);
    this.loadedTextures.push(poolTex);

    const poolGeo = new THREE.PlaneGeometry(2.5, 2.5);
    const poolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.spotlightConeMesh = new THREE.Mesh(poolGeo, poolMat);
    this.spotlightConeMesh.rotation.x = -Math.PI / 2;
    this.spotlightConeMesh.position.set(0, -1.19, 2.35);
    this.ringCenterGroup.add(this.spotlightConeMesh);
  }

  private buildKitRing(): void {
    const count = this.kits.length;
    const stepAngle = (Math.PI * 2) / count;

    // Shared pedestal ring geometry & subtle backlight aura texture
    const pedGeo = new THREE.TorusGeometry(0.44, 0.016, 12, 48);
    const auraCanvas = document.createElement('canvas');
    auraCanvas.width = 256;
    auraCanvas.height = 256;
    const aCtx = auraCanvas.getContext('2d');
    if (aCtx) {
      const grad = aCtx.createRadialGradient(128, 128, 8, 128, 128, 126);
      grad.addColorStop(0, 'rgba(255, 240, 200, 0.34)');
      grad.addColorStop(0.42, 'rgba(217, 30, 42, 0.16)');
      grad.addColorStop(1, 'rgba(12, 11, 11, 0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(0, 0, 256, 256);
    }
    const auraTex = new THREE.CanvasTexture(auraCanvas);
    this.loadedTextures.push(auraTex);

    const hitboxGeo = new THREE.PlaneGeometry(1.55, 2.15);
    const hitboxMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.kits.forEach((kit, index) => {
      const baseAngle = index * stepAngle;
      const root = new THREE.Group();
      const garmentPivot = new THREE.Group();
      root.add(garmentPivot);

      const defaultAspect = kit.type === 'kit' ? 0.92 : 0.82;
      const baseHeight = kit.type === 'kit' ? 1.88 : 1.72;
      const garmentGeo = createCurvedGarmentGeometry(
        baseHeight * defaultAspect,
        baseHeight
      );

      const garmentMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.04,
        transparent: true,
        alphaTest: 0.04,
        side: THREE.FrontSide,
      });

      const garmentMesh = new THREE.Mesh(garmentGeo, garmentMat);
      garmentMesh.position.y = 0.06;
      garmentPivot.add(garmentMesh);

      // Subtle shaded back layer slightly behind so angled views show silhouette thickness
      const backMat = new THREE.MeshStandardMaterial({
        color: 0x302b2a,
        roughness: 0.88,
        metalness: 0.08,
        transparent: true,
        alphaTest: 0.06,
        side: THREE.BackSide,
      });
      const backMesh = new THREE.Mesh(garmentGeo, backMat);
      backMesh.position.set(0, 0.06, -0.025);
      garmentPivot.add(backMesh);

      // Soft studio glow halo behind each kit (brightens when foreground/active)
      const haloMat = new THREE.MeshBasicMaterial({
        map: auraTex,
        color: new THREE.Color(kit.accentHex),
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.35), haloMat);
      haloMesh.position.set(0, 0.05, -0.18);
      garmentPivot.add(haloMesh);

      // Metallic pedestal ring directly below the kit on the ring track
      const pedestalMat = new THREE.MeshStandardMaterial({
        color: 0xc5794b,
        emissive: new THREE.Color(kit.accentHex),
        emissiveIntensity: 0.12,
        roughness: 0.3,
        metalness: 0.82,
      });
      const pedestalRing = new THREE.Mesh(pedGeo, pedestalMat);
      pedestalRing.rotation.x = Math.PI / 2;
      pedestalRing.position.y = -1.16;
      root.add(pedestalRing);

      // Generous invisible raycast target for effortless click/tap selection
      const hitboxMesh = new THREE.Mesh(hitboxGeo, hitboxMat);
      hitboxMesh.position.set(0, 0.04, 0.18);
      hitboxMesh.userData.kitIndex = index;
      root.add(hitboxMesh);
      this.hitTargets.push(hitboxMesh);

      this.ringCenterGroup.add(root);

      const rig: KitSlotRig = {
        kit,
        index,
        baseAngle,
        root,
        garmentPivot,
        garmentMesh,
        garmentMat,
        backMesh,
        backMat,
        haloMesh,
        haloMat,
        pedestalRing,
        pedestalMat,
        hitboxMesh,
        aspectRatio: defaultAspect,
        baseHeight,
        currentScale: index === 0 ? 1.18 : 0.76,
        currentOpacity: index === 0 ? 1 : 0.56,
        currentLift: index === 0 ? 0.14 : 0,
        currentPushZ: index === 0 ? 0.42 : 0,
      };
      this.slots.push(rig);

      // Load actual user-attached PNG texture and adapt curved garment mesh to exact image aspect ratio
      this.textureLoader.load(kit.imageSrc, (tex) => {
        if (this.disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        tex.needsUpdate = true;
        this.loadedTextures.push(tex);

        const img = tex.image as HTMLImageElement | undefined;
        if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
          const aspect = img.naturalWidth / img.naturalHeight;
          rig.aspectRatio = aspect;
          const newGeo = createCurvedGarmentGeometry(
            rig.baseHeight * aspect,
            rig.baseHeight
          );
          rig.garmentMesh.geometry.dispose();
          rig.garmentMesh.geometry = newGeo;
          rig.backMesh.geometry = newGeo;
        }

        rig.garmentMat.map = tex;
        rig.garmentMat.needsUpdate = true;
        rig.backMat.map = tex;
        rig.backMat.needsUpdate = true;

        if (!this.isActive) {
          this.renderSingleFrame(0);
        }
      });
    });

    this.selectIndex(0, false);
  }

  public selectIndex(index: number, notify = true): void {
    const count = this.kits.length;
    if (count === 0) return;
    const normalized = ((index % count) + count) % count;
    const step = (Math.PI * 2) / count;
    const desiredMod = -normalized * step;

    // Shortest angular rotation around the 3D circle
    let delta = desiredMod - this.targetRingAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    this.targetRingAngle += delta;

    const changed = normalized !== this.selectedIndex;
    this.selectedIndex = normalized;

    if (this.reducedMotion) {
      this.currentRingAngle = this.targetRingAngle;
      this.renderSingleFrame(0);
    }

    if (notify && changed) {
      this.callbacks.onSelect(this.kits[normalized], normalized);
    }
  }

  public step(delta: number): void {
    this.selectIndex(this.selectedIndex + delta, true);
  }

  public getSelectedIndex(): number {
    return this.selectedIndex;
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled && !this.reducedMotion;
  }

  public isAutoRotateEnabled(): boolean {
    return this.autoRotate;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.autoRotate = false;
      this.currentRingAngle = this.targetRingAngle;
      this.renderSingleFrame(0);
    }
  }

  public setActive(active: boolean): void {
    if (this.disposed) return;
    this.isActive = active;
    if (active) {
      this.handleResize();
      if (this.rafId === null) {
        this.lastFrameMs = performance.now();
        this.loop(this.lastFrameMs);
      }
    } else if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.boundPointerDown);
    dom.addEventListener('pointermove', this.boundPointerMove);
    dom.addEventListener('pointerup', this.boundPointerUp);
    dom.addEventListener('pointercancel', this.boundPointerUp);
    dom.addEventListener('pointerleave', this.boundPointerLeave);
    window.addEventListener('resize', this.boundResize);
  }

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerNormX = this.pointerNdc.x;
    this.pointerNormY = this.pointerNdc.y;
  }

  private pickKitIndex(clientX: number, clientY: number): number | null {
    this.updatePointerNdc(clientX, clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length === 0) return null;
    const idx = hits[0].object.userData.kitIndex;
    return typeof idx === 'number' ? idx : null;
  }

  private onPointerDown(e: PointerEvent): void {
    this.pointerDown = true;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.dragAxisLock = e.pointerType === 'mouse' ? 'x' : 'none';
    this.dragStartAngle = this.targetRingAngle;
    this.dragMoved = false;

    if (e.pointerType === 'mouse') {
      this.renderer.domElement.classList.add('is-dragging');
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture errors
      }
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (e.pointerType === 'mouse') {
      this.updatePointerNdc(e.clientX, e.clientY);
    }

    if (this.pointerDown) {
      const dx = e.clientX - this.pointerStartX;
      const dy = e.clientY - this.pointerStartY;

      if (this.dragAxisLock === 'none') {
        if (Math.hypot(dx, dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.15) {
          this.dragAxisLock = 'x';
          this.renderer.domElement.classList.add('is-dragging');
          try {
            this.renderer.domElement.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        } else {
          this.dragAxisLock = 'y';
          this.pointerDown = false;
          return;
        }
      }

      if (this.dragAxisLock === 'x') {
        if (Math.abs(dx) > 7) {
          this.dragMoved = true;
          this.autoRotate = false;
        }
        const sensitivity = window.innerWidth < 640 ? 0.0082 : 0.0056;
        this.targetRingAngle = this.dragStartAngle + dx * sensitivity;
        this.syncNearestIndexFromAngle(false);
      }
      return;
    }

    // Hover raycast on fine pointer devices
    if (e.pointerType === 'mouse') {
      const hitIdx = this.pickKitIndex(e.clientX, e.clientY);
      if (hitIdx !== this.hoveredIndex) {
        this.hoveredIndex = hitIdx;
        this.renderer.domElement.style.cursor = hitIdx !== null ? 'pointer' : 'grab';
        this.callbacks.onHover?.(hitIdx !== null ? this.kits[hitIdx] : null);
      }
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (!this.pointerDown) {
      this.dragAxisLock = 'none';
      return;
    }

    const wasDrag = this.dragMoved && this.dragAxisLock === 'x';
    this.pointerDown = false;
    this.dragAxisLock = 'none';
    this.renderer.domElement.classList.remove('is-dragging');
    if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    }

    if (wasDrag) {
      // Snap cleanly to the nearest kit slot after spinning the ring
      this.syncNearestIndexFromAngle(true);
      this.selectIndex(this.selectedIndex, true);
      return;
    }

    // Direct tap/click on a kit in the 3D ring brings it to the foreground
    const hitIdx = this.pickKitIndex(e.clientX, e.clientY);
    if (hitIdx !== null) {
      this.autoRotate = false;
      this.selectIndex(hitIdx, true);
    }
  }

  private onPointerLeave(): void {
    this.pointerNormX = 0;
    this.pointerNormY = 0;
    if (this.hoveredIndex !== null) {
      this.hoveredIndex = null;
      this.callbacks.onHover?.(null);
    }
  }

  private syncNearestIndexFromAngle(emitOnChange: boolean): void {
    const count = this.kits.length;
    if (count === 0) return;
    const step = (Math.PI * 2) / count;
    const raw = Math.round(-this.targetRingAngle / step);
    const nearest = ((raw % count) + count) % count;
    if (nearest !== this.selectedIndex) {
      this.selectedIndex = nearest;
      if (emitOnChange || this.pointerDown) {
        this.callbacks.onSelect(this.kits[nearest], nearest);
      }
    }
  }

  public handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(240, this.container.clientWidth || 640);
    const height = Math.max(280, this.container.clientHeight || 480);
    const aspect = width / height;

    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 43 : aspect < 1.1 ? 39 : 35;

    // Frame the full 3D ring cleanly on both desktop widescreen and portrait smartphones
    const camZ = aspect < 0.82 ? 7.35 : aspect < 1.15 ? 6.65 : 6.1;
    const camY = aspect < 0.82 ? 0.52 : 0.62;
    this.camera.position.set(0, camY, camZ);
    this.camera.lookAt(0, 0.02, 0.3);
    this.camera.updateProjectionMatrix();

    const maxDpr = this.isSoftwareGl ? 1 : window.innerWidth < 768 ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(width, height, false);

    if (!this.isActive) {
      this.renderSingleFrame(0);
    }
  }

  private renderSingleFrame(dt: number): void {
    this.elapsed += dt;

    if (this.autoRotate && !this.pointerDown && !this.reducedMotion) {
      this.targetRingAngle -= dt * 0.28;
      this.syncNearestIndexFromAngle(true);
    }

    const angleLerp = this.reducedMotion ? 1 : 1 - Math.exp(-7.5 * dt);
    this.currentRingAngle += (this.targetRingAngle - this.currentRingAngle) * angleLerp;

    const radiusX = 2.38;
    const radiusZ = 2.15;
    const damp = this.reducedMotion ? 1 : 1 - Math.exp(-8.2 * dt);

    for (const slot of this.slots) {
      const worldAngle = slot.baseAngle + this.currentRingAngle;
      // cos(0) = +1 -> front foreground; cos(PI) = -1 -> far back of ring
      const frontness = (Math.cos(worldAngle) + 1) * 0.5; // 0 (back) .. 1 (front)
      const isSelected = slot.index === this.selectedIndex && !this.pointerDown;
      const isHovered = slot.index === this.hoveredIndex;

      // Foreground kit steps forward & scales up; background kits form the recessed curved ring
      const targetPushZ = isSelected ? 0.52 : frontness > 0.85 ? 0.2 : 0;
      const targetScale = isSelected
        ? 1.19
        : 0.64 + Math.pow(frontness, 1.45) * 0.34 + (isHovered ? 0.07 : 0);
      const targetLift = isSelected
        ? 0.15 + (this.reducedMotion ? 0 : Math.sin(this.elapsed * 1.9) * 0.032)
        : (frontness - 0.5) * 0.08 + (isHovered ? 0.07 : 0);
      const targetOpacity = isSelected
        ? 1.0
        : 0.4 + Math.pow(frontness, 1.25) * 0.42 + (isHovered ? 0.16 : 0);

      slot.currentScale += (targetScale - slot.currentScale) * damp;
      slot.currentLift += (targetLift - slot.currentLift) * damp;
      slot.currentOpacity += (targetOpacity - slot.currentOpacity) * damp;
      slot.currentPushZ += (targetPushZ - slot.currentPushZ) * damp;

      const x = Math.sin(worldAngle) * radiusX;
      const z = Math.cos(worldAngle) * radiusZ + slot.currentPushZ;
      slot.root.position.set(x, slot.currentLift, z);
      slot.root.scale.setScalar(slot.currentScale);

      // Keep every kit gracefully facing the viewer, with subtle 3D inspection angle on foreground kit
      const inspectYaw = isSelected
        ? this.pointerNormX * 0.32 +
          (this.reducedMotion ? 0 : Math.sin(this.elapsed * 1.1) * 0.08)
        : Math.sin(worldAngle) * -0.22;
      const inspectPitch = isSelected ? -this.pointerNormY * 0.1 : 0;
      slot.garmentPivot.rotation.y +=
        (inspectYaw - slot.garmentPivot.rotation.y) * damp;
      slot.garmentPivot.rotation.x +=
        (inspectPitch - slot.garmentPivot.rotation.x) * damp;

      // Dim background kits slightly in color & opacity for strong foreground focus
      const shade = isSelected ? 1.0 : 0.52 + frontness * 0.34 + (isHovered ? 0.14 : 0);
      slot.garmentMat.color.setRGB(shade, shade, shade);
      slot.garmentMat.opacity = slot.currentOpacity;
      slot.backMat.opacity = slot.currentOpacity * 0.9;

      // Halo glow & pedestal ring illumination
      slot.haloMat.opacity = isSelected ? 0.42 : isHovered ? 0.22 : 0.07 * frontness;
      slot.pedestalMat.emissiveIntensity = isSelected
        ? 0.95
        : isHovered
          ? 0.45
          : 0.08;
      slot.pedestalRing.scale.setScalar(isSelected ? 1.16 : 0.88);
    }

    // Subtle track rotation shimmer & crimson/gold ambient motion
    this.floorTrackMesh.rotation.z = this.currentRingAngle * 0.5;
    this.innerTrackMesh.rotation.z = -this.currentRingAngle * 0.35;
    if (!this.reducedMotion) {
      this.rimLight.position.x = -2.4 + Math.sin(this.elapsed * 0.6) * 0.4;
    }

    this.renderer.render(this.scene, this.camera);
  }

  private loop = (now: number): void => {
    if (this.disposed || !this.isActive) return;
    const dt = Math.min(Math.max((now - this.lastFrameMs) / 1000, 0.001), 0.05);
    this.lastFrameMs = now;
    this.renderSingleFrame(dt);
    this.rafId = requestAnimationFrame(this.loop);
  };

  public dispose(): void {
    this.disposed = true;
    this.isActive = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.boundPointerDown);
    dom.removeEventListener('pointermove', this.boundPointerMove);
    dom.removeEventListener('pointerup', this.boundPointerUp);
    dom.removeEventListener('pointercancel', this.boundPointerUp);
    dom.removeEventListener('pointerleave', this.boundPointerLeave);
    window.removeEventListener('resize', this.boundResize);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });
    this.loadedTextures.forEach((t) => t.dispose());
    this.loadedTextures = [];
    this.renderer.dispose();
    dom.remove();
  }
}
