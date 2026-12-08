/* ==========================================================================
   HospitalScene.js — Tempat Kunjungan: RS Putih (3D Lorong + FacilityWindow)
   - Berbagi sistem UI Mac OS X 1 Aqua Glass via FacilityWindow.js
   - Setiap action memakan waktu 15–25 menit di PlayerSystem
   ========================================================================== */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { PlayerSystem } from "./PlayerSystem.js";
import { FacilityWindow } from "./FacilityWindow.js";

export class HospitalScene {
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

    // Posisi & gerak FPS di lorong
    this.playerPos = new THREE.Vector3(0, 1.6, 7.5);
    this.playerYaw = 0;
    this.yawVel = 0;
    this.vel = new THREE.Vector3();
    this.walkBob = 0;

    // Shared Mac OS X 1 Aqua Glass Window
    this.ui = new FacilityWindow(this.bios, this.player, {
      title: "RS Putih",
      defaultMsg: "PILIH LAYANAN MEDIS",
      items: [
        { id: "check",   label: "CEK KONDISI",  cost: 0,  mins: 15 },
        { id: "therapy", label: "TERAPI PULIH", cost: 40, mins: 25 },
        { id: "vitamin", label: "BELI VITAMIN", cost: 30, mins: 15 },
        { id: "medkit",  label: "BELI MEDKIT",  cost: 80, mins: 20 },
        { id: "exit",    label: "KELUAR RS",    cost: 0,  mins: 0, type: "EXIT" }
      ],
      onAction: (item, player) => this.handleMedicalAction(item, player),
      onExit: () => this.exitHospital()
    });

    this.setupThree();
  }

  setOnExit(callback) {
    this.onExitHandler = typeof callback === "function" ? callback : null;
  }

  /* ========================================================================
     LOGIKA ACTION RS PUTIH (15–25 MENIT PER ACTION)
     ======================================================================== */
  handleMedicalAction(item, player) {
    if (item.id === "check") {
      return {
        ok: true,
        mins: 15,
        message: `LV.${player.level} HP:${player.health}/${player.basehp}`
      };
    }

    if (item.id === "therapy") {
      if (player.health >= player.basehp) {
        return { ok: false, message: "HP SUDAH PENUH!" };
      }
      if (!player.subIDC(item.cost)) {
        return { ok: false, message: `IDC KURANG! BUTUH ${item.cost}` };
      }
      player.healFull();
      return { ok: true, mins: 25, message: "TERAPI OK! HP FULL" };
    }

    if (item.id === "vitamin") {
      if (!player.subIDC(item.cost)) {
        return { ok: false, message: `IDC KURANG! BUTUH ${item.cost}` };
      }
      player.addItem("vitamin", 1, { name: "Vitamin", type: "CONSUMABLE" });
      player.heal(15);
      return { ok: true, mins: 15, message: "VITAMIN +1 & HP+15" };
    }

    if (item.id === "medkit") {
      if (!player.subIDC(item.cost)) {
        return { ok: false, message: `IDC KURANG! BUTUH ${item.cost}` };
      }
      player.addItem("medkit", 1, { name: "Medkit", type: "CONSUMABLE" });
      return { ok: true, mins: 20, message: `MEDKIT +1 (TOT:${player.getItemCount("medkit")})` };
    }

    return null;
  }

  /* ========================================================================
     THREE.JS — LORONG RS PUTIH BERSIH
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

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe6edf2);
    this.scene.fog = new THREE.Fog(0xe6edf2, 7, 24);

    this.camera = new THREE.PerspectiveCamera(66, this.width / this.height, 0.1, 36);
    this.scene.add(this.camera);

    const wallMat = new THREE.MeshBasicMaterial({ color: 0xe3ebef });
    const ceilMat = new THREE.MeshBasicMaterial({ color: 0xf4f7f9 });
    const floorMat = new THREE.MeshBasicMaterial({ color: 0xcbd5dc });
    const plinthMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
    const doorMat = new THREE.MeshBasicMaterial({ color: 0x8fa3b0 });
    const frameMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    this.corridor = new THREE.Group();
    this.scene.add(this.corridor);

    const length = 30;
    const centerZ = -5;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, length), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, centerZ);
    this.corridor.add(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(4, length), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, 3.2, centerZ);
    this.corridor.add(ceil);

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(length, 3.2), wallMat);
      wall.rotation.y = side * (-Math.PI / 2);
      wall.position.set(side * 2.0, 1.6, centerZ);
      this.corridor.add(wall);

      const plinth = new THREE.Mesh(new THREE.PlaneGeometry(length, 0.14), plinthMat);
      plinth.rotation.y = side * (-Math.PI / 2);
      plinth.position.set(side * 1.99, 0.07, centerZ);
      this.corridor.add(plinth);
    }

    for (let z = 4; z >= -14; z -= 6) {
      for (const side of [-1, 1]) {
        const frame = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 2.18), frameMat);
        frame.rotation.y = side * (-Math.PI / 2);
        frame.position.set(side * 1.975, 1.09, z);
        this.corridor.add(frame);

        const door = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 2.1), doorMat);
        door.rotation.y = side * (-Math.PI / 2);
        door.position.set(side * 1.965, 1.05, z);
        this.corridor.add(door);
      }

      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 1.8), lampMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(0, 3.18, z);
      this.corridor.add(lamp);
    }

    const endWall = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 3.2),
      new THREE.MeshBasicMaterial({ color: 0xdbe4ea })
    );
    endWall.position.set(0, 1.6, -20);
    this.corridor.add(endWall);

    const endGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 2.3),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    endGlass.position.set(0, 1.15, -19.98);
    this.corridor.add(endGlass);
  }

  /* ========================================================================
     INPUT & EXIT
     ======================================================================== */
  handleInput(type, key) {
    this.ui.handleInput(type, key);
  }

  exitHospital() {
    if (typeof window !== "undefined" && window.dispatchEvent) {
      window.dispatchEvent(new CustomEvent("place:exit", { detail: { place: "hospital" } }));
    }
    if (this.onExitHandler) {
      this.onExitHandler();
    } else {
      this.ui.close("KELUAR DARI RS PUTIH");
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

      const speed = 3.0;
      const sinY = Math.sin(this.playerYaw);
      const cosY = Math.cos(this.playerYaw);
      const tx = (-sinY * fwd + cosY * str) * speed;
      const tz = (-cosY * fwd - sinY * str) * speed;

      this.vel.x += (tx - this.vel.x) * (1 - Math.exp(-12 * dt));
      this.vel.z += (tz - this.vel.z) * (1 - Math.exp(-12 * dt));

      this.playerPos.x = Math.max(-1.45, Math.min(1.45, this.playerPos.x + this.vel.x * dt));
      this.playerPos.z = Math.max(-18.0, Math.min(8.5, this.playerPos.z + this.vel.z * dt));

      const spd = Math.hypot(this.vel.x, this.vel.z);
      if (spd > 0.2) this.walkBob += dt * spd * 3.2;
    }

    this.camera.position.set(
      this.playerPos.x,
      this.playerPos.y + Math.sin(this.walkBob) * 0.025,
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
