/* ==========================================================================
   DungeonScene.js — Murky Brown Translucent Swamp Water, Uneven Mud Bed,
                     Date-Based Floor Lock System & Non-Intrusive Encounters
   - Darker Realistic Night Sky with Subtle Horizon Glow
   - Calendar-Driven Floor Lock Rules (Apr F1 -> Mei F2 -> ... -> 7 Des F9)
   - White Exit Portal Door / Blinking Red-White Giant "X" when Locked
   - Persistent Last Floor State (dungeon_floor / dungeon_last_floor)
   ========================================================================== */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

export class DungeonScene {
  constructor(bios) {
    this.bios = bios;
    this.width = bios.width;   // 288
    this.height = bios.height; // 192

    this.compositeCanvas = document.createElement("canvas");
    this.compositeCanvas.width = this.width;
    this.compositeCanvas.height = this.height;
    this.ctx = this.compositeCanvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;

    this.glCanvas = document.createElement("canvas");
    this.glCanvas.width = this.width;
    this.glCanvas.height = this.height;

    this.gridSize = 35;
    this.baseSeed = this.bios.get("dungeon_seed", 202612);

    // Ambil floor terakhir yang tersimpan & sesuaikan dengan batas tanggal kalender
    const savedLastFloor = this.bios.get("dungeon_last_floor", this.bios.get("dungeon_floor", 1));
    this.floorNum = this.resolveAllowedFloor(savedLastFloor);

    this.playerPos = new THREE.Vector3();
    this.playerVel = new THREE.Vector3();
    this.playerYaw = 0;
    this.yawVel = 0;
    this.walkBob = 0;
    this.doorPos = new THREE.Vector3();
    this.floorTransitionTimer = 0;

    // Dialog saat mendekati pintu terkunci
    this.lockDialogText = "Belum terbuka, tunggu bulan selanjutnya";
    this.showLockDialog = false;

    // Non-intrusive Encounter System (cooldown langkah + peluang lebih rendah)
    this.lastStepCellX = -1;
    this.lastStepCellZ = -1;
    this.stepCount = 0;
    this.stepsSinceLastEncounter = 0;
    this.minStepsBetweenEncounters = 5;
    this.walkEncounterChance = 0.09;
    this.walkEncounterCallback = null;

    // --- ENCOUNTER EVENT SYSTEM ---
    this.encounterActive = false;
    this.encounterMesh = null;
    this.encounterAnim = null;
    this.encounterTextureCache = new Map();
    this.encounterListeners = new Set();
    this.onEncounterHandler = null;

    // Pre-allocated vectors untuk zero-GC update loop
    this._dummy = new THREE.Object3D();
    this._flashWorldPos = new THREE.Vector3();
    this._flashWorldDir = new THREE.Vector3();
    this._lastShadowX = -999;
    this._lastShadowZ = -999;
    this._lastShadowYaw = -999;
    this._lastRenderTime = 0;

    // Shared GPU Shader Uniforms
    this.shaderUniforms = {
      uTime: { value: 0 },
      uWaterLevel: { value: -0.14 },
      uFlashPos: { value: new THREE.Vector3() },
      uFlashDir: { value: new THREE.Vector3(0, -0.34, -0.94) }
    };

    this.setupThree();
    this.buildFloor(this.floorNum);

    this.setOnEncounter((id, floor) => {
      alert(`ENCOUNTER!\n${id} muncul di F${floor}!`);
    });
  }

  /* ========================================================================
     ATURAN FLOOR TERKUNCI BERDASARKAN TANGGAL KALENDER
     - April (4)   : Floor 2 dikunci (hanya Floor 1)
     - Mei (5)     : Floor 2 boleh, Floor 1 dikunci
     - Juni (6)    : Floor 3
     - Juli (7)    : Floor 4
     - Agustus (8) : Floor 5
     - Sept (9)    : Floor 6
     - Okt (10)    : Floor 7
     - Nov (11)    : Floor 8
     - Des (12)    : Floor 9 terbuka tepat tanggal 7 Desember
     ======================================================================== */
  getCalendarFromBios() {
    const pData = this.bios ? this.bios.get("player_system_data", null) : null;
    if (pData && pData.calendar) {
      return pData.calendar;
    }
    return { date: 4, month: 4, year: 2004 };
  }

  getFloorAccessBounds() {
    const cal = this.getCalendarFromBios();
    const month = Number(cal.month) || 4;
    const date = Number(cal.date) || 1;

    if (month <= 4) {
      return { minFloor: 1, maxFloor: 1 };
    }
    if (month === 5) {
      return { minFloor: 2, maxFloor: 2 };
    }
    if (month >= 6 && month <= 11) {
      // Juni(6)->3, Juli(7)->4, Agu(8)->5, Sep(9)->6, Okt(10)->7, Nov(11)->8
      return { minFloor: 2, maxFloor: month - 3 };
    }
    // Desember (12): Floor 9 terbuka tepat 7 Desember
    return {
      minFloor: 2,
      maxFloor: date >= 7 ? 9 : 8
    };
  }

  resolveAllowedFloor(desiredFloor) {
    const { minFloor, maxFloor } = this.getFloorAccessBounds();
    const f = Math.max(1, Math.min(9, Math.round(Number(desiredFloor) || minFloor)));
    return Math.max(minFloor, Math.min(maxFloor, f));
  }

  isNextFloorLocked(currentFloor = this.floorNum) {
    if (currentFloor >= 9) return false;
    const { maxFloor } = this.getFloorAccessBounds();
    return (currentFloor + 1) > maxFloor;
  }

  /**
   * Dipanggil saat masuk ke DungeonScene agar:
   * 1. Lanjut dari floor terakhir tersimpan (bukan reset ke floor terendah),
   *    kecuali floor tersebut sudah melewati batas kunci bulan/tanggal baru.
   * 2. Status kunci pintu disinkronkan jika tanggal/bulan baru saja berubah.
   */
  syncFloorWithCalendar() {
    const savedLast = this.bios.get("dungeon_last_floor", this.bios.get("dungeon_floor", this.floorNum));
    const targetFloor = this.resolveAllowedFloor(savedLast);
    const shouldBeLocked = this.isNextFloorLocked(targetFloor);

    if (targetFloor !== this.floorNum || shouldBeLocked !== this.doorLocked) {
      this.buildFloor(targetFloor);
    }
  }

  /* ========================================================================
     1 FUNGSI KHUSUS - ATUR ENCOUNTER PER FLOOR
     ======================================================================== */
  getEncounterForFloor(f) {
    const TABLE = {
      1: ["golden_papuyu", "greenopti"],
      2: ["eviligh"],
      3: ["diapollo", "crossfoot"],
      4: ["haunted_jukung", "diapollo", "rossopti", "eviligh"],
      5: ["vat", "rossopti"],
      6: ["fishnet", "vat"],
      7: ["crossfoot", "vat", "haunted_jukung"],
      8: ["crossfoot", "beringree", "eviligh"],
      9: [],
    };
    return TABLE[f] || [];
  }

  /* ========================================================================
     PUBLIC API ENCOUNTER (EMIT & EXECUTE)
     ======================================================================== */
  setOnEncounter(handler) {
    this.onEncounterHandler = typeof handler === "function" ? handler : null;
  }

  onEncounter(listener) {
    if (typeof listener === "function") this.encounterListeners.add(listener);
    return () => this.encounterListeners.delete(listener);
  }

