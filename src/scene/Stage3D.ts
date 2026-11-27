import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {ClubLogo3D} from './ClubLogo3D.ts';
import {TrophyShowcase3D} from './TrophyShowcase3D.ts';
import type {TrophyData} from '../data/clubData.ts';

export interface Stage3DCallbacks {
  onTrophyHover?: (trophy: TrophyData | null) => void;
  onTrophySelect?: (trophy: TrophyData) => void;
}

/**
 * Full-bleed alpha-compatible Three.js WebGL Stage rendering:
 * 1) Refined 3D Enamel & Brushed-Gold Club Crest living in background depth with parallax
 * 2) The 3D club trophies showcase with hover/click raycasting
 * 3) Diagonal volumetric stadium spotlight beams & atmospheric golden embers
 */
export class Stage3D {
  private readonly container: HTMLElement;
  private readonly callbacks: Stage3DCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGenerator?: THREE.PMREMGenerator;
  private envRenderTarget?: THREE.WebGLRenderTarget;

  private clubLogo!: ClubLogo3D;
  private trophies!: TrophyShowcase3D;
  private pointerGlintLight!: THREE.PointLight;
  private spotlightBeamMesh!: THREE.Mesh;
  private spotlightBeamMat!: THREE.ShaderMaterial;

  private emberMesh!: THREE.InstancedMesh;
  private emberPositions: Float32Array;
  private emberSpeeds: Float32Array;
  private readonly emberCount = 64;

  // Scratch objects (zero GC per frame)
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2(99, 99);
  private readonly dummyMatrix = new THREE.Object3D();
  private readonly desiredCamPos = new THREE.Vector3(0, 0.25, 4.4);

  private pointerX = 0;
  private pointerY = 0;
  private scrollProgress = 0;
  private trophyPresence = 1;
  private trophyFocus = 0;
  private trophiesSectionEl: HTMLElement | null = null;
  private reducedMotion = false;
  private pageMode: 'home' | 'subpage' | 'store' = 'home';
  private isSoftwareGl = false;

  private rafId: number | null = null;
  private softwareTimerId: number | null = null;
  private lastTime = 0;
  private elapsedTotal = 0;
  private lastRaycastMs = 0;
  private hoveredTrophyId: string | null = null;
  private disposed = false;

  private boundResize: () => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundScroll: () => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(container: HTMLElement, callbacks: Stage3DCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.emberPositions = new Float32Array(this.emberCount * 3);
    this.emberSpeeds = new Float32Array(this.emberCount);

    this.boundResize = () => this.onResize();
    this.boundPointerMove = (e) => this.onPointerMove(e);
    this.boundScroll = () => this.updateScrollProgress();
    this.boundContextLost = (e) => {
      e.preventDefault();
      this.stopLoop();
    };
    this.boundContextRestored = () => {
      if (!this.disposed && this.rafId === null && this.softwareTimerId === null) {
        this.lastTime = performance.now();
        this.loop(this.lastTime);
      }
    };

    this.initRendererAndScene();
    this.attachEvents();
    this.updateScrollProgress();
  }

