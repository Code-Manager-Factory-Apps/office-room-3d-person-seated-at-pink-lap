import * as THREE from 'three';

// The body is authored in room coordinates so the head module can be placed
// independently at the contract's collar junction.
export function buildPersonBody() {
  const root = new THREE.Group();
  root.name = 'PersonBody';

  const mat = (color, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const skin = mat(0xc98764, 0.68);
  const skinLight = mat(0xd39470, 0.68);
  const shirt = mat(0x75b6d5, 0.8);
  const shirtLight = mat(0x8bc8e2, 0.78);
  const jacket = mat(0x302b29, 0.92);
  const jacketMid = mat(0x393330, 0.91);
  const jacketFold = mat(0x49403b, 0.94);
  const seam = mat(0x211e1d, 0.95);
  const trouser = mat(0x282625, 0.94);
  const trouserLight = mat(0x35312f, 0.92);
  const shoe = mat(0x211b19, 0.42);
  const sole = mat(0x171514, 0.72);
  const button = new THREE.MeshStandardMaterial({ color: 0x292c2b, roughness: 0.32, metalness: 0.25 });

  function ellipsoid(name, p, s, material, segments = 28) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, segments, Math.max(16, Math.floor(segments * 0.7))), material);
    m.name = name;
    m.position.set(...p);
    m.scale.set(...s);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  }

  function link(name, a, b, radiusA, radiusB, material, depthFactor = 0.9) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusB, radiusA, delta.length(), 12, 1, false), material);
    mesh.name = name;
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize());
    mesh.scale.z = depthFactor;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    ellipsoid(`${name} start blend`, a, [radiusA, radiusA, radiusA * depthFactor], material, 16);
    ellipsoid(`${name} end blend`, b, [radiusB, radiusB, radiusB * depthFactor], material, 16);
    return mesh;
  }

  function curveTube(name, points, radius, material, radial = 8) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const geometry = new THREE.TubeGeometry(curve, Math.max(12, points.length * 8), radius, radial, false);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  }

  // Seated pelvis and the two broad thighs run forward beneath the table.
  ellipsoid('Pelvis | seated trouser seat', [-2.47, 0.465, 0.75], [0.205, 0.153, 0.255], trouser, 36);
  ellipsoid('Waistband under jacket', [-2.43, 0.592, 0.75], [0.15, 0.07, 0.215], trouserLight, 28);
  for (const [label, z] of [['left', 0.64], ['right', 0.86]]) {
    const hip = [-2.43, 0.49, z];
    const knee = [-2.01, 0.51, z];
    link(`${label} thigh | tailored trouser`, hip, knee, 0.105, 0.085, trouser, 0.91);
    ellipsoid(`${label} knee shaping`, knee, [0.092, 0.09, 0.088], trouser, 24);
    // Bent lower legs drop back toward the chair and terminate above each shoe.
    const ankle = [-2.075, 0.115, z + (z < 0.75 ? -0.015 : 0.015)];
    link(`${label} lower leg`, knee, ankle, 0.071, 0.052, trouser, 0.9);
    ellipsoid(`${label} ankle trouser break`, [-2.07, 0.16, ankle[2]], [0.057, 0.075, 0.06], trouserLight, 20);
    // A short row of sculpted folds at each knee and ankle catches the room light.
    curveTube(`${label} knee fold A`, [[-1.99, 0.565, z - 0.062], [-2.015, 0.58, z], [-2.045, 0.565, z + 0.052]], 0.006, trouserLight, 6);
    curveTube(`${label} knee fold B`, [[-2.00, 0.49, z - 0.056], [-2.025, 0.475, z], [-2.05, 0.49, z + 0.055]], 0.005, trouserLight, 6);
    // Low polished oxford, toe pointing toward +X, sole exactly on the floor.
    ellipsoid(`${label} shoe sole`, [-1.912, 0.024, z], [0.172, 0.024, 0.074], sole, 28);
    ellipsoid(`${label} leather dress shoe`, [-1.912, 0.069, z], [0.165, 0.061, 0.071], shoe, 32);
    ellipsoid(`${label} rounded shoe toe`, [-1.82, 0.073, z], [0.09, 0.061, 0.071], shoe, 28);
    curveTube(`${label} shoe vamp seam`, [[-1.976, 0.111, z - 0.052], [-1.925, 0.124, z], [-1.976, 0.111, z + 0.052]], 0.0025, trouserLight, 5);
  }

  // Shirt body sits beneath the jacket and rises continuously into the open neck.
  ellipsoid('Shirt | continuous chest', [-2.408, 0.932, 0.75], [0.145, 0.205, 0.194], shirt, 36);
  ellipsoid('Shirt | upper chest and collar base', [-2.409, 1.078, 0.75], [0.119, 0.105, 0.153], shirt, 32);
  // Dark open blazer body, broad at the shoulder and gently gathered at the waist.
  ellipsoid('Blazer | continuous torso', [-2.423, 0.931, 0.75], [0.171, 0.235, 0.228], jacket, 40);
  ellipsoid('Blazer | shoulder mantle', [-2.413, 1.073, 0.75], [0.177, 0.098, 0.269], jacketMid, 36);
  // Front opening reveals a tapered blue shirt placket down to the seated waist.
  ellipsoid('Open blazer front gap and shirt placket', [-2.245, 0.913, 0.75], [0.014, 0.177, 0.079], shirt, 24);

  // Collar is a pair of folded, spread blue points with a visible open V.
  function patch(name, points, x, material, depth = 0.008) {
    const shape = new THREE.Shape();
    shape.moveTo(0.75 - points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) shape.lineTo(0.75 - points[i][0], points[i][1]);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape, 2);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    // Shape coordinates are z (horizontal) and y (vertical); face points +X.
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(x, 0, 0.75);
    mesh.material.side = THREE.DoubleSide;
    mesh.castShadow = true;
    root.add(mesh);
    if (depth > 0) {
      const backing = new THREE.Mesh(geo.clone(), material);
      backing.position.set(x - depth, 0, 0.75);
      backing.rotation.y = Math.PI / 2;
      root.add(backing);
    }
    return mesh;
  }
  // custom front patches mapped in local (z,y), with their face normal to +X
  patch('Spread shirt collar | left leaf', [[0.75, 1.105], [0.674, 1.13], [0.625, 1.069], [0.704, 1.035], [0.75, 1.083]], -2.286, shirtLight, 0.006);
  patch('Spread shirt collar | right leaf', [[0.75, 1.105], [0.826, 1.13], [0.875, 1.069], [0.796, 1.035], [0.75, 1.083]], -2.286, shirtLight, 0.006);
  // Collar fold lines and the three dark buttons on the visible placket.
  curveTube('Left collar stitched fold', [[-2.278, 1.095, 0.737], [-2.278, 1.074, 0.689], [-2.278, 1.045, 0.646]], 0.0022, shirt, 5);
  curveTube('Right collar stitched fold', [[-2.278, 1.095, 0.763], [-2.278, 1.074, 0.811], [-2.278, 1.045, 0.854]], 0.0022, shirt, 5);
  for (const y of [0.998, 0.949, 0.9]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.009, 14, 10), button);
    b.name = 'Dark shirt button'; b.position.set(-2.268, y, 0.75); b.scale.set(0.5, 1, 1); root.add(b);
  }

  // Notched blazer lapels: sculpted overlapping polygons, leaving the shirt V open.
  patch('Blazer lapel | left with notch', [[0.75, 1.102], [0.652, 1.084], [0.626, 1.036], [0.675, 1.043], [0.704, 0.989], [0.747, 1.043], [0.75, 1.072]], -2.279, jacketMid, 0.012);
  patch('Blazer lapel | right with notch', [[0.75, 1.102], [0.848, 1.084], [0.874, 1.036], [0.825, 1.043], [0.796, 0.989], [0.753, 1.043], [0.75, 1.072]], -2.279, jacketMid, 0.012);
  curveTube('Left lapel edge piping', [[-2.29, 1.085, 0.664], [-2.29, 1.045, 0.692], [-2.29, 0.992, 0.73]], 0.003, jacketFold, 5);
  curveTube('Right lapel edge piping', [[-2.29, 1.085, 0.836], [-2.29, 1.045, 0.808], [-2.29, 0.992, 0.77]], 0.003, jacketFold, 5);
  // Subtle woven-fabric seams and waist folds, kept shallow against the silhouette.
  curveTube('Blazer side seam left', [[-2.432, 0.985, 0.53], [-2.44, 0.88, 0.526], [-2.43, 0.79, 0.56]], 0.0026, seam, 5);
  curveTube('Blazer side seam right', [[-2.432, 0.985, 0.97], [-2.44, 0.88, 0.974], [-2.43, 0.79, 0.94]], 0.0026, seam, 5);
  curveTube('Jacket waist fold 1', [[-2.286, 0.82, 0.625], [-2.27, 0.84, 0.67], [-2.272, 0.83, 0.705]], 0.0045, jacketFold, 6);
  curveTube('Jacket waist fold 2', [[-2.284, 0.79, 0.88], [-2.27, 0.815, 0.84], [-2.276, 0.81, 0.79]], 0.0045, jacketMid, 6);

  // The head group owns the neck and plugs into this open, padded shoulder surface.
  // Both jacket shoulder lobes reach the precise collar receptor without a collar ring.
  ellipsoid('Left shoulder under sleeve', [-2.413, 1.073, 0.545], [0.154, 0.112, 0.137], jacketMid, 30);
  ellipsoid('Right shoulder under sleeve', [-2.413, 1.073, 0.955], [0.154, 0.112, 0.137], jacketMid, 30);
  const arms = [
    { side: 'left', shoulder: [-2.41, 1.075, 0.54], elbow: [-2.30, 0.80, 0.48], wrist: [-2.08, 0.775, 0.58], hand: [-2.015, 0.766, 0.58] },
    { side: 'right', shoulder: [-2.41, 1.075, 0.96], elbow: [-2.30, 0.80, 1.02], wrist: [-2.08, 0.775, 0.95], hand: [-2.015, 0.766, 0.95] }
  ];
  for (const arm of arms) {
    const { side, shoulder, elbow, wrist, hand } = arm;
    // Overlapping cloth volumes create continuous bent sleeves without shoulder/cuff rings.
    link(`${side} upper blazer sleeve`, shoulder, elbow, 0.102, 0.077, jacket, 0.89);
    ellipsoid(`${side} elbow cloth fold`, elbow, [0.08, 0.076, 0.074], jacketMid, 24);
    link(`${side} forearm blazer sleeve`, elbow, wrist, 0.077, 0.061, jacket, 0.88);
    // Fine curved highlights suggest gathered wool at the elbow and forearm.
    curveTube(`${side} elbow fold high`, [[elbow[0] - 0.019, elbow[1] + 0.038, elbow[2] - 0.052], [elbow[0] + 0.01, elbow[1] + 0.052, elbow[2]], [elbow[0] + 0.027, elbow[1] + 0.024, elbow[2] + 0.047]], 0.004, jacketFold, 6);
    curveTube(`${side} sleeve fold low`, [[-2.19, 0.785, wrist[2] - 0.046], [-2.16, 0.755, wrist[2]], [-2.125, 0.785, wrist[2] + 0.043]], 0.0035, jacketMid, 5);
    // Blue shirt cuff peeks from the sleeve; rounded overlap hides any hard ring edge.
    ellipsoid(`${side} blue shirt cuff`, [-2.079, 0.775, wrist[2]], [0.035, 0.052, 0.056], shirt, 24);
    ellipsoid(`${side} wrist`, [-2.052, 0.766, wrist[2]], [0.052, 0.036, 0.044], skin, 24);
    // Palm rests flat on the tabletop. Fingers fan gently toward +X, with a separate thumb.
    const palm = [hand[0], 0.78, hand[2]];
    ellipsoid(`${side} hand palm`, palm, [0.076, 0.026, 0.068], skin, 32);
    ellipsoid(`${side} palm highlight`, [-2.008, 0.801, hand[2]], [0.047, 0.008, 0.045], skinLight, 20);
    const fingerZ = [-0.047, -0.022, 0.004, 0.029];
    const lengths = [0.075, 0.095, 0.09, 0.072];
    for (let i = 0; i < 4; i++) {
      const z = hand[2] + fingerZ[i] * (side === 'left' ? 1 : -1);
      const endX = hand[0] + lengths[i];
      const base = [hand[0] + 0.035, 0.778, z];
      const mid = [hand[0] + lengths[i] * 0.62, 0.773, z + (i - 1.5) * 0.004];
      const tip = [endX, 0.772, z + (i - 1.5) * 0.006];
      link(`${side} hand finger ${i + 1} proximal`, base, mid, 0.011, 0.0095, skin, 0.9);
      link(`${side} hand finger ${i + 1} distal`, mid, tip, 0.0095, 0.0075, skinLight, 0.92);
      ellipsoid(`${side} finger ${i + 1} fingertip`, tip, [0.009, 0.008, 0.008], skin, 14);
      // Short natural nail, a warm desaturated ivory sliver on each fingertip.
      const nail = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), mat(0xd8b9a2, 0.62));
      nail.name = `${side} finger ${i + 1} nail`;
      nail.position.set(endX - 0.003, 0.778, tip[2]); nail.scale.set(0.006, 0.0022, 0.0045); root.add(nail);
    }
    // Thumb angles outward and down from palm edge, clearly distinct from four fingers.
    const thumbRoot = [hand[0] + 0.008, 0.777, hand[2] + (side === 'left' ? 0.063 : -0.063)];
    const thumbMid = [hand[0] + 0.044, 0.773, thumbRoot[2] + (side === 'left' ? 0.034 : -0.034)];
    const thumbTip = [hand[0] + 0.071, 0.772, thumbRoot[2] + (side === 'left' ? 0.046 : -0.046)];
    link(`${side} thumb proximal`, thumbRoot, thumbMid, 0.014, 0.011, skin, 0.92);
    link(`${side} thumb distal`, thumbMid, thumbTip, 0.011, 0.008, skinLight, 0.92);
    ellipsoid(`${side} thumb nail`, [thumbTip[0], 0.778, thumbTip[2]], [0.006, 0.002, 0.004], mat(0xd8b9a2, 0.62), 12);
    // A shallow palm crease adds articulation while remaining subtle at room scale.
    curveTube(`${side} palm crease`, [[hand[0] - 0.012, 0.802, hand[2] - 0.026], [hand[0] + 0.018, 0.803, hand[2]], [hand[0] + 0.004, 0.801, hand[2] + 0.028]], 0.0018, skinLight, 5);
  }

  return root;
}
