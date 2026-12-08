/* ==========================================================================
   PasarScene.js — Tempat Kunjungan: Pasar Pagi (3D + FacilityWindow)
   - Berbagi sistem UI Mac OS X 1 Aqua Glass via FacilityWindow.js
   - Setiap action belanja memakan waktu 15–25 menit di PlayerSystem
   ========================================================================== */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { PlayerSystem } from "./PlayerSystem.js";
import { FacilityWindow } from "./FacilityWindow.js";

export class PasarScene {
  constructor(bios, playerSystem = null, options = {}) {
    this.bios = bios;
    this.width = bios.width;
    this.height = bios.height;

    if (playerSystem && typeof playerSystem.subIDC === "function") {
      this.player = playerSystem;
    } else {
      if (playerSystem && typeof playerSystem === "object") options = playerSystem;
      this.player = new PlayerSystem(bios);
    }

    this.onExitHandler = typeof options.onExit === "function" ? options.onExit : null;

    this.compositeCanvas = document.createElement("canvas");
    this.compositeCanvas.width = this.width;
    this.compositeCanvas.height = this.height;
    this.ctx = this.compositeCanvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;

    this.glCanvas = document.createElement("canvas");
    this.glCanvas.width = this.width;
    this.glCanvas.height = this.height;

    // Posisi FPS di jalan tanah pasar
    this.playerPos = new THREE.Vector3(0, 1.6, 9.0);
    this.playerYaw = 0;
    this.yawVel = 0;
    this.vel = new THREE.Vector3();
    this.walkBob = 0;

    // Shared Mac OS X 1 Aqua Glass Window
    this.ui = new FacilityWindow(this.bios, this.player, {
      title: "Pasar Pagi",
      defaultMsg: "SILAKAN BELANJA",
      items: [
        { id: "buah",      name: "Buah Segar",  label: "BELI BUAH",    cost: 20, mins: 15, itemType: "FOOD"     },
        { id: "sayur",     name: "Sayur Segar", label: "BELI SAYUR",   cost: 15, mins: 15, itemType: "FOOD"     },
        { id: "bumbu",     name: "Bumbu Dapur", label: "BELI BUMBU",   cost: 25, mins: 20, itemType: "MATERIAL" },
        { id: "peralatan", name: "Peralatan",   label: "BELI ALAT",    cost: 50, mins: 25, itemType: "TOOL"     },
        { id: "exit",      name: "Keluar",      label: "KELUAR PASAR", cost: 0,  mins: 0,  type: "EXIT"         }
      ],
      onAction: (item, player) => this.handleShopAction(item, player),
      onExit: () => this.exitPasar()
    });

    this.setupThree();
  }

  setOnExit(callback) {
    this.onExitHandler = typeof callback === "function" ? callback : null;
  }

  /* ========================================================================
     LOGIKA ACTION BELANJA PASAR PAGI (15–25 MENIT PER ACTION)
     ======================================================================== */
  handleShopAction(item, player) {
    if (!player.subIDC(item.cost)) {
      return { ok: false, message: `IDC KURANG! BUTUH ${item.cost}` };
    }

    player.addItem(item.id, 1, { name: item.name, type: item.itemType });
    const qty = player.getItemCount(item.id);
    return {
      ok: true,
      mins: item.mins,
      message: `${item.id.toUpperCase()} +1 (TOT:${qty})`
    };
  }

  /* ========================================================================
     KETINGGIAN TANAH & TEKSTUR PASAR PAGI
     ======================================================================== */
  getGroundHeight(x, z) {
    const rippleA = Math.sin(x * 1.15 + z * 0.45) * 0.022;
    const rippleB = Math.cos(x * 0.65 - z * 0.85) * 0.016;
    const micro = Math.sin(x * 2.7 + z * 2.3) * 0.008;
    const edgeDist = Math.max(0, Math.abs(x) - 4.2);
    const edgeBank = Math.min(0.24, edgeDist * 0.045);
    return rippleA + rippleB + micro + edgeBank;
  }