  async emitEncounter(id, floor) {
    this.bios.set("last_encounter", { id, floor, step: this.stepCount });

    for (const listener of this.encounterListeners) {
      try {
        listener(id, floor);
      } catch (err) {
        console.error("[DungeonScene] Encounter listener error:", err);
      }
    }

    if (typeof window !== "undefined" && window.dispatchEvent) {
      window.dispatchEvent(
        new CustomEvent("dungeon:encounter", {
          detail: { id, floor, scene: this }
        })
      );
    }

    try {
      if (this.onEncounterHandler) {
        await this.onEncounterHandler(id, floor);
      } else {
        alert(`ENCOUNTER! ${id} di F${floor}`);
      }
    } finally {
      this.finishEncounter();
    }
  }

  SetWalkEncounter(chance, event) {
    const normalizedChance = chance > 1 ? Math.min(1, chance / 100) : Math.max(0, chance);
    this.walkEncounterChance = normalizedChance;
    if (typeof event === "function") this.walkEncounterCallback = event;
  }

  finishEncounter() {
    if (this.encounterMesh) {
      this.levelGroup.remove(this.encounterMesh);
      if (this.encounterMesh.geometry) this.encounterMesh.geometry.dispose();
      if (this.encounterMesh.material) this.encounterMesh.material.dispose();
      this.encounterMesh = null;
    }
    this.encounterAnim = null;
    this.encounterActive = false;
    this.stepsSinceLastEncounter = 0;
  }

  /* ========================================================================
     PRNG DETERMINISTIK
     ======================================================================== */
  createRng(seed) {
    let s = seed >>> 0;
    return function () {
      s += 0x6d2b79f5;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  hash2D(x, z, seed) {
    let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  /* ========================================================================
     SETUP RENDERER & NIGHT LIGHTING PIPELINE (MALAM LEBIH GELAP & REALISTIS)
     ======================================================================== */
  setupThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.glCanvas,
      antialias: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040914);
    this.scene.fog = new THREE.FogExp2(0x050b18, 0.026);

    // Environment Cubemap PMREM bernuansa malam gelap untuk refleksi air rawa
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x071021);
    const envHorizonLight = new THREE.DirectionalLight(0x5b7db5, 1.45);
    envHorizonLight.position.set(8, 5, -10);
    const envGroundBounce = new THREE.HemisphereLight(0x162845, 0x24160c, 1.0);
    envScene.add(envHorizonLight, envGroundBounce);
    this.scene.environment = pmrem.fromScene(envScene, 0.05).texture;
    this.scene.environmentIntensity = 0.36;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, this.width / this.height, 0.08, 65);
    this.scene.add(this.camera);

    // 1. Hemisphere Sky/Soil GI (Malam lebih gelap, tetap jaga kontras tanah & langit)
    const hemiLight = new THREE.HemisphereLight(0x192b4a, 0x331f10, 0.42);
    this.scene.add(hemiLight);

    // 2. Moonlight Key & Rim Light (Cahaya bulan malam dingin yang terukur)
    const moon = new THREE.DirectionalLight(0x698fd6, 0.56);
    moon.position.set(14, 18, -10);
    moon.castShadow = true;
    moon.shadow.mapSize.set(512, 512);
    moon.shadow.camera.left = -16;
    moon.shadow.camera.right = 16;
    moon.shadow.camera.top = 16;
    moon.shadow.camera.bottom = -16;
    moon.shadow.bias = -0.0005;
    this.scene.add(moon);

    // 3. Senter Utama MC (Lebih menonjol di suasana malam yang gelap)
    this.flashlight = new THREE.SpotLight(0xfff1d6, 38.0, 18.5, Math.PI * 0.25, 0.62, 1.48);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(512, 512);
    this.flashlight.shadow.bias = -0.00035;
    this.flashlight.shadow.camera.near = 0.1;
    this.flashlight.shadow.camera.far = 18.5;
    this.flashlight.position.set(0, -0.08, 0);

    this.flashTarget = new THREE.Object3D();
    this.flashTarget.position.set(0, -Math.tan(THREE.MathUtils.degToRad(19)) * 5, -5);
    this.camera.add(this.flashlight, this.flashTarget);
    this.flashlight.target = this.flashTarget;

    // 4. Simulated Bounce Light (Pantulan hangat tanah & air rawa di depan pemain)
    this.bounceLight = new THREE.PointLight(0x8f5d32, 1.55, 4.5, 1.75);
    this.bounceLight.position.set(0, -0.32, -1.35);
    this.camera.add(this.bounceLight);

