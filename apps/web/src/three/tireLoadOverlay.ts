import * as THREE from 'three';
import {
  formatWeight,
  type CenterOfGravity,
  type ContainerSpec,
  type DetailedAxleLoadResult,
  type DisplayWeightUnit,
} from '@loadcraft/engine';
import { MM_TO_M } from './geometryMath';
import { resolveAxleColorHex } from './palette';
import { createLabelSprite } from './sceneUtils';
import type { Vehicle3DProfile } from './vehicleCatalog3d';

export type TireLoadViewMode = 'off' | 'axles' | 'balance';

export interface TireLoadOverlayHandle {
  group: THREE.Group;
  pulseTargets: THREE.Object3D[];
}

/**
 * Builds a bold, sculpted 3D downward load arrow (just like EasyCargo's green/amber/red
 * axle & tire load arrows) with crisp dark outline edges for readability on daylight concrete.
 */
function buildDownwardArrow(
  colorHex: string,
  totalHeightM: number,
  shaftRadiusM: number,
  headRadiusM: number,
): THREE.Group {
  const arrow = new THREE.Group();
  const headH = totalHeightM * 0.42;
  const shaftH = totalHeightM - headH;

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.24,
    roughness: 0.34,
    metalness: 0.12,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: '#0f172a',
    transparent: true,
    opacity: 0.55,
  });

  // Shaft (vertical box looks crisp and architectural, matching EasyCargo's flat-extruded 3D arrow look)
  const shaftW = shaftRadiusM * 2.1;
  const shaftD = shaftRadiusM * 0.95;
  const shaftGeo = new THREE.BoxGeometry(shaftW, shaftH, shaftD);
  const shaft = new THREE.Mesh(shaftGeo, mat);
  shaft.position.y = headH + shaftH * 0.5;
  shaft.castShadow = false;
  arrow.add(shaft);

  const shaftEdges = new THREE.LineSegments(new THREE.EdgesGeometry(shaftGeo, 20), edgeMat);
  shaftEdges.position.copy(shaft.position);
  arrow.add(shaftEdges);

  // Tapered triangular pyramid arrowhead pointing straight down (-Y) to y = 0
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(-headRadiusM * 1.35, headH);
  shape.lineTo(headRadiusM * 1.35, headH);
  shape.closePath();

  const headGeo = new THREE.ExtrudeGeometry(shape, {
    depth: shaftD,
    bevelEnabled: false,
  });
  headGeo.translate(0, 0, -shaftD * 0.5);
  const head = new THREE.Mesh(headGeo, mat);
  head.castShadow = false;
  arrow.add(head);

  const headEdges = new THREE.LineSegments(new THREE.EdgesGeometry(headGeo, 20), edgeMat);
  arrow.add(headEdges);

  return arrow;
}

/**
 * Builds the interactive 3D Tire & Axle Load Force Visualization overlay:
 * - 'axles': Downward 3D force arrows pointing directly onto every physical axle/tire station
 *   (front steer, drive/kingpin, rear single/tandem/tridem trailer axles) + cargo CoG vector,
 *   paired with crisp numeric weight callouts (kg/lb + % rating).
 * - 'balance': Rear Left-vs-Right lateral tire load arrows & badges matching rear weighbridge view.
 */