  makeBrownSandGravelTextures() {
    const size = 256;
    const colorCanvas = document.createElement("canvas");
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cg = colorCanvas.getContext("2d");

    const bumpCanvas = document.createElement("canvas");
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bg = bumpCanvas.getContext("2d");

    cg.fillStyle = "#6e4e35";
    cg.fillRect(0, 0, size, size);
    bg.fillStyle = "#7a7a7a";
    bg.fillRect(0, 0, size, size);

    const sandTones = [
      "rgba(182, 148, 104, 0.34)",
      "rgba(164, 130, 88, 0.30)",
      "rgba(198, 166, 120, 0.24)",
      "rgba(92, 63, 40, 0.32)"
    ];
    for (let i = 0; i < 140; i++) {
      const sx = Math.random() * size;
      const sy = Math.random() * size;
      const sr = 8 + Math.random() * 24;
      const grad = cg.createRadialGradient(sx, sy, 1, sx, sy, sr);
      grad.addColorStop(0, sandTones[i % sandTones.length]);
      grad.addColorStop(1, "rgba(110, 78, 53, 0)");
      cg.fillStyle = grad;
      cg.beginPath();
      cg.arc(sx, sy, sr, 0, Math.PI * 2);
      cg.fill();
    }

    for (let i = 0; i < 3200; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const r = Math.random();
      if (r < 0.45) {
        cg.fillStyle = "rgba(205, 175, 130, 0.28)";
        bg.fillStyle = "rgba(160, 160, 160, 0.35)";
      } else if (r < 0.8) {
        cg.fillStyle = "rgba(74, 50, 32, 0.30)";
        bg.fillStyle = "rgba(95, 95, 95, 0.35)";
      } else {
        cg.fillStyle = "rgba(148, 116, 82, 0.26)";
        bg.fillStyle = "rgba(135, 135, 135, 0.30)";
      }
      cg.fillRect(px, py, 1.5, 1.5);
      bg.fillRect(px, py, 1.5, 1.5);
    }

    const pebbleColors = ["#8f877d", "#756d63", "#a69c8e", "#5c5349", "#b5aa99"];
    for (let i = 0; i < 165; i++) {
      const kx = Math.random() * size;
      const ky = Math.random() * size;
      const kw = 1.8 + Math.random() * 2.8;
      const kh = 1.4 + Math.random() * 2.2;

      cg.fillStyle = "rgba(38, 25, 16, 0.45)";
      cg.fillRect(kx + 0.6, ky + 0.8, kw, kh);
      cg.fillStyle = pebbleColors[i % pebbleColors.length];
      cg.fillRect(kx, ky, kw, kh);
      cg.fillStyle = "rgba(235, 225, 210, 0.35)";
      cg.fillRect(kx, ky, kw, 0.8);

      bg.fillStyle = "#d8d8d8";
      bg.fillRect(kx, ky, kw, kh);
    }

    const mapTex = new THREE.CanvasTexture(colorCanvas);
    mapTex.wrapS = mapTex.wrapT = THREE.RepeatWrapping;
    mapTex.repeat.set(9, 12);
    mapTex.colorSpace = THREE.SRGBColorSpace;

    const bumpTex = new THREE.CanvasTexture(bumpCanvas);
    bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
    bumpTex.repeat.set(9, 12);

    return { mapTex, bumpTex };
  }

  makeTarpTex(baseHex, stripeHex) {
    const c = document.createElement("canvas");
    c.width = 32;
    c.height = 32;
    const g = c.getContext("2d");

    g.fillStyle = baseHex;
    g.fillRect(0, 0, 32, 32);
    g.fillStyle = stripeHex;
    g.fillRect(0, 0, 32, 5);
    g.fillRect(0, 16, 32, 5);

    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /* ========================================================================
     THREE.JS — DUNIA 3D PASAR PAGI
     ======================================================================== */
  setupThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.glCanvas,
      antialias: false,
      powerPreference: "high-performance"
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9ec5e6);
    this.scene.fog = new THREE.FogExp2(0xc4d7e6, 0.025);

    this.camera = new THREE.PerspectiveCamera(65, this.width / this.height, 0.1, 55);
    this.scene.add(this.camera);