  private detectSoftwareRenderer(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const rendererName = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
        rendererName
      );
    } catch {
      return false;
    }
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareRenderer();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    const isMobileViewport = window.innerWidth < 820;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.5 : 2)
    );
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight
    );
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x000000, 0);

    this.renderer.domElement.className = 'webgl-canvas';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0c0b0b, 0.044);

    const aspect =
      (this.container.clientWidth || window.innerWidth) /
      Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 40);
    this.camera.position.copy(this.desiredCamPos);

    // Studio IBL via RoomEnvironment so brushed gold, enamel, and trophies gleam
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();

    // 3-Point Studio Club Lighting (Balanced Key, Soft Fill, Crimson Rim)
    const hemi = new THREE.HemisphereLight(0xf5e8d8, 0x1a1214, 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.75);
    keyLight.position.set(3.5, 4.8, 5.2);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const crimsonRim = new THREE.DirectionalLight(0xd91e2a, 1.65);
    crimsonRim.position.set(-4.2, 1.4, -2.5);
    this.scene.add(crimsonRim);

    const copperRim = new THREE.PointLight(0xc5794b, 2.2, 14, 1.6);
    copperRim.position.set(3.6, -0.8, 2.2);
    this.scene.add(copperRim);

    // Subtle pointer-tracking specular glint light so moving the mouse adds refined depth without glare blowout
    this.pointerGlintLight = new THREE.PointLight(0xffe19c, 0.55, 8, 1.8);
    this.pointerGlintLight.position.set(0, 0.6, -0.4);
    this.scene.add(this.pointerGlintLight);

    // Subtle diagonal volumetric spotlight shafts
    this.buildVolumetricSpotlight();

    // Refined 3D Club Logo & Trophy Showcase
    this.clubLogo = new ClubLogo3D();
    this.scene.add(this.clubLogo.root);

    this.trophies = new TrophyShowcase3D();
    this.trophies.setViewportAspect(aspect);
    this.scene.add(this.trophies.root);

    // Floating golden embers
    this.buildEmbers();
  }

  private buildVolumetricSpotlight(): void {
    this.spotlightBeamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: {value: 0},
        uOpacity: {value: 0.2},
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
        uniform float uOpacity;

        void main() {
          vec2 p = vUv;
          float diag = p.x * 0.72 + p.y * 0.69;
          float cross = (p.x - p.y * 0.85);

          float shaft1 = exp(-pow((cross - 0.18) * 4.2, 2.0));
          float shaft2 = exp(-pow((cross + 0.08) * 6.5, 2.0)) * 0.65;
          float shaft3 = exp(-pow((cross - 0.42) * 5.2, 2.0)) * 0.5;

          float shimmer = 0.88 + 0.12 * sin(uTime * 0.6 + cross * 8.0);
          float lengthFade = smoothstep(0.18, 1.0, diag) * smoothstep(1.38, 0.82, diag);
          float edgeFade = smoothstep(0.0, 0.18, p.x) * smoothstep(0.0, 0.18, p.y);

          float alpha = (shaft1 + shaft2 + shaft3) * lengthFade * edgeFade * shimmer * uOpacity;
          vec3 coolLight = vec3(0.76, 0.84, 0.96);
          gl_FragColor = vec4(coolLight * alpha, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const beamGeo = new THREE.PlaneGeometry(14, 9);
    this.spotlightBeamMesh = new THREE.Mesh(beamGeo, this.spotlightBeamMat);
    this.spotlightBeamMesh.position.set(1.2, 0.6, -5.2);
    this.scene.add(this.spotlightBeamMesh);
  }

  private buildEmbers(): void {
    const geo = new THREE.OctahedronGeometry(0.022, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf2c94c,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.emberMesh = new THREE.InstancedMesh(geo, mat, this.emberCount);
    this.emberMesh.frustumCulled = false;
    this.emberMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < this.emberCount; i++) {
      this.emberPositions[i * 3 + 0] = (Math.random() - 0.5) * 11;
      this.emberPositions[i * 3 + 1] = (Math.random() - 0.5) * 6;
      this.emberPositions[i * 3 + 2] = -0.5 - Math.random() * 6.5;
      this.emberSpeeds[i] = 0.14 + Math.random() * 0.28;
    }
    this.scene.add(this.emberMesh);
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('orientationchange', this.boundResize);
    window.addEventListener('pointermove', this.boundPointerMove, {passive: true});
    window.addEventListener('scroll', this.boundScroll, {passive: true});
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.boundContextLost
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.boundContextRestored
    );
  }

  public start(reducedMotion: boolean): void {
    this.setReducedMotion(reducedMotion);
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.clubLogo.setReducedMotion(reduced);
    this.trophies.setReducedMotion(reduced);
  }

  public setPageMode(mode: 'home' | 'subpage' | 'store'): void {
    this.pageMode = mode;
    const showBgCrest = mode !== 'store';
    this.clubLogo.root.visible = showBgCrest;
    this.pointerGlintLight.visible = showBgCrest;

    if (mode !== 'home') {
      this.trophyPresence = 0;
      this.trophyFocus = 0;
      this.trophies.setImmediateHidden();
      if (this.hoveredTrophyId !== null) {
        this.hoveredTrophyId = null;
        this.trophies.setHovered(null);
      }
    }
    this.updateScrollProgress();
  }

  public selectTrophyById(trophyId: string): void {
    this.trophies.setSelected(trophyId);
  }

  public hoverTrophyById(trophyId: string | null): void {
    this.hoveredTrophyId = trophyId;
    this.trophies.setHovered(trophyId);
  }

  /**
   * Raycast against the 3D trophies from client coordinates (used by the trophy hit-zone).
   */
  public pickTrophyAt(clientX: number, clientY: number): TrophyData | null {
    if (
      this.pageMode !== 'home' ||
      !this.trophies.root.visible ||
      this.trophyPresence < 0.15
    ) {
      return null;
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.trophies.hitTargets, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.trophyId as string | undefined;
      if (id) {
        return this.trophies.getTrophyById(id) ?? null;
      }
    }
    return null;
  }

  public handleTrophyStagePointerMove(clientX: number, clientY: number): void {
    const now = performance.now();
    if (now - this.lastRaycastMs < 24) return;
    this.lastRaycastMs = now;

    const hit = this.pickTrophyAt(clientX, clientY);
    const nextId = hit ? hit.id : null;
    if (nextId !== this.hoveredTrophyId) {
      this.hoveredTrophyId = nextId;
      this.trophies.setHovered(nextId);
      this.callbacks.onTrophyHover?.(hit);
    }
  }

  public handleTrophyStageClick(clientX: number, clientY: number): TrophyData | null {
    const hit = this.pickTrophyAt(clientX, clientY);
    if (hit) {
      this.trophies.setSelected(hit.id);
      this.callbacks.onTrophySelect?.(hit);
    }
    return hit;
  }

  private onPointerMove(e: PointerEvent): void {
    if (e.pointerType !== 'mouse') return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.pointerX = (e.clientX / w) * 2 - 1;
    this.pointerY = (e.clientY / h) * 2 - 1;
  }

  private updateScrollProgress(): void {
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    this.scrollProgress = THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1);
    this.updateTrophyScrollMetrics();
  }

  private updateTrophyScrollMetrics(): void {
    if (this.pageMode !== 'home') {
      this.trophyPresence = 0;
      this.trophyFocus = 0;
      return;
    }

    if (!this.trophiesSectionEl || !this.trophiesSectionEl.isConnected) {
      this.trophiesSectionEl = document.getElementById('trophies');
    }

    const section = this.trophiesSectionEl;
    if (!section) {
      this.trophyPresence = 0;
      this.trophyFocus = 0;
      return;
    }

    const vh = Math.max(1, window.innerHeight);
    const rect = section.getBoundingClientRect();

    // Trophies remain visible from the top of the page through section "01. Витрина достижений".
    // Once the user scrolls below #trophies, rect.bottom drops toward 0 and trophies fade out & hide.
    // Scrolling back up restores rect.bottom > vh * 0.08 so trophies seamlessly reappear.
    const presence = THREE.MathUtils.smoothstep(
      rect.bottom,
      vh * 0.08,
      vh * 0.46
    );
    const enterFocus = THREE.MathUtils.smoothstep(
      vh - rect.top,
      vh * 0.06,
      vh * 0.62
    );

    this.trophyPresence = presence;
    this.trophyFocus = enterFocus * presence;

    if (presence < 0.15 && this.hoveredTrophyId !== null) {
      this.hoveredTrophyId = null;
      this.trophies.setHovered(null);
      this.callbacks.onTrophyHover?.(null);
    }
  }

  private onResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    const isMobileViewport = w < 820;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.5 : 2)
    );
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.trophies.setViewportAspect(aspect);
    this.updateScrollProgress();
  }

  private updateEmbers(dt: number, time: number): void {
    for (let i = 0; i < this.emberCount; i++) {
      const idx = i * 3;
      if (!this.reducedMotion) {
        this.emberPositions[idx + 1] += this.emberSpeeds[i] * dt;
        this.emberPositions[idx + 0] += Math.sin(time * 0.8 + i) * 0.08 * dt;
        if (this.emberPositions[idx + 1] > 3.4) {
          this.emberPositions[idx + 1] = -3.2;
          this.emberPositions[idx + 0] = (Math.random() - 0.5) * 11;
        }
      }
      this.dummyMatrix.position.set(
        this.emberPositions[idx + 0],
        this.emberPositions[idx + 1],
        this.emberPositions[idx + 2]
      );
      const pulse = 0.65 + 0.35 * Math.sin(time * 2.1 + i * 1.7);
      this.dummyMatrix.scale.setScalar(pulse);
      this.dummyMatrix.rotation.set(time * 0.5 + i, time * 0.7 + i, 0);
      this.dummyMatrix.updateMatrix();
      this.emberMesh.setMatrixAt(i, this.dummyMatrix.matrix);
    }
    this.emberMesh.instanceMatrix.needsUpdate = true;
  }

  private scheduleAfterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.softwareTimerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.softwareTimerId = window.setTimeout(cb, 80);
        }
      };
      this.softwareTimerId = window.setTimeout(poll, 5);
    } else {
      this.softwareTimerId = window.setTimeout(cb, 80);
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.softwareTimerId !== null) {
      clearTimeout(this.softwareTimerId);
      this.softwareTimerId = null;
    }
  }

  private loop = (now: number): void => {
    if (this.disposed) return;

    const rawDt = (now - this.lastTime) / 1000;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.12);
    this.lastTime = now;
    this.elapsedTotal += dt;

    // Sync exact DOM bounds of section #trophies every frame so visibility never drifts
    this.updateTrophyScrollMetrics();

    // Responsive camera framing for mobile vs desktop + scroll choreography
    const aspect = this.camera.aspect;
    const isPortrait = aspect < 0.92;
    const isNarrow = window.innerWidth < 820;
    const baseZ = isPortrait ? 5.15 : isNarrow ? 4.95 : 4.45;
    const effectiveScroll =
      this.pageMode === 'home' ? this.scrollProgress : 0.42;
    const trophyFocus = this.trophyFocus;

    this.desiredCamPos.set(
      this.pointerX * (this.reducedMotion ? 0 : 0.22),
      0.26 - trophyFocus * 0.28 - this.pointerY * (this.reducedMotion ? 0 : 0.14),
      baseZ - trophyFocus * 0.35
    );
    const camDamp = this.reducedMotion ? 1 : 1 - Math.exp(-4.0 * dt);
    this.camera.position.lerp(this.desiredCamPos, camDamp);
    this.camera.lookAt(0, 0.04 - trophyFocus * 0.14, -1.8);

    // Update refined 3D club crest & pointer-tracked specular light (hidden on Store page)
    if (this.pageMode !== 'store') {
      this.clubLogo.update(
        dt,
        this.elapsedTotal,
        this.pointerX,
        this.pointerY,
        effectiveScroll,
        aspect
      );
      this.pointerGlintLight.position.set(
        this.clubLogo.root.position.x + this.pointerX * 1.4,
        this.clubLogo.root.position.y - this.pointerY * 1.0 + 0.35,
        this.clubLogo.root.position.z + 2.2
      );
    }

    this.spotlightBeamMat.uniforms.uTime.value = this.elapsedTotal;
    this.spotlightBeamMat.uniforms.uOpacity.value =
      THREE.MathUtils.lerp(0.22, 0.1, effectiveScroll);

    if (this.pageMode === 'home') {
      this.trophies.update(
        dt,
        this.elapsedTotal,
        this.trophyFocus,
        this.trophyPresence,
        this.pointerX
      );
    }
    this.updateEmbers(dt, this.elapsedTotal);

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.scheduleAfterDraw(() => {
        if (!this.disposed) {
          this.loop(performance.now());
        }
      });
    } else {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('orientationchange', this.boundResize);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('scroll', this.boundScroll);
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.boundContextLost
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.boundContextRestored
    );

    this.clubLogo.dispose();
    this.trophies.dispose();
    this.spotlightBeamMesh.geometry.dispose();
    this.spotlightBeamMat.dispose();
    this.emberMesh.geometry.dispose();
    (this.emberMesh.material as THREE.Material).dispose();
    this.envRenderTarget?.dispose();
    this.pmremGenerator?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