    // 5. Volumetric Light Shaft
    this.createVolumetricFlashlightBeam();

    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);

    this.createNightSkyAndStars();
    const soilData = this.generateSoilAndMudTextures();
    this.soilTexture = soilData.map;
    this.soilNormalMap = soilData.normal;
    this.soilRoughMap = soilData.rough;

    this.terrainMaterial = this.createTerrainAndUnderwaterMudMaterial();
    this.waterMaterial = this.createMurkyBrownWaterMaterial();
    this.reedMaterial = this.createInstancedReedMaterial();
    this.textureLoader = new THREE.TextureLoader();
  }

  /* ========================================================================
     VOLUMETRIC FLASHLIGHT BEAM (LOW-POLY CONE SHADER)
     ======================================================================== */
  createVolumetricFlashlightBeam() {
    const beamLen = 5.4;
    const beamRadius = Math.tan(Math.PI * 0.22) * beamLen;
    const beamGeo = new THREE.ConeGeometry(beamRadius, beamLen, 12, 1, true);
    beamGeo.translate(0, -beamLen * 0.5, 0);
    beamGeo.rotateX(Math.PI * 0.5);

    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xffebc7) }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float distFade = pow(vUv.y, 2.1) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
          vec3 viewDir = normalize(vViewPos);
          float edgeFade = pow(abs(dot(vNormalView, viewDir)), 1.7);
          float alpha = distFade * edgeFade * 0.052;
          gl_FragColor = vec4(uColor, alpha);
        }
      `
    });

    this.volumetricBeam = new THREE.Mesh(beamGeo, beamMat);
    this.volumetricBeam.position.set(0, -0.08, -0.12);
    this.volumetricBeam.rotation.x = -THREE.MathUtils.degToRad(19);
    this.camera.add(this.volumetricBeam);
  }

  /* ========================================================================
     SKYBOX MALAM REALISTIS: LEBIH GELAP NAMUN HORIZON TETAP TERBACA HALUS
     ======================================================================== */
  createNightSkyAndStars() {
    const skyGeo = new THREE.SphereGeometry(48, 16, 10);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldDir;
        void main() {
          // h = 0 di cakrawala (horizon), h = 1 di puncak langit (zenith)
          float h = clamp(vWorldDir.y, 0.0, 1.0);

          vec3 zenithColor  = vec3(0.006, 0.012, 0.030); // Langit malam pekat di puncak
          vec3 midSkyColor  = vec3(0.020, 0.038, 0.078); // Biru malam gelap pertengahan
          vec3 horizonColor = vec3(0.068, 0.112, 0.185); // Pinggir langit sedikit lebih terang (natural night airglow)

          vec3 col = mix(horizonColor, midSkyColor, smoothstep(0.0, 0.24, h));
          col = mix(col, zenithColor, smoothstep(0.20, 0.82, h));

          // Pendar halus cahaya bulan di langit timur-utara
          vec3 moonDir = normalize(vec3(0.55, 0.22, -0.80));
          float moonGlow = pow(max(dot(normalize(vWorldDir), moonDir), 0.0), 7.0);
          col += vec3(0.045, 0.072, 0.120) * moonGlow * (1.0 - h * 0.45);

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });

    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    const starCount = 135;
    const starPositions = new Float32Array(starCount * 3);
    const rng = this.createRng(998877);
    for (let i = 0; i < starCount; i++) {
      const theta = rng() * Math.PI * 2;
      const phi = rng() * Math.PI * 0.42;
      const r = 44;
      starPositions[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xc8daf8, size: 0.32, fog: false })
    );
    this.scene.add(this.stars);
  }

  /* ========================================================================
     TEKSTUR SOIL (PIXEL KOTAK-KOTAK TANPA ANTI-ALIASING)
     ======================================================================== */
  generateSoilAndMudTextures() {
    const size = 32;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    const rng = this.createRng(515151);

    const h = document.createElement("canvas");
    h.width = size;
    h.height = size;
    const hg = h.getContext("2d");
    hg.imageSmoothingEnabled = false;

    g.fillStyle = "#6b492c";
    g.fillRect(0, 0, size, size);
    hg.fillStyle = "#c8c8c8";
    hg.fillRect(0, 0, size, size);

    const brownTones = [
      { col: "#593b22", hgt: "#a8a8a8" },
      { col: "#775233", hgt: "#dcdcdc" },
      { col: "#624227", hgt: "#bcbcbc" },
      { col: "#815a39", hgt: "#e6e6e6" }
    ];

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = rng();
        if (v < 0.42) {
          const t = brownTones[Math.floor(rng() * brownTones.length)];
          g.fillStyle = t.col;
          g.fillRect(x, y, 1, 1);
          hg.fillStyle = t.hgt;
          hg.fillRect(x, y, 1, 1);
        }
      }
    }

    const blackPebbleCount = 10;
    for (let i = 0; i < blackPebbleCount; i++) {
      const kx = Math.floor(rng() * size);
      const ky = Math.floor(rng() * size);
      g.fillStyle = "#141414";
      g.fillRect(kx, ky, 1, 1);
      hg.fillStyle = "#707070";
      hg.fillRect(kx, ky, 1, 1);
    }

    const whitePebbleCount = 10;
    for (let i = 0; i < whitePebbleCount; i++) {
      const wx = Math.floor(rng() * size);
      const wy = Math.floor(rng() * size);
      g.fillStyle = "#f4f6f8";
      g.fillRect(wx, wy, 1, 1);
      hg.fillStyle = "#ffffff";
      hg.fillRect(wx, wy, 1, 1);
    }

    const src = hg.getImageData(0, 0, size, size).data;
    const nCanvas = document.createElement("canvas");
    nCanvas.width = size;
    nCanvas.height = size;
    const ng = nCanvas.getContext("2d");
    ng.imageSmoothingEnabled = false;
    const out = ng.createImageData(size, size);
    const strength = 2.0;
    const getH = (x, y) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (getH(x + 1, y) - getH(x - 1, y)) * strength;
        const dy = (getH(x, y + 1) - getH(x, y - 1)) * strength;
        const inv = 1 / Math.hypot(dx, dy, 1);
        const idx = (y * size + x) * 4;
        out.data[idx] = (-dx * inv * 0.5 + 0.5) * 255;
        out.data[idx + 1] = (dy * inv * 0.5 + 0.5) * 255;
        out.data[idx + 2] = inv * 255;
        out.data[idx + 3] = 255;
      }
    }
    ng.putImageData(out, 0, 0);

    const repeatCount = 24;

    const configureCrispTex = (tex, isColor = false) => {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatCount, repeatCount);
      tex.generateMipmaps = false;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.anisotropy = 1;
      if (isColor) {
        tex.colorSpace = THREE.SRGBColorSpace;
      }
      tex.needsUpdate = true;
      return tex;
    };

    const map = configureCrispTex(new THREE.CanvasTexture(c), true);
    const normal = configureCrispTex(new THREE.CanvasTexture(nCanvas), false);
    const rough = configureCrispTex(new THREE.CanvasTexture(h), false);

    return { map, normal, rough };
  }

  /* ========================================================================
     MATERIAL TERRAIN: TANAH SETAPAK + LUMPUR BASAH GELAP & KAUSTIK BAWAH AIR
     ======================================================================== */
  createTerrainAndUnderwaterMudMaterial() {
    const mat = new THREE.MeshStandardMaterial({
      map: this.soilTexture,
      normalMap: this.soilNormalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: this.soilRoughMap,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.25,
      vertexColors: true
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.shaderUniforms.uTime;
      shader.uniforms.uWaterLevel = this.shaderUniforms.uWaterLevel;
      shader.uniforms.uFlashPos = this.shaderUniforms.uFlashPos;
      shader.uniforms.uFlashDir = this.shaderUniforms.uFlashDir;

      shader.vertexShader = `
        varying vec3 vWorldPos;
        ${shader.vertexShader}
      `.replace(
        "#include <begin_vertex>",
        `
        #include <begin_vertex>
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

      shader.fragmentShader = `
        uniform float uTime;
        uniform float uWaterLevel;
        uniform vec3 uFlashPos;
        uniform vec3 uFlashDir;
        varying vec3 vWorldPos;
        ${shader.fragmentShader}
      `.replace(
        "#include <roughnessmap_fragment>",
        `
        #include <roughnessmap_fragment>
        float submergeDepth = clamp((uWaterLevel - vWorldPos.y) * 4.5, 0.0, 1.0);
        roughnessFactor = mix(clamp(roughnessFactor, 0.90, 1.0), 0.30, submergeDepth);
        `
      ).replace(
        "#include <dithering_fragment>",
        `
        float depth = max(0.0, uWaterLevel - vWorldPos.y);
        if (depth > 0.005) {
          vec3 murkyTint = vec3(0.40, 0.26, 0.13);
          gl_FragColor.rgb *= mix(vec3(1.0), murkyTint, clamp(depth * 2.2, 0.25, 0.72));

          vec3 toMud = vWorldPos - uFlashPos;
          float distToFlash = length(toMud);
          vec3 dirToMud = toMud / max(distToFlash, 0.001);
          float coneAlign = dot(dirToMud, normalize(uFlashDir));

          float beamMask = smoothstep(0.68, 0.94, coneAlign) * (1.0 - smoothstep(3.0, 14.5, distToFlash));
          if (beamMask > 0.001) {
            vec2 cUv = vWorldPos.xz * 3.4 + vec2(vWorldPos.y * 1.5);
            float w1 = sin(cUv.x * 2.1 + uTime * 2.2 + cos(cUv.y * 1.9 - uTime * 1.6));
            float w2 = cos(cUv.y * 2.4 - uTime * 1.8 + sin(cUv.x * 2.0 + uTime * 1.5));
            float caustic = pow(max(0.0, (w1 + w2) * 0.5), 2.6);

            vec3 transmittedGlow = vec3(0.78, 0.56, 0.29) * (0.34 + caustic * 0.88) * beamMask;
            gl_FragColor.rgb += transmittedGlow;
          }
        }
        #include <dithering_fragment>
        `
      );
    };

    return mat;
  }

  /* ========================================================================
     MATERIAL AIR KERUH COKLAT BENING (RINGAN & REFLEKTIF)
     ======================================================================== */
  createMurkyBrownWaterMaterial() {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x3d2816,
      emissive: 0x080503,
      roughness: 0.10,
      metalness: 0.18,
      transparent: true,
      opacity: 0.64,
      depthWrite: false
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.shaderUniforms.uTime;
      shader.uniforms.uFlashPos = this.shaderUniforms.uFlashPos;
      shader.uniforms.uFlashDir = this.shaderUniforms.uFlashDir;

      shader.vertexShader = `
        varying vec3 vWaterWorldPos;
        ${shader.vertexShader}
      `.replace(
        "#include <begin_vertex>",
        `
        #include <begin_vertex>
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

      shader.fragmentShader = `
        uniform float uTime;
        uniform vec3 uFlashPos;
        uniform vec3 uFlashDir;
        varying vec3 vWaterWorldPos;
        ${shader.fragmentShader}
      `.replace(
        "#include <normal_fragment_maps>",
        `
        #include <normal_fragment_maps>
        vec2 p = vWaterWorldPos.xz * 4.2;
        float rx = cos(p.x * 1.7 + uTime * 1.9) * 0.035 + sin(p.y * 2.3 - uTime * 1.4) * 0.025;
        float rz = sin(p.y * 1.8 + uTime * 1.6) * 0.035 + cos(p.x * 2.1 + uTime * 1.3) * 0.025;
        normal = normalize(normal + vec3(rx, 0.0, rz));
        `
      ).replace(
        "#include <dithering_fragment>",
        `
        vec3 viewVec = normalize(cameraPosition - vWaterWorldPos);
        float NdotV = clamp(abs(viewVec.y), 0.0, 1.0);
        float fresnel = pow(1.0 - NdotV, 3.0);

        vec3 nightSkyRefl = vec3(0.06, 0.10, 0.18);
        vec3 toWater = vWaterWorldPos - uFlashPos;
        float distW = length(toWater);
        float flashSpot = smoothstep(0.72, 0.96, dot(toWater / max(distW, 0.001), normalize(uFlashDir)))
                        * (1.0 - smoothstep(2.5, 13.5, distW));

        vec3 murkyGlow = vec3(0.30, 0.20, 0.10) * flashSpot * 0.9;
        gl_FragColor.rgb = mix(gl_FragColor.rgb + murkyGlow, nightSkyRefl, fresnel * 0.65);
        gl_FragColor.a = clamp(0.46 + fresnel * 0.35 + flashSpot * 0.12, 0.44, 0.84);
        #include <dithering_fragment>
        `
      );
    };

    return mat;
  }

  /* ========================================================================
     MATERIAL ILALANG (GPU WIND SHADER RINGAN)
     ======================================================================== */
  createInstancedReedMaterial() {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.04,
      side: THREE.DoubleSide
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.shaderUniforms.uTime;
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 instWorld = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
        float bendFactor = clamp(position.y / 0.85, 0.0, 1.0); bendFactor *= bendFactor;
        float swayX = sin(uTime*2.1 + instWorld.x*1.7 + instWorld.z*1.3)*0.11*bendFactor;
        float swayZ = cos(uTime*1.7 + instWorld.z*1.9 - instWorld.x*1.1)*0.08*bendFactor;
        transformed.x += swayX; transformed.z += swayZ;`
      );
    };
    return mat;
  }

  /* ========================================================================
     BUILD FLOOR: SIMPAN FLOOR TERAKHIR, PINTU PUTIH / X MERAH-PUTIH TERKUNCI
     ======================================================================== */
  buildFloor(floorNumber) {
    this.finishEncounter();
    while (this.levelGroup.children.length > 0) {
      const child = this.levelGroup.children[0];
      this.levelGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
    }

    // Validasi sesuai tanggal kalender & simpan sebagai floor terakhir
    this.floorNum = this.resolveAllowedFloor(floorNumber);
    this.isFinalFloor = (this.floorNum === 9);
    this.doorLocked = this.isNextFloorLocked(this.floorNum);
    this.showLockDialog = false;

    this.bios.set("dungeon_floor", this.floorNum);
    this.bios.set("dungeon_last_floor", this.floorNum);

    const floorSeed = (this.baseSeed + this.floorNum * 7919) >>> 0;
    const rng = this.createRng(floorSeed);
    const N = this.gridSize;
    this.maze = Array.from({ length: N }, () => new Uint8Array(N));

    const carveCellWide = (x, z, dirX, dirZ) => {
      if (x < 0 || x >= N || z < 0 || z >= N) return;
      this.maze[z][x] = 1;
      if (dirX !== 0) {
        if (z + 1 < N) this.maze[z + 1][x] = 1;
        if (rng() < 0.35 && z - 1 >= 0) this.maze[z - 1][x] = 1;
      } else if (dirZ !== 0) {
        if (x + 1 < N) this.maze[z][x + 1] = 1;
        if (rng() < 0.35 && x - 1 >= 0) this.maze[z][x - 1] = 1;
      }
    };

    const carvePathL = (x1, z1, x2, z2) => {
      let cx = x1, cz = z1;
      carveCellWide(cx, cz, 0, 0);
      while (cx !== x2) { const dx = cx < x2 ? 1 : -1; cx += dx; carveCellWide(cx, cz, dx, 0); }
      while (cz !== z2) { const dz = cz < z2 ? 1 : -1; cz += dz; carveCellWide(cx, cz, 0, dz); }
    };

    const startCell = { x: 2, z: 2 };
    let exitCell = { x: 2, z: 2 };
    this.bossArenaBounds = null;

    if (this.isFinalFloor) {
      const arenaW = 8, arenaD = 3, arenaStartX = N - arenaW - 4, arenaStartZ = N - arenaD - 4;
      const arenaEntry = { x: arenaStartX + Math.floor(arenaW / 2), z: arenaStartZ };
      const mid1 = { x: 6 + Math.floor(rng() * 8), z: 4 + Math.floor(rng() * 6) };
      const mid2 = { x: 14 + Math.floor(rng() * 8), z: 14 + Math.floor(rng() * 8) };
      carvePathL(startCell.x, startCell.z, mid1.x, mid1.z);
      carvePathL(mid1.x, mid1.z, mid2.x, mid2.z);
      carvePathL(mid2.x, mid2.z, arenaEntry.x, arenaEntry.z);
      for (let az = arenaStartZ; az < arenaStartZ + arenaD; az++) {
        for (let ax = arenaStartX; ax < arenaStartX + arenaW; ax++) {
          this.maze[az][ax] = 1;
        }
      }
      this.bossArenaBounds = {
        minX: arenaStartX, maxX: arenaStartX + arenaW - 1,
        minZ: arenaStartZ, maxZ: arenaStartZ + arenaD - 1
      };
      exitCell = { x: arenaStartX + Math.floor(arenaW / 2), z: arenaStartZ + Math.floor(arenaD / 2) };
    } else {
      const waypointCount = Math.min(7, 4 + Math.floor(this.floorNum * 0.4));
      const waypoints = [startCell];
      for (let i = 0; i < waypointCount; i++) {
        waypoints.push({ x: 2 + Math.floor(rng() * (N - 4)), z: 2 + Math.floor(rng() * (N - 4)) });
      }
      waypoints.sort((a, b) => (a.x + a.z) - (b.x + b.z));
      for (let i = 0; i < waypoints.length - 1; i++) {
        carvePathL(waypoints[i].x, waypoints[i].z, waypoints[i + 1].x, waypoints[i + 1].z);
      }
      const branchCount = this.floorNum >= 3 ? 2 : 1;
      for (let b = 0; b < branchCount; b++) {
        const origin = waypoints[1 + Math.floor(rng() * Math.max(1, waypoints.length - 2))];
        const bx = Math.max(2, Math.min(N - 3, origin.x + Math.floor((rng() - 0.5) * 10)));
        const bz = Math.max(2, Math.min(N - 3, origin.z + Math.floor((rng() - 0.5) * 10)));
        carvePathL(origin.x, origin.z, bx, bz);
      }
      exitCell = waypoints[waypoints.length - 1];
    }

    this.playerPos.set(this.cellToWorld(startCell.x), 0.72, this.cellToWorld(startCell.z));
    this.playerVel.set(0, 0, 0);
    this.yawVel = 0;
    if (this.maze[startCell.z][startCell.x + 1] === 1) this.playerYaw = -Math.PI / 2;
    else if (this.maze[startCell.z + 1]?.[startCell.x] === 1) this.playerYaw = Math.PI;
    else this.playerYaw = 0;
    this.lastStepCellX = startCell.x;
    this.lastStepCellZ = startCell.z;
    this.stepsSinceLastEncounter = 0;

    // 3. Mesh Terrain
    const segs = 44;
    const terrainGeo = new THREE.PlaneGeometry(N, N, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const gx = Math.floor(vx + N / 2);
      const gz = Math.floor(vz + N / 2);
      const isPath = gx >= 0 && gx < N && gz >= 0 && gz < N && this.maze[gz][gx] === 1;

      if (isPath) {
        const gentleRipple =
          Math.sin(vx * 1.9 + floorSeed) * 0.012 +
          Math.cos(vz * 2.1 - floorSeed) * 0.012;
        posAttr.setY(i, 0.12 + gentleRipple);

        colors[i * 3]     = 1.0;
        colors[i * 3 + 1] = 0.96;
        colors[i * 3 + 2] = 0.92;
      } else {
        const mudWave =
          Math.sin(vx * 2.3 + vz * 1.7 + floorSeed) * 0.055 +
          Math.cos(vx * 3.7 - vz * 2.9 - floorSeed) * 0.042;
        const mudY = Math.min(-0.24, -0.42 + mudWave);
        posAttr.setY(i, mudY);

        const depthFactor = Math.max(0.32, 0.58 + (mudY + 0.42) * 1.4);
        colors[i * 3]     = depthFactor * 0.88;
        colors[i * 3 + 1] = depthFactor * 0.74;
        colors[i * 3 + 2] = depthFactor * 0.58;
      }
    }

    terrainGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMaterial);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = false;
    this.levelGroup.add(terrainMesh);

    // 4. Permukaan Air Keruh Coklat Bening
    const waterLevelY = -0.14;
    this.shaderUniforms.uWaterLevel.value = waterLevelY;

    const waterGeo = new THREE.PlaneGeometry(N + 20, N + 20, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
    this.waterMesh.position.y = waterLevelY;
    this.waterMesh.renderOrder = 2;
    this.levelGroup.add(this.waterMesh);

    // 5. Rumput Ilalang Rimbun
    const reedTransforms = [];
    const reedColors = [
      new THREE.Color(0x264d32),
      new THREE.Color(0x33633c),
      new THREE.Color(0x456938)
    ];
    const maxReeds = 2400;

    for (let z = -1; z < N + 1 && reedTransforms.length < maxReeds; z++) {
      for (let x = -1; x < N + 1 && reedTransforms.length < maxReeds; x++) {
        const isWaterTile = x < 0 || x >= N || z < 0 || z >= N || this.maze[z][x] === 0;
        if (!isWaterTile || rng() > 0.55) continue;

        let nearPath = false;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, nz = z + dz;
            if (nx >= 0 && nx < N && nz >= 0 && nz < N && this.maze[nz][nx] === 1) {
              nearPath = true;
              break;
            }
          }
          if (nearPath) break;
        }

        const clumpDensity = nearPath ? 2 : 3 + Math.floor(rng() * 3);
        const baseWx = this.cellToWorld(x);
        const baseWz = this.cellToWorld(z);

        for (let k = 0; k < clumpDensity && reedTransforms.length < maxReeds; k++) {
          let ox = (rng() - 0.5) * 0.64;
          let oz = (rng() - 0.5) * 0.64;
          const testX = baseWx + ox, testZ = baseWz + oz;
          if (this.worldToCell(testX) !== x || this.worldToCell(testZ) !== z) {
            ox *= 0.4;
            oz *= 0.4;
          }
          reedTransforms.push({
            x: baseWx + ox,
            y: waterLevelY - 0.14,
            z: baseWz + oz,
            sx: 0.8 + rng() * 0.5,
            sy: 0.78 + rng() * 0.55,
            sz: 0.8 + rng() * 0.5,
            ry: rng() * Math.PI * 2,
            color: reedColors[Math.floor(rng() * reedColors.length)]
          });
        }
      }
    }

    if (reedTransforms.length > 0) {
      const reedGeo = new THREE.ConeGeometry(0.055, 0.9, 3, 1, false);
      reedGeo.translate(0, 0.45, 0);
      const instancedReeds = new THREE.InstancedMesh(reedGeo, this.reedMaterial, reedTransforms.length);
      instancedReeds.frustumCulled = false;
      instancedReeds.castShadow = false;
      instancedReeds.receiveShadow = false;

      const dummy = this._dummy;
      for (let i = 0; i < reedTransforms.length; i++) {
        const t = reedTransforms[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.ry, 0);
        dummy.scale.set(t.sx, t.sy, t.sz);
        dummy.updateMatrix();
        instancedReeds.setMatrixAt(i, dummy.matrix);
        instancedReeds.setColorAt(i, t.color);
      }
      instancedReeds.instanceMatrix.needsUpdate = true;
      if (instancedReeds.instanceColor) instancedReeds.instanceColor.needsUpdate = true;
      this.levelGroup.add(instancedReeds);
    }

    // 6. Gerbang Portal Next Floor (Putih jika terbuka, X Besar Merah-Putih jika terkunci)
    this.doorPos.set(this.cellToWorld(exitCell.x), 0.12, this.cellToWorld(exitCell.z));
    this.createExitDoor(this.doorPos, this.doorLocked);

    // 7. Automap Fog-of-War
    const fogKey = `dungeon_fog_F${this.floorNum}`;
    const savedFog = this.bios.get(fogKey, null);
    this.exploredGrid = (savedFog && savedFog.length === N * N)
      ? new Uint8Array(savedFog)
      : new Uint8Array(N * N);
    this.revealMapAroundPlayer(true);

    this.renderer.shadowMap.needsUpdate = true;
    this._lastShadowX = -999;
    this._lastShadowZ = -999;
  }

  /* ========================================================================
     PINTU PUTIH (NORMAL) & TANDA X BESAR KEDAP-KEDIP MERAH-PUTIH (LOCKED)
     ======================================================================== */
  createExitDoor(pos, isLocked = false) {
    const doorGroup = new THREE.Group();
    doorGroup.position.copy(pos);

    this.lockedXGroup = null;
    this.lockedXMat = null;
    this.portalMat = null;
    this.portalPlane = null;

    if (isLocked) {
      // Bentuk X besar warna kedap-kedip merah putih
      this.lockedXGroup = new THREE.Group();
      this.lockedXGroup.position.set(0, 0.68, 0);

      this.lockedXMat = new THREE.MeshBasicMaterial({
        color: 0xff2424,
        side: THREE.DoubleSide
      });

      const barGeo = new THREE.BoxGeometry(1.12, 0.18, 0.16);
      const bar1 = new THREE.Mesh(barGeo, this.lockedXMat);
      bar1.rotation.z = Math.PI / 4;

      const bar2 = new THREE.Mesh(barGeo, this.lockedXMat);
      bar2.rotation.z = -Math.PI / 4;

      this.lockedXGroup.add(bar1, bar2);

      this.doorLight = new THREE.PointLight(0xff3333, 3.6, 5.2, 1.7);
      this.doorLight.position.set(0, 0.68, 0);

      doorGroup.add(this.lockedXGroup, this.doorLight);
    } else {
      // Bentuk Pintu Putih (bukan ungu)
      const frameMat = new THREE.MeshStandardMaterial({
        color: 0xdbe4f0,
        roughness: 0.45,
        metalness: 0.1
      });
      const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.16), frameMat);
      leftPillar.position.set(-0.34, 0.57, 0);
      leftPillar.castShadow = true;

      const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.16), frameMat);
      rightPillar.position.set(0.34, 0.57, 0);
      rightPillar.castShadow = true;

      const topLint = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.2), frameMat);
      topLint.position.set(0, 1.15, 0);
      topLint.castShadow = true;

      this.portalMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide
      });
      this.portalPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 1.02), this.portalMat);
      this.portalPlane.position.set(0, 0.52, 0);

      this.doorLight = new THREE.PointLight(0xffffff, 3.6, 5.2, 1.7);
      this.doorLight.position.set(0, 0.65, 0);

      doorGroup.add(leftPillar, rightPillar, topLint, this.portalPlane, this.doorLight);
    }

    this.levelGroup.add(doorGroup);
  }

  cellToWorld(idx) { return idx - Math.floor(this.gridSize / 2); }
  worldToCell(coord) { return Math.round(coord + Math.floor(this.gridSize / 2)); }

  canWalkAt(wx, wz) {
    const r = 0.34;
    const offsets = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]];
    for (let i = 0; i < offsets.length; i++) {
      const gx = this.worldToCell(wx + offsets[i][0]);
      const gz = this.worldToCell(wz + offsets[i][1]);
      if (gx < 0 || gx >= this.gridSize || gz < 0 || gz >= this.gridSize) return false;
      if (this.maze[gz][gx] !== 1) return false;
    }
    return true;
  }

  revealMapAroundPlayer(forceSave = false) {
    const N = this.gridSize;
    const px = this.worldToCell(this.playerPos.x);
    const pz = this.worldToCell(this.playerPos.z);
    if (px < 0 || px >= N || pz < 0 || pz >= N) return;

    let changed = false;
    const centerIdx = pz * N + px;
    if (this.exploredGrid[centerIdx] !== 2) {
      this.exploredGrid[centerIdx] = 2;
      changed = true;
    }

    const lookX = -Math.sin(this.playerYaw);
    const lookZ = -Math.cos(this.playerYaw);
    const viewRadius = 3;

    for (let dz = -viewRadius; dz <= viewRadius; dz++) {
      for (let dx = -viewRadius; dx <= viewRadius; dx++) {
        const dist = Math.hypot(dx, dz);
        if (dist > viewRadius) continue;
        const gx = px + dx, gz = pz + dz;
        if (gx < 0 || gx >= N || gz < 0 || gz >= N) continue;
        const idx = gz * N + gx;
        if (this.exploredGrid[idx] >= 1) continue;

        if (dist <= 1.5) {
          this.exploredGrid[idx] = 1;
          changed = true;
        } else {
          const dot = (dx / dist) * lookX + (dz / dist) * lookZ;
          if (dot > 0.3) {
            this.exploredGrid[idx] = 1;
            changed = true;
          }
        }
      }
    }
    if (changed || forceSave) {
      this.bios.set(`dungeon_fog_F${this.floorNum}`, Array.from(this.exploredGrid));
    }
  }

  /* ========================================================================
     STEP ENCOUNTER (TIDAK MENGGANGGU: COOLDOWN LANGKAH + PELUANG HALUS)
     ======================================================================== */
  checkStepEncounter() {
    if (this.encounterActive) return;
    const gx = this.worldToCell(this.playerPos.x);
    const gz = this.worldToCell(this.playerPos.z);
    if (gx === this.lastStepCellX && gz === this.lastStepCellZ) return;

    this.lastStepCellX = gx;
    this.lastStepCellZ = gz;
    this.stepCount++;
    this.stepsSinceLastEncounter++;

    const doorGx = this.worldToCell(this.doorPos.x);
    const doorGz = this.worldToCell(this.doorPos.z);
    // Zona aman di sekitar pintu / tanda X agar tidak mengganggu saat mengecek gerbang
    if (Math.hypot(gx - doorGx, gz - doorGz) <= 2) return;
    if (this.floorNum === 9) return;

    // Cooldown langkah agar encounter tidak muncul beruntun dan mengganggu eksplorasi
    if (this.stepsSinceLastEncounter < this.minStepsBetweenEncounters) {
      if (this.walkEncounterCallback) {
        this.walkEncounterCallback({ floor: this.floorNum, step: this.stepCount, cell: { x: gx, z: gz } });
      }
      return;
    }

    if (this.walkEncounterChance > 0 && Math.random() < this.walkEncounterChance) {
      this.playerVel.set(0, 0, 0);
      this.stepsSinceLastEncounter = 0;
      this.triggerEncounter();
    } else if (this.walkEncounterCallback) {
      this.walkEncounterCallback({ floor: this.floorNum, step: this.stepCount, cell: { x: gx, z: gz } });
    }
  }

  triggerEncounter(forcedId = null) {
    const pool = this.getEncounterForFloor(this.floorNum);
    const id = forcedId || (pool && pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : null);
    if (!id) return;

    this.encounterActive = true;
    this.spawnMonsterPlane(id, this.floorNum);
  }

  getMonsterTexture(id) {
    if (this.encounterTextureCache.has(id)) return this.encounterTextureCache.get(id);
    const tex = this.textureLoader.load(`assets/monsters/${id}.png`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    this.encounterTextureCache.set(id, tex);
    return tex;
  }

  spawnMonsterPlane(id, floor) {
    const tex = this.getMonsterTexture(id);
    const geo = new THREE.PlaneGeometry(0.9, 0.9);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, alphaTest: 0.1,
      side: THREE.DoubleSide, fog: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;

    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);

    const landX = this.playerPos.x + fwdX * 1.6 + rightX * 0.2;
    const landZ = this.playerPos.z + fwdZ * 1.6 + rightZ * 0.2;

    let startX = this.playerPos.x + fwdX * 2.8 + rightX * 1.1;
    let startZ = this.playerPos.z + fwdZ * 2.8 + rightZ * 1.1;
    for (let r = 0; r < 4; r++) {
      const tx = this.worldToCell(startX), tz = this.worldToCell(startZ);
      if (tx >= 0 && tx < this.gridSize && tz >= 0 && tz < this.gridSize && this.maze[tz][tx] === 0) break;
      startX += rightX * 0.6;
      startZ += rightZ * 0.6;
    }

    mesh.position.set(startX, -0.14, startZ);
    this.levelGroup.add(mesh);
    this.encounterMesh = mesh;

    this.encounterAnim = {
      t: 0,
      duration: 0.42,
      from: new THREE.Vector3(startX, -0.14, startZ),
      to: new THREE.Vector3(landX, 0.55, landZ),
      id,
      floor,
      phase: "jump"
    };
  }

  updateEncounterAnim(dt) {
    if (!this.encounterAnim || !this.encounterMesh) return;
    const a = this.encounterAnim;
    a.t += dt;
    const p = Math.min(1, a.t / a.duration);
    const e = 1 - Math.pow(1 - p, 2);
    const x = a.from.x + (a.to.x - a.from.x) * e;
    const z = a.from.z + (a.to.z - a.from.z) * e;
    const jumpH = Math.sin(p * Math.PI) * 0.72;
    const y = a.from.y + (a.to.y - a.from.y) * e + jumpH;
    this.encounterMesh.position.set(x, y, z);
    this.encounterMesh.lookAt(this.playerPos.x, y, this.playerPos.z);
    const s = 0.65 + 0.35 * e;
    this.encounterMesh.scale.set(s, s, s);

    if (p >= 1 && a.phase === "jump") {
      a.phase = "executing";
      const { id, floor } = a;
      setTimeout(() => {
        this.emitEncounter(id, floor);
      }, 20);
    }
  }

  handleInput(type, key) {
    if (type !== "press") return;
    if (key === "SELECT") {
      if (this.isNextFloorLocked(this.floorNum)) {
        this.showLockDialog = true;
        return;
      }
      this.buildFloor(this.floorNum + 1);
      this.bios.saveState(0);
    }
  }

  /* ========================================================================
     UPDATE LOOP (ZERO-ALLOCATION, FRAME-STABILITY & SMART SHADOW CACHING)
     ======================================================================== */
  update(dt) {
    if (!dt || dt <= 0) return;

    dt = Math.min(dt, 0.033);
    const perfNow = performance.now();
    if (perfNow - this._lastRenderTime < 14.5) return;
    this._lastRenderTime = perfNow;

    const hw = this.bios.hw;
    const now = perfNow * 0.001;
    this.shaderUniforms.uTime.value = now;

    const curGX = this.worldToCell(this.playerPos.x);
    const curGZ = this.worldToCell(this.playerPos.z);

    if (this.encounterActive) {
      this.updateEncounterAnim(dt);
      this.camera.position.set(this.playerPos.x, this.playerPos.y + Math.sin(this.walkBob) * 0.022, this.playerPos.z);
      this.camera.rotation.order = "YXZ";
      this.camera.rotation.y = this.playerYaw;
      this.camera.rotation.x = 0;
      this.syncFlashlightUniforms();
      this.renderer.render(this.scene, this.camera);
      this.ctx.clearRect(0, 0, this.width, this.height);
      this.ctx.drawImage(this.glCanvas, 0, 0);
      this.drawDungeonHUD(this.ctx, now);
      return;
    }

    if (this.floorTransitionTimer > 0) {
      this.floorTransitionTimer -= dt;
      if (this.floorTransitionTimer <= 0) {
        this.buildFloor(this.floorNum + 1);
        this.bios.saveState(0);
      }
    } else {
      let targetYawVel = 0;
      const maxTurnSpeed = 2.35;
      if (hw?.isPressed("L")) targetYawVel += maxTurnSpeed;
      if (hw?.isPressed("R")) targetYawVel -= maxTurnSpeed;

      const rotSmooth = 1 - Math.exp(-18 * dt);
      this.yawVel += (targetYawVel - this.yawVel) * rotSmooth;
      this.playerYaw += this.yawVel * dt;

      let forwardInput = 0, strafeInput = 0;
      if (hw?.isPressed("UP"))    forwardInput += 1;
      if (hw?.isPressed("DOWN"))  forwardInput -= 1;
      if (hw?.isPressed("RIGHT")) strafeInput += 1;
      if (hw?.isPressed("LEFT"))  strafeInput -= 1;

      let targetVx = 0, targetVz = 0;
      if (forwardInput !== 0 || strafeInput !== 0) {
        const mag = Math.hypot(forwardInput, strafeInput);
        const fNorm = forwardInput / mag;
        const sNorm = strafeInput / mag;
        const maxSpeed = 2.85;
        const sinY = Math.sin(this.playerYaw);
        const cosY = Math.cos(this.playerYaw);
        targetVx = (-sinY * fNorm + cosY * sNorm) * maxSpeed;
        targetVz = (-cosY * fNorm - sinY * sNorm) * maxSpeed;
      }

      const moveSmooth = 1 - Math.exp(-16 * dt);
      this.playerVel.x += (targetVx - this.playerVel.x) * moveSmooth;
      this.playerVel.z += (targetVz - this.playerVel.z) * moveSmooth;

      const stepX = this.playerVel.x * dt;
      const stepZ = this.playerVel.z * dt;
      if (this.canWalkAt(this.playerPos.x + stepX, this.playerPos.z)) this.playerPos.x += stepX;
      else this.playerVel.x = 0;

      if (this.canWalkAt(this.playerPos.x, this.playerPos.z + stepZ)) this.playerPos.z += stepZ;
      else this.playerVel.z = 0;

      const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      if (horizSpeed > 0.15) {
        this.walkBob += dt * (horizSpeed * 3.4);
      } else {
        this.walkBob *= Math.pow(0.05, dt);
        if (Math.abs(this.walkBob) < 0.001) this.walkBob = 0;
      }

      this.revealMapAroundPlayer(false);
      this.checkStepEncounter();

      // Cek jarak dengan gerbang next floor (terbuka vs terkunci)
      const distToDoor = Math.hypot(this.playerPos.x - this.doorPos.x, this.playerPos.z - this.doorPos.z);
      if (this.doorLocked) {
        this.showLockDialog = distToDoor < 1.15;
      } else {
        this.showLockDialog = false;
        if (distToDoor < 0.55) this.floorTransitionTimer = 0.45;
      }
    }

    const bobOffset = Math.sin(this.walkBob) * 0.022;
    this.camera.position.set(this.playerPos.x, this.playerPos.y + bobOffset, this.playerPos.z);
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = this.playerYaw;
    this.camera.rotation.x = 0;
    this.camera.updateMatrixWorld();

    this.syncFlashlightUniforms();

    this.skyDome.position.set(this.playerPos.x, 0, this.playerPos.z);
    this.stars.position.set(this.playerPos.x, 0, this.playerPos.z);

    if (
      curGX !== this._lastShadowX ||
      curGZ !== this._lastShadowZ ||
      Math.abs(this.playerYaw - this._lastShadowYaw) > 0.22
    ) {
      this._lastShadowX = curGX;
      this._lastShadowZ = curGZ;
      this._lastShadowYaw = this.playerYaw;
      this.renderer.shadowMap.needsUpdate = true;
    }

    // Animasi pintu putih vs X besar kedap-kedip merah putih saat terkunci
    if (this.doorLocked && this.lockedXMat && this.doorLight) {
      const isRedPhase = Math.floor(now * 4.5) % 2 === 0;
      if (isRedPhase) {
        this.lockedXMat.color.setHex(0xff1e1e);
        this.doorLight.color.setHex(0xff2a2a);
        this.doorLight.intensity = 3.6;
      } else {
        this.lockedXMat.color.setHex(0xffffff);
        this.doorLight.color.setHex(0xffffff);
        this.doorLight.intensity = 4.0;
      }
    } else if (this.doorLight && this.portalMat) {
      const pulse = 0.5 + 0.5 * Math.sin(now * 4.5);
      this.doorLight.intensity = 2.6 + pulse * 1.6;
      const v = 0.86 + pulse * 0.14;
      this.portalMat.color.setRGB(v, v, 1.0);
    }

    this.renderer.render(this.scene, this.camera);
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.ctx.drawImage(this.glCanvas, 0, 0);
    this.drawDungeonHUD(this.ctx, now);
  }

  syncFlashlightUniforms() {
    this.flashlight.getWorldPosition(this._flashWorldPos);
    this.flashTarget.getWorldPosition(this._flashWorldDir);
    this._flashWorldDir.sub(this._flashWorldPos).normalize();
    this.shaderUniforms.uFlashPos.value.copy(this._flashWorldPos);
    this.shaderUniforms.uFlashDir.value.copy(this._flashWorldDir);
  }

  drawDungeonHUD(ctx, now) {
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(6, 6, 46, 15);
    ctx.strokeStyle = "#3a4f6b";
    ctx.lineWidth = 1;
    ctx.strokeRect(6.5, 6.5, 45, 14);

    ctx.fillStyle = "#dce8ff";
    ctx.font = "bold 9px monospace";
    ctx.textBaseline = "middle";
    ctx.fillText(`B1F-${this.floorNum}`, 11, 13.5);

    this.drawScrollingAutomap(ctx, now);

    if (this.floorTransitionTimer > 0) {
      const alpha = Math.min(1, (0.45 - this.floorTransitionTimer) / 0.35);
      ctx.fillStyle = `rgba(3,6,12,${alpha})`;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`DESCENDING TO F${this.floorNum + 1}...`, this.width / 2, this.height / 2);
      ctx.textAlign = "left";
    }

    // Dialog ketika mendekati X besar terkunci
    if (this.showLockDialog) {
      const boxW = 256;
      const boxH = 26;
      const boxX = Math.floor((this.width - boxW) / 2);
      const boxY = this.height - boxH - 8;

      ctx.fillStyle = "rgba(6, 10, 18, 0.90)";
      ctx.fillRect(boxX, boxY, boxW, boxH);

      const blinkRed = Math.floor(now * 4.5) % 2 === 0;
      ctx.strokeStyle = blinkRed ? "#ef4444" : "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 8px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.lockDialogText, this.width / 2, boxY + boxH / 2);
      ctx.textAlign = "left";
    }
  }

  drawScrollingAutomap(ctx, now) {
    const N = this.gridSize, cellPx = 4, boxSize = 68, boxX = this.width - boxSize - 6, boxY = 6;
    ctx.fillStyle = "rgba(0,0,0,0.78)";
    ctx.fillRect(boxX, boxY, boxSize, boxSize);
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxSize - 1, boxSize - 1);

    ctx.save();
    ctx.beginPath();
    ctx.rect(boxX + 1, boxY + 1, boxSize - 2, boxSize - 2);
    ctx.clip();

    const halfGrid = Math.floor(N / 2);
    const playerMapX = (this.playerPos.x + halfGrid + 0.5) * cellPx;
    const playerMapZ = (this.playerPos.z + halfGrid + 0.5) * cellPx;
    const originX = boxX + boxSize * 0.5 - playerMapX;
    const originY = boxY + boxSize * 0.5 - playerMapZ;

    const minCellX = Math.max(0, Math.floor((boxX - originX) / cellPx) - 1);
    const maxCellX = Math.min(N - 1, Math.ceil((boxX + boxSize - originX) / cellPx) + 1);
    const minCellZ = Math.max(0, Math.floor((boxY - originY) / cellPx) - 1);
    const maxCellZ = Math.min(N - 1, Math.ceil((boxY + boxSize - originY) / cellPx) + 1);

    for (let z = minCellZ; z <= maxCellZ; z++) {
      for (let x = minCellX; x <= maxCellX; x++) {
        const status = this.exploredGrid[z * N + x];
        if (status === 0 || this.maze[z][x] !== 1) continue;
        const sx = Math.round(originX + x * cellPx);
        const sy = Math.round(originY + z * cellPx);
        ctx.fillStyle = status === 2 ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)";
        ctx.fillRect(sx, sy, cellPx, cellPx);
      }
    }

    ctx.fillStyle = "rgba(255,255,255,0.92)";
    for (let z = minCellZ; z <= maxCellZ; z++) {
      for (let x = minCellX; x <= maxCellX; x++) {
        if (this.exploredGrid[z * N + x] === 0 || this.maze[z][x] !== 1) continue;
        const sx = Math.round(originX + x * cellPx);
        const sy = Math.round(originY + z * cellPx);
        if (z === 0 || this.maze[z - 1][x] !== 1) ctx.fillRect(sx, sy, cellPx, 1);
        if (z === N - 1 || this.maze[z + 1][x] !== 1) ctx.fillRect(sx, sy + cellPx - 1, cellPx, 1);
        if (x === 0 || this.maze[z][x - 1] !== 1) ctx.fillRect(sx, sy, 1, cellPx);
        if (x === N - 1 || this.maze[z][x + 1] !== 1) ctx.fillRect(sx + cellPx - 1, sy, 1, cellPx);
      }
    }

    const doorGx = this.worldToCell(this.doorPos.x);
    const doorGz = this.worldToCell(this.doorPos.z);
    if (doorGx >= 0 && doorGx < N && doorGz >= 0 && doorGz < N && this.exploredGrid[doorGz * N + doorGx] > 0) {
      const dx = Math.round(originX + doorGx * cellPx);
      const dy = Math.round(originY + doorGz * cellPx);

      if (this.doorLocked) {
        const blinkRed = Math.floor(now * 4.5) % 2 === 0;
        ctx.fillStyle = blinkRed ? "rgba(239,68,68,0.45)" : "rgba(255,255,255,0.45)";
        ctx.fillRect(dx - 1, dy - 1, cellPx + 2, cellPx + 2);
        ctx.fillStyle = blinkRed ? "#ef4444" : "#ffffff";
        ctx.fillRect(dx + 1, dy + 1, cellPx - 2, cellPx - 2);
      } else {
        const pulse = 0.5 + 0.5 * Math.sin(now * 5.0);
        ctx.fillStyle = `rgba(255,255,255,${0.32 + pulse * 0.45})`;
        ctx.fillRect(dx - 1, dy - 1, cellPx + 2, cellPx + 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(dx + 1, dy + 1, cellPx - 2, cellPx - 2);
      }
    }

    const centerX = boxX + boxSize * 0.5;
    const centerY = boxY + boxSize * 0.5;
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(-this.playerYaw);
    ctx.fillStyle = "#ffe066";
    ctx.beginPath();
    ctx.moveTo(0, -3.5);
    ctx.lineTo(-2.4, 2.5);
    ctx.lineTo(2.4, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  getSourceCanvas() { return this.compositeCanvas; }

  destroy() {
    this.finishEncounter();
    this.soilTexture?.dispose();
    this.soilNormalMap?.dispose();
    this.soilRoughMap?.dispose();
    this.terrainMaterial?.dispose();
    this.waterMaterial?.dispose();
    this.reedMaterial?.dispose();
    this.skyDome?.geometry?.dispose();
    this.skyDome?.material?.dispose();
    this.stars?.geometry?.dispose();
    this.stars?.material?.dispose();
    this.renderer.dispose();
  }
}