    const hemiLight = new THREE.HemisphereLight(0xcce7ff, 0x6e4e35, 0.78);
    hemiLight.position.set(0, 20, 0);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff0d4, 2.25);
    sunLight.position.set(12, 20, 10);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 52;
    sunLight.shadow.camera.left = -15;
    sunLight.shadow.camera.right = 15;
    sunLight.shadow.camera.top = 18;
    sunLight.shadow.camera.bottom = -32;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    this.scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xffdfba, 0.42);
    fillLight.position.set(-10, 8, -12);
    this.scene.add(fillLight);

    this.buildUnevenEarthGround();
    this.buildCleanStalls();
    this.buildLushBorderTrees();
  }

  buildUnevenEarthGround() {
    const { mapTex, bumpTex } = this.makeBrownSandGravelTextures();
    const groundGeo = new THREE.PlaneGeometry(34, 48, 48, 64);
    groundGeo.rotateX(-Math.PI / 2);

    const posAttr = groundGeo.attributes.position;
    const centerZ = -10;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i) + centerZ;
      posAttr.setY(i, this.getGroundHeight(vx, vz));
    }
    posAttr.needsUpdate = true;
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      map: mapTex,
      bumpMap: bumpTex,
      bumpScale: 0.032,
      roughness: 0.92,
      metalness: 0.02
    });

    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.set(0, 0, centerZ);
    groundMesh.receiveShadow = true;
    this.scene.add(groundMesh);
  }

  buildCleanStalls() {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.88 });
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x8c5832, roughness: 0.85 });

    const tarpMats = [
      new THREE.MeshStandardMaterial({ map: this.makeTarpTex("#2563eb", "#dbeafe"), roughness: 0.72 }),
      new THREE.MeshStandardMaterial({ map: this.makeTarpTex("#d97706", "#fef3c7"), roughness: 0.72 }),
      new THREE.MeshStandardMaterial({ map: this.makeTarpTex("#15803d", "#dcfce7"), roughness: 0.72 })
    ];

    const crateColors = [0xdc2626, 0x16a34a, 0xd97706, 0xeab308];
    const crateMats = crateColors.map((hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65 }));

    const tableGeo = new THREE.BoxGeometry(1.6, 0.78, 2.2);
    const postGeo = new THREE.BoxGeometry(0.08, 2.22, 0.08);
    const roofGeo = new THREE.BoxGeometry(1.92, 0.08, 2.52);
    const crateGeo = new THREE.BoxGeometry(0.55, 0.22, 0.55);

    let idx = 0;
    for (let z = 5; z >= -23; z -= 6.5) {
      for (const side of [-1, 1]) {
        const sx = side * 2.95;
        const baseGroundY = this.getGroundHeight(sx, z);

        const stall = new THREE.Group();
        stall.position.set(sx, baseGroundY - 0.04, z);

        const table = new THREE.Mesh(tableGeo, tableMat);
        table.position.set(0, 0.39, 0);
        table.castShadow = true;
        table.receiveShadow = true;
        stall.add(table);

        for (const [px, pz] of [[-0.74, -1.04], [0.74, -1.04], [-0.74, 1.04], [0.74, 1.04]]) {
          const post = new THREE.Mesh(postGeo, woodMat);
          post.position.set(px, 1.11, pz);
          post.castShadow = true;
          stall.add(post);
        }

        const roof = new THREE.Mesh(roofGeo, tarpMats[idx % tarpMats.length]);
        roof.position.set(0, 2.22, 0);
        roof.castShadow = true;
        roof.receiveShadow = true;
        stall.add(roof);

        for (let c = -1; c <= 1; c++) {
          const crate = new THREE.Mesh(crateGeo, crateMats[(idx + c + 4) % crateMats.length]);
          crate.position.set(side * -0.15, 0.89, c * 0.68);
          crate.castShadow = true;
          crate.receiveShadow = true;
          stall.add(crate);
        }

        this.scene.add(stall);
        idx++;
      }
    }
  }

  buildLushBorderTrees() {
    let seed = 4042004;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4f331c, roughness: 0.95 });
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: 0x1d4d22, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ color: 0x28632b, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x357a34, roughness: 0.82 }),
      new THREE.MeshStandardMaterial({ color: 0x468f3e, roughness: 0.80 })
    ];

    const foliageGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const bushGeo = new THREE.IcosahedronGeometry(0.85, 1);

    const spawnTallLushTree = (tx, tz, heightScale = 1.0) => {
      const gy = this.getGroundHeight(tx, tz);
      const tree = new THREE.Group();
      tree.position.set(tx, gy - 0.08, tz);

      const trunkH = (4.6 + rand() * 1.6) * heightScale;
      const trunkRBot = (0.30 + rand() * 0.10) * heightScale;
      const trunkRTop = trunkRBot * 0.58;

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(trunkRTop, trunkRBot, trunkH, 7),
        trunkMat
      );
      trunk.position.y = trunkH * 0.5;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      const crownLayers = [
        { dx: -0.95, dy: trunkH * 0.62, dz:  0.65, r: 1.55, matIdx: 0 },
        { dx:  0.95, dy: trunkH * 0.65, dz: -0.55, r: 1.50, matIdx: 0 },
        { dx:  0.15, dy: trunkH * 0.68, dz:  0.95, r: 1.45, matIdx: 1 },
        { dx: -0.75, dy: trunkH * 0.88, dz: -0.70, r: 1.65, matIdx: 1 },
        { dx:  0.80, dy: trunkH * 0.92, dz:  0.60, r: 1.60, matIdx: 2 },
        { dx:  0.00, dy: trunkH * 0.95, dz: -0.15, r: 1.75, matIdx: 2 },
        { dx: -0.45, dy: trunkH * 1.15, dz:  0.35, r: 1.40, matIdx: 3 },
        { dx:  0.45, dy: trunkH * 1.18, dz: -0.35, r: 1.35, matIdx: 3 },
        { dx:  0.00, dy: trunkH * 1.34, dz:  0.00, r: 1.25, matIdx: 3 }
      ];

      for (const cl of crownLayers) {
        const blob = new THREE.Mesh(foliageGeo, leafMats[cl.matIdx]);
        const s = cl.r * heightScale * (0.92 + rand() * 0.16);
        blob.scale.set(s, s * 0.86, s);
        blob.position.set(cl.dx * heightScale, cl.dy, cl.dz * heightScale);
        blob.rotation.set(rand() * 2, rand() * 2, rand() * 2);
        blob.castShadow = true;
        blob.receiveShadow = true;
        tree.add(blob);
      }

      this.scene.add(tree);
    };

    const spawnDenseBush = (bx, bz) => {
      const gy = this.getGroundHeight(bx, bz);
      const bush = new THREE.Mesh(bushGeo, leafMats[Math.floor(rand() * 2)]);
      const sx = 0.9 + rand() * 0.6;
      const sy = 0.65 + rand() * 0.45;
      bush.scale.set(sx, sy, sx);
      bush.position.set(bx, gy + sy * 0.42, bz);
      bush.rotation.y = rand() * Math.PI;
      bush.castShadow = true;
      bush.receiveShadow = true;
      this.scene.add(bush);
    };

    for (let z = 12; z >= -28; z -= 3.2) {
      for (const side of [-1, 1]) {
        spawnTallLushTree(side * (5.4 + rand() * 0.7), z + (rand() - 0.5) * 0.9, 0.95 + rand() * 0.25);
        spawnTallLushTree(side * (8.2 + rand() * 1.2), z - 1.5 + (rand() - 0.5) * 1.1, 1.1 + rand() * 0.3);
        spawnDenseBush(side * (4.7 + rand() * 0.5), z + 1.4);
      }
    }

    for (let x = -9; x <= 9; x += 2.6) {
      spawnTallLushTree(x + (rand() - 0.5) * 0.6, -28.5 - rand() * 1.5, 1.05 + rand() * 0.25);
      spawnDenseBush(x, -26.8 - rand() * 0.6);
    }
  }

  /* ========================================================================
     INPUT & EXIT
     ======================================================================== */
  handleInput(type, key) {
    this.ui.handleInput(type, key);
  }

  exitPasar() {
    if (typeof window !== "undefined" && window.dispatchEvent) {
      window.dispatchEvent(new CustomEvent("place:exit", { detail: { place: "pasar" } }));
    }
    if (this.onExitHandler) {
      this.onExitHandler();
    } else {
      this.ui.close("KELUAR DARI PASAR PAGI");
    }
  }

  /* ========================================================================
     UPDATE LOOP
     ======================================================================== */
  update(dt) {
    if (!dt || dt <= 0) return;
    dt = Math.min(dt, 0.033);
    this.ui.update(dt);

    const hw = this.bios.hw;
    if (!this.ui.isOpen && hw) {
      let turn = 0;
      if (hw.isPressed("L")) turn += 2.2;
      if (hw.isPressed("R")) turn -= 2.2;
      this.yawVel += (turn - this.yawVel) * (1 - Math.exp(-14 * dt));
      this.playerYaw += this.yawVel * dt;

      let fwd = 0;
      let str = 0;
      if (hw.isPressed("UP")) fwd += 1;
      if (hw.isPressed("DOWN")) fwd -= 1;
      if (hw.isPressed("RIGHT")) str += 1;
      if (hw.isPressed("LEFT")) str -= 1;

      const speed = 3.2;
      const sinY = Math.sin(this.playerYaw);
      const cosY = Math.cos(this.playerYaw);
      const tx = (-sinY * fwd + cosY * str) * speed;
      const tz = (-cosY * fwd - sinY * str) * speed;

      this.vel.x += (tx - this.vel.x) * (1 - Math.exp(-12 * dt));
      this.vel.z += (tz - this.vel.z) * (1 - Math.exp(-12 * dt));

      this.playerPos.x = Math.max(-1.65, Math.min(1.65, this.playerPos.x + this.vel.x * dt));
      this.playerPos.z = Math.max(-24.5, Math.min(10.0, this.playerPos.z + this.vel.z * dt));

      const spd = Math.hypot(this.vel.x, this.vel.z);
      if (spd > 0.2) this.walkBob += dt * spd * 3.2;
    }

    const groundY = this.getGroundHeight(this.playerPos.x, this.playerPos.z);
    this.camera.position.set(
      this.playerPos.x,
      1.6 + groundY + Math.sin(this.walkBob) * 0.025,
      this.playerPos.z
    );
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = this.playerYaw;
    this.camera.rotation.x = 0;

    this.renderer.render(this.scene, this.camera);

    this.ctx.clearRect(0, 0, this.width, this.height);
    this.ctx.drawImage(this.glCanvas, 0, 0);
    this.ui.render(this.ctx, this.width, this.height);
  }

  getSourceCanvas() {
    return this.compositeCanvas;
  }

  destroy() {
    this.renderer.dispose();
  }
}