export function buildTireLoadOverlay(
  container: ContainerSpec,
  profile: Vehicle3DProfile,
  detailedAxles: DetailedAxleLoadResult,
  cog: CenterOfGravity | null,
  hasCargo: boolean,
  mode: TireLoadViewMode,
  weightUnit: DisplayWeightUnit,
): TireLoadOverlayHandle {
  const group = new THREE.Group();
  group.name = 'tire-load-overlay';
  const pulseTargets: THREE.Object3D[] = [];

  if (mode === 'off') {
    return { group, pulseTargets };
  }

  const L = Math.max(0.5, container.lengthMm * MM_TO_M);
  const W = Math.max(0.5, container.widthMm * MM_TO_M);
  const H = Math.max(0.5, container.heightMm * MM_TO_M);
  const deckH = profile.deckHeightM;
  const groundY = -deckH;
  const wheelR = profile.chassisType === 'iso_container' ? 0.18 : Math.max(0.24, profile.wheelRadiusM);
  const scaleFactor = Math.max(0.65, Math.min(1.18, W / 2.35));

  const badgeStyle = (statusHex: string) => ({
    background: 'rgba(17, 22, 28, 0.94)',
    textColor: '#f8fafc',
    borderColor: statusHex,
    accentColor: statusHex,
    fontSizePx: 28,
    paddingX: 18,
    paddingY: 9,
  });

  if (mode === 'axles') {
    const stations = detailedAxles.stations;
    const arrowH = 1.05 * scaleFactor;
    const shaftR = 0.11 * scaleFactor;
    const headR = 0.22 * scaleFactor;

    stations.forEach((st, idx) => {
      const xPos = st.xMm * MM_TO_M;
      const colorHex = resolveAxleColorHex(st.utilizationPct, st.status === 'overloaded');

      // Scale arrow height gently with load utilization (min 0.72x, max 1.28x)
      const loadRatio = Math.max(0.72, Math.min(1.28, 0.72 + (st.utilizationPct / 100) * 0.52));
      const h = arrowH * loadRatio;

      // Place primary downward force arrow on the near (+Z) side pointing right down onto the tire
      const arrow = buildDownwardArrow(colorHex, h, shaftR, headR);
      arrow.position.set(xPos, groundY + wheelR * 0.52, W + 0.16 * scaleFactor);
      group.add(arrow);

      if (st.status === 'overloaded') {
        pulseTargets.push(arrow);
      }

      // Mirror a secondary subtle arrow on the far (-Z) side so orbiting to either side reads cleanly
      const farArrow = buildDownwardArrow(colorHex, h * 0.92, shaftR * 0.9, headR * 0.9);
      farArrow.position.set(xPos, groundY + wheelR * 0.52, -0.16 * scaleFactor);
      group.add(farArrow);

      // Weight callout pill below/beside each tire group (stagger adjacent tandem/tridem pills cleanly)
      const labelText = `${formatWeight(Math.round(st.loadKg), weightUnit)} (${Math.round(st.utilizationPct)}%)`;
      const spriteH = Math.max(0.24, Math.min(0.32, W * 0.13));
      const sprite = createLabelSprite(labelText, badgeStyle(colorHex), spriteH);
      if (sprite) {
        const rearClusterIdx = idx >= 2 ? idx - 2 : 0;
        const staggerY = stations.length >= 4 && idx >= 2 ? rearClusterIdx * 0.38 * scaleFactor : 0;
        const staggerZ = stations.length >= 4 && idx >= 2 ? rearClusterIdx * 0.18 * scaleFactor : 0;
        sprite.position.set(xPos, groundY + 0.22 + staggerY, W + 0.65 * scaleFactor + staggerZ);
        (sprite.material as THREE.SpriteMaterial).depthTest = false;
        sprite.renderOrder = 35;
        group.add(sprite);
      }
    });

    // Overhead Center-of-Gravity cargo downward arrow pointing onto roof center
    if (cog && hasCargo && Number.isFinite(cog.xMm)) {
      const cogX = cog.xMm * MM_TO_M;
      const cogZ = cog.zMm * MM_TO_M;
      const cogColor =
        detailedAxles.status === 'overloaded'
          ? '#dc2626'
          : detailedAxles.status === 'warning' || !cog.isBalanced
            ? '#d97706'
            : '#16a34a';
      const cogArrow = buildDownwardArrow(cogColor, 0.88 * scaleFactor, shaftR * 0.9, headR * 0.9);
      cogArrow.position.set(cogX, H + 0.38, cogZ);
      group.add(cogArrow);
      if (detailedAxles.status === 'overloaded') {
        pulseTargets.push(cogArrow);
      }
    }
  } else if (mode === 'balance') {
    // EasyCargo Rear Left vs. Right Lateral Balance Arrows (00:30 reference)
    const arrowH = 1.35 * scaleFactor;
    const shaftR = 0.13 * scaleFactor;
    const headR = 0.26 * scaleFactor;
    const rearX = L + 0.35 * scaleFactor;

    const leftOver = detailedAxles.leftSidePct > 56;
    const rightOver = detailedAxles.rightSidePct > 56;
    const leftHex = leftOver ? (detailedAxles.leftSidePct > 62 ? '#dc2626' : '#d97706') : '#16a34a';
    const rightHex = rightOver ? (detailedAxles.rightSidePct > 62 ? '#dc2626' : '#d97706') : '#16a34a';

    const sides = [
      {
        z: W * 0.2,
        kg: detailedAxles.leftSideKg,
        pct: detailedAxles.leftSidePct,
        tag: 'L',
        hex: leftHex,
        over: detailedAxles.leftSidePct > 62,
      },
      {
        z: W * 0.8,
        kg: detailedAxles.rightSideKg,
        pct: detailedAxles.rightSidePct,
        tag: 'R',
        hex: rightHex,
        over: detailedAxles.rightSidePct > 62,
      },
    ];

    for (const s of sides) {
      const h = arrowH * Math.max(0.75, Math.min(1.25, 0.5 + (s.pct / 100)));
      const arrow = buildDownwardArrow(s.hex, h, shaftR, headR);
      // Rotate 90° around Y so the broad arrow face faces directly toward the rear (+X) camera
      arrow.rotation.y = Math.PI * 0.5;
      arrow.position.set(rearX, groundY + wheelR * 0.35, s.z);
      group.add(arrow);
      if (s.over) pulseTargets.push(arrow);

      const sprite = createLabelSprite(
        `${s.tag}: ${formatWeight(Math.round(s.kg), weightUnit)} (${Math.round(s.pct)}%)`,
        badgeStyle(s.hex),
        Math.max(0.24, Math.min(0.32, W * 0.13)),
      );
      if (sprite) {
        const labelZ = s.tag === 'L' ? W * 0.04 : W * 0.96;
        sprite.position.set(rearX + 0.15, groundY + wheelR * 0.35 + h + 0.34 * scaleFactor, labelZ);
        (sprite.material as THREE.SpriteMaterial).depthTest = false;
        sprite.renderOrder = 35;
        group.add(sprite);
      }
    }

    // Centerline balance marker at rear sill
    const centerGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(rearX, groundY, W * 0.5),
      new THREE.Vector3(rearX, H + 0.3, W * 0.5),
    ]);
    const centerMat = new THREE.LineDashedMaterial({
      color: '#475569',
      dashSize: 0.16,
      gapSize: 0.12,
    });
    const centerLine = new THREE.Line(centerGeo, centerMat);
    centerLine.computeLineDistances();
    group.add(centerLine);
  }

  return { group, pulseTargets };
}
