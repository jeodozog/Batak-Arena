import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { TableSceneKey } from '../data/tableAtmosphere';

interface Props {
  sceneKey: TableSceneKey;
  isTurnSouth?: boolean;
}

const SCENE_PALETTE: Record<
  TableSceneKey,
  {
    clothBg: string;
    lineA: string;
    lineB: string;
    railColor: number;
    lampColor: number;
    lampIntensity: number;
  }
> = {
  student_flat: {
    clothBg: '#6b282b',
    lineA: 'rgba(255, 248, 220, 0.22)',
    lineB: 'rgba(245, 158, 11, 0.28)',
    railColor: 0x4a2e1b,
    lampColor: 0xffd28a,
    lampIntensity: 2.2,
  },
  neighborhood_cafe: {
    clothBg: '#0f5c41',
    lineA: 'rgba(209, 250, 229, 0.16)',
    lineB: 'rgba(52, 211, 153, 0.22)',
    railColor: 0x3a2113,
    lampColor: 0xffe4b5,
    lampIntensity: 1.9,
  },
  turkish_casino: {
    clothBg: '#2e1463',
    lineA: 'rgba(253, 224, 71, 0.2)',
    lineB: 'rgba(245, 158, 11, 0.28)',
    railColor: 0x2b140c,
    lampColor: 0xfde68a,
    lampIntensity: 2.4,
  },
  emerald: {
    clothBg: '#0b4f39',
    lineA: 'rgba(167, 243, 208, 0.16)',
    lineB: 'rgba(16, 185, 129, 0.22)',
    railColor: 0x2f1d12,
    lampColor: 0xd1fae5,
    lampIntensity: 1.8,
  },
  navy: {
    clothBg: '#172554',
    lineA: 'rgba(191, 219, 254, 0.16)',
    lineB: 'rgba(251, 191, 36, 0.24)',
    railColor: 0x1e293b,
    lampColor: 0xfef3c7,
    lampIntensity: 2.0,
  },
  burgundy: {
    clothBg: '#4c0519',
    lineA: 'rgba(254, 205, 211, 0.18)',
    lineB: 'rgba(251, 191, 36, 0.25)',
    railColor: 0x3b0d18,
    lampColor: 0xfde68a,
    lampIntensity: 2.1,
  },
  las_vegas: {
    clothBg: '#3b0764',
    lineA: 'rgba(253, 224, 71, 0.22)',
    lineB: 'rgba(244, 114, 182, 0.2)',
    railColor: 0x271238,
    lampColor: 0xfde047,
    lampIntensity: 2.5,
  },
};

function createPlaidTexture(palette: (typeof SCENE_PALETTE)[TableSceneKey]) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  ctx.fillStyle = palette.clothBg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = palette.lineA;
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  ctx.fillStyle = palette.lineB;
  for (let i = 0; i < 256; i += 64) {
    ctx.fillRect(i, 0, 10, 256);
    ctx.fillRect(0, i, 256, 10);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function StudentFlatTable3D({ sceneKey, isTurnSouth = false }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const turnRef = useRef(isTurnSouth);
  turnRef.current = isTurnSouth;

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const palette = SCENE_PALETTE[sceneKey] ?? SCENE_PALETTE.student_flat;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 7.2, 5.2);
    camera.lookAt(0, 0, 0.1);

    const ambient = new THREE.AmbientLight(0xffffff, 0.65);
    scene.add(ambient);

    const lampLight = new THREE.PointLight(
      palette.lampColor,
      palette.lampIntensity,
      16,
      1.6,
    );
    lampLight.position.set(1.6, 4.6, 1.2);
    lampLight.castShadow = true;
    lampLight.shadow.mapSize.set(512, 512);
    scene.add(lampLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.35);
    fillLight.position.set(-3, 5, -2);
    scene.add(fillLight);

    const clothTex = createPlaidTexture(palette);
    const tableGroup = new THREE.Group();

    // Masa üstü (ekose örtü)
    const topGeo = new THREE.BoxGeometry(5.2, 0.22, 7.2);
    const topMat = new THREE.MeshStandardMaterial({
      map: clothTex,
      roughness: 0.88,
      metalness: 0.04,
    });
    const topMesh = new THREE.Mesh(topGeo, topMat);
    topMesh.receiveShadow = true;
    tableGroup.add(topMesh);

    // Ahşap kenar çerçevesi
    const railMat = new THREE.MeshStandardMaterial({
      color: palette.railColor,
      roughness: 0.62,
      metalness: 0.12,
    });
    const railThickness = 0.22;
    const railHeight = 0.34;

    const northSouthRailGeo = new THREE.BoxGeometry(5.64, railHeight, railThickness);
    const northRail = new THREE.Mesh(northSouthRailGeo, railMat);
    northRail.position.set(0, 0.05, -3.65);
    const southRail = new THREE.Mesh(northSouthRailGeo, railMat);
    southRail.position.set(0, 0.05, 3.65);

    const eastWestRailGeo = new THREE.BoxGeometry(railThickness, railHeight, 7.52);
    const westRail = new THREE.Mesh(eastWestRailGeo, railMat);
    westRail.position.set(-2.71, 0.05, 0);
    const eastRail = new THREE.Mesh(eastWestRailGeo, railMat);
    eastRail.position.set(2.71, 0.05, 0);

    tableGroup.add(northRail, southRail, westRail, eastRail);

    // Öğrenci evi masa detayı: sol-üst köşede seramik kupa
    const mugMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.35,
    });
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.21, 0.42, 18),
      mugMat,
    );
    mug.position.set(-2.05, 0.32, -2.85);
    mug.castShadow = true;
    tableGroup.add(mug);

    // Orta el halkası (ince parlak çizgi)
    const ringGeo = new THREE.RingGeometry(0.96, 1.03, 40);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });
    const centerRing = new THREE.Mesh(ringGeo, ringMat);
    centerRing.rotation.x = -Math.PI / 2;
    centerRing.position.set(0, 0.12, 0);
    tableGroup.add(centerRing);

    scene.add(tableGroup);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Çok hafif canlılık: lamba titremesi ve mikro kamera nefesi
      lampLight.intensity =
        palette.lampIntensity + Math.sin(t * 2.1) * 0.08;
      centerRing.material.opacity = turnRef.current
        ? 0.48 + Math.sin(t * 3.4) * 0.12
        : 0.28;

      camera.position.x = Math.sin(t * 0.35) * 0.12;
      camera.lookAt(0, 0, 0.1);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener(
        'webglcontextlost',
        handleContextLost,
      );
      clothTex.dispose();
      topGeo.dispose();
      topMat.dispose();
      railMat.dispose();
      northSouthRailGeo.dispose();
      eastWestRailGeo.dispose();
      mugMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
    };
  }, [sceneKey]);

  return (
    <div
      ref={hostRef}
      className="batak-table-3d-canvas"
      aria-hidden="true"
    />
  );
}