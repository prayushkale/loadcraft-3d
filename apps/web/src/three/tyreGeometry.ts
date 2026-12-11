import * as THREE from 'three';
import { MM_TO_M } from './geometryMath';

export interface TyreGeometryPair {
  treadGeometry: THREE.BufferGeometry;
  sidewallGeometry: THREE.BufferGeometry;
}

/**
 * Builds a single BufferGeometry containing two flat annular accent rings
 * sitting on the top (+Y) and bottom (-Y) tyre sidewalls, strictly within
 * the tyre's outer diameter and axial tread width.
 */
function buildSidewallRingGeometry(
  innerR: number,
  outerR: number,
  halfWidthY: number,
  segments: number,
): THREE.BufferGeometry {
  const vertsPerFace = (segments + 1) * 2;
  const totalVerts = vertsPerFace * 2;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices: number[] = [];

  const writeFace = (faceOffset: number, y: number, ny: number): void => {
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      const innerIdx = faceOffset + i * 2;
      const outerIdx = innerIdx + 1;

      positions[innerIdx * 3] = cos * innerR;
      positions[innerIdx * 3 + 1] = y;
      positions[innerIdx * 3 + 2] = sin * innerR;
      normals[innerIdx * 3] = 0;
      normals[innerIdx * 3 + 1] = ny;
      normals[innerIdx * 3 + 2] = 0;

      positions[outerIdx * 3] = cos * outerR;
      positions[outerIdx * 3 + 1] = y;
      positions[outerIdx * 3 + 2] = sin * outerR;
      normals[outerIdx * 3] = 0;
      normals[outerIdx * 3 + 1] = ny;
      normals[outerIdx * 3 + 2] = 0;

      if (i < segments) {
        const a = innerIdx;
        const b = outerIdx;
        const c = innerIdx + 2;
        const d = outerIdx + 2;
        if (ny > 0) {
          indices.push(a, c, b, b, c, d);
        } else {
          indices.push(a, b, c, b, d, c);
        }
      }
    }
  };

  writeFace(0, halfWidthY, 1);
  writeFace(vertsPerFace, -halfWidthY, -1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Creates a hollow annular tyre geometry pair lying flat in the XZ plane with
 * its rim hole along the +Y axis, centered at the origin.
 *
 * Bevel size and thickness are compensated inside the base Shape & depth so the
 * finished geometry's bounding box equals (outerDiameterMm, treadWidthMm, outerDiameterMm)
 * exactly without ever overflowing the reported AABB.
 */
export function createTyreGeometryPair(
  outerDiameterMm: number,
  rimDiameterMm: number,
  treadWidthMm: number,
): TyreGeometryPair {
  const outerR = Math.max(0.02, outerDiameterMm * 0.5 * MM_TO_M);
  const innerR = Math.max(0.006, Math.min(outerR * 0.82, rimDiameterMm * 0.5 * MM_TO_M));
  const width = Math.max(0.01, treadWidthMm * MM_TO_M);

  const radialWall = outerR - innerR;
  const bevelSize = Math.min(0.009, radialWall * 0.16);
  const bevelThickness = Math.min(0.009, width * 0.14);

  const shapeOuterR = Math.max(innerR + 0.003, outerR - bevelSize);
  const holeInnerR = Math.min(shapeOuterR - 0.002, innerR + bevelSize);
  const extrudeDepth = Math.max(0.002, width - 2 * bevelThickness);

  const shape = new THREE.Shape();
  shape.absarc(0, 0, shapeOuterR, 0, Math.PI * 2, false);

  const hole = new THREE.Path();
  hole.absarc(0, 0, holeInnerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const treadGeometry = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    steps: 1,
    curveSegments: 24,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelOffset: 0,
    bevelSegments: 2,
  });

  // Extrude runs along +Z: center symmetrically then rotate onto XZ plane (hole along +Y)
  treadGeometry.center();
  treadGeometry.rotateX(Math.PI * 0.5);
  treadGeometry.computeBoundingBox();
  treadGeometry.computeBoundingSphere();

  // Color-coded sidewall accent band sits cleanly flush on the flat portion of the sidewall
  const bandInnerR = holeInnerR + Math.max(0.002, (shapeOuterR - holeInnerR) * 0.08);
  const bandOuterR = holeInnerR + Math.max(0.006, (shapeOuterR - holeInnerR) * 0.48);
  // Placed at halfWidth - 0.0002m so it stays inside the tyre's exact AABB while remaining visible via polygonOffset
  const sidewallY = width * 0.5 - 0.0001;
  const sidewallGeometry = buildSidewallRingGeometry(bandInnerR, bandOuterR, sidewallY, 24);

  return {
    treadGeometry,
    sidewallGeometry,
  };
}
