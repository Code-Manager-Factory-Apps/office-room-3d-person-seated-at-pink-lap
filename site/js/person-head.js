import * as THREE from 'three';

/**
 * Clamp helper.
 */
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Smoothstep interpolation between edge0 and edge1.
 */
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Gaussian falloff helper.
 */
function gaussian(dx, dy, sx, sy) {
  return Math.exp(-0.5 * ((dx * dx) / (sx * sx) + (dy * dy) / (sy * sy)));
}

/**
 * Deterministic pseudo-random helper for repeatable organic strand/pore detail.
 */
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Build a continuous, watertight, high-resolution 3D male head + neck + collarbone
 * BufferGeometry calibrated to the module contract landmarks:
 * - Origin (0, 0, 0): neck-base collar junction, facing +Z
 * - Neck base ellipse: rx = 0.062, rz = 0.058, extending smoothly to y = -0.055
 * - Chin: y = 0.085, z = 0.095
 * - Mouth: y = 0.125, z = 0.104
 * - Nose tip: y = 0.158, z = 0.126
 * - Eyes: x = ±0.032, y = 0.185, z = 0.092
 * - Crown: y = 0.305
 */
function createHeadGeometry() {
  const segU = 128;
  const segV = 96;
  const yMin = -0.055;
  const yMax = 0.305;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const vNorm = iv / segV;
    // Slight non-linear clustering around facial features (y = 0.08..0.22)
    const y = yMin + vNorm * (yMax - yMin);

    // Cranium dome cap factor near crown (y = 0.24..0.305)
    const crownT = smoothstep(0.225, 0.305, y);
    const crownScale = Math.sqrt(Math.max(0, 1 - crownT * crownT));

    // Lateral half-width rx(y)
    let rx;
    if (y < 0.0) {
      // Collarbone/lower-neck flare from y=-0.055 (0.088) to y=0 (0.062)
      const t = smoothstep(-0.055, 0.0, y);
      rx = 0.088 * (1 - t) + 0.062 * t;
    } else if (y < 0.065) {
      // Neck column: 0.062 -> 0.056 at mid-neck -> 0.060 at submental
      const t1 = smoothstep(0.0, 0.04, y);
      const t2 = smoothstep(0.04, 0.065, y);
      rx = 0.062 * (1 - t1) + 0.056 * t1 + 0.004 * t2;
    } else if (y < 0.175) {
      // Jawline to cheekbones/temples
      const t = smoothstep(0.065, 0.175, y);
      rx = 0.060 * (1 - t) + 0.077 * t;
    } else {
      // Temples to crown
      rx = 0.077 * crownScale;
    }

    // Front and back Z extents
    let zFront;
    if (y < 0.0) {
      const t = smoothstep(-0.055, 0.0, y);
      zFront = 0.070 * (1 - t) + 0.058 * t;
    } else if (y < 0.058) {
      const t = smoothstep(0.0, 0.058, y);
      zFront = 0.058 * (1 - t) + 0.053 * t;
    } else if (y < 0.085) {
      // Throat to chin sweep
      const t = smoothstep(0.058, 0.085, y);
      zFront = 0.053 * (1 - t) + 0.095 * t;
    } else if (y < 0.195) {
      // Chin -> mouth -> midface -> brow
      const tMouth = smoothstep(0.085, 0.125, y);
      const tBrow = smoothstep(0.125, 0.195, y);
      zFront = 0.095 * (1 - tMouth) + 0.101 * tMouth + 0.004 * tBrow;
    } else {
      // Brow -> forehead -> crown
      const tForehead = smoothstep(0.195, 0.245, y);
      const baseFront = 0.105 * (1 - tForehead) + 0.096 * tForehead;
      zFront = baseFront * crownScale;
    }

    let zBack;
    if (y < 0.0) {
      const t = smoothstep(-0.055, 0.0, y);
      zBack = -0.068 * (1 - t) + -0.058 * t;
    } else if (y < 0.065) {
      zBack = -0.058;
    } else if (y < 0.195) {
      // Neck nape to occiput
      const t = smoothstep(0.065, 0.195, y);
      zBack = -0.058 * (1 - t) + -0.098 * t;
    } else {
      zBack = -0.098 * crownScale;
    }

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = iu / segU;
      // theta = 0 at +Z (front), ±PI at -Z (back)
      const theta = (uNorm - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      let x = rx * sinT;
      let z = cosT >= 0 ? zFront * cosT : -zBack * cosT;

      // Subtle squaring of male jawline around y = 0.08..0.125
      if (y > 0.072 && y < 0.135 && cosT > -0.25) {
        const jawBand = smoothstep(0.072, 0.095, y) * (1 - smoothstep(0.112, 0.138, y));
        const jawAngle = gaussian(Math.abs(sinT) - 0.72, 0, 0.22, 1);
        x += Math.sign(sinT) * 0.0045 * jawBand * jawAngle;
      }

      // Front-hemisphere anatomical facial sculpting
      if (cosT > 0.05 && y > 0.01 && y < 0.24) {
        const frontMask = smoothstep(0.05, 0.45, cosT);

        // 1. Eye sockets (recessed orbits behind 3D eyeballs at ±0.032, y=0.185)
        const orbitL = gaussian(x - 0.032, y - 0.185, 0.015, 0.011);
        const orbitR = gaussian(x + 0.032, y - 0.185, 0.015, 0.011);
        z -= 0.014 * (orbitL + orbitR) * frontMask;

        // 2. Supraorbital brow ridge (y = 0.202)
        const browRidge = gaussian(x, y - 0.202, 0.044, 0.009) * (1 - 0.35 * gaussian(x, 0, 0.012, 1));
        z += 0.005 * browRidge * frontMask;

        // 3. Sculpted 3D Nose (bridge + tip at y=0.158, z=0.126 + alae)
        const noseBridge = gaussian(x, y - 0.173, 0.009, 0.022);
        const noseTip = gaussian(x, y - 0.158, 0.011, 0.010);
        const noseAlaL = gaussian(x - 0.012, y - 0.154, 0.006, 0.005);
        const noseAlaR = gaussian(x + 0.012, y - 0.154, 0.006, 0.005);
        const noseBaseTuck = gaussian(x, y - 0.145, 0.014, 0.004);
        z += (0.017 * noseBridge + 0.014 * noseTip + 0.006 * (noseAlaL + noseAlaR) - 0.004 * noseBaseTuck) * frontMask;

        // 4. Cheekbones (zygomatic fullness)
        const cheekL = gaussian(x - 0.044, y - 0.162, 0.018, 0.016);
        const cheekR = gaussian(x + 0.044, y - 0.162, 0.018, 0.016);
        z += 0.0055 * (cheekL + cheekR) * frontMask;

        // 5. Lips & mouth crease (mouth center at y=0.125, z=0.104)
        const mouthSpan = gaussian(x, 0, 0.020, 1);
        const upperLip = gaussian(0, y - 0.130, 1, 0.0042) * mouthSpan;
        const lipCrease = gaussian(0, y - 0.125, 1, 0.0022) * mouthSpan;
        const lowerLip = gaussian(0, y - 0.119, 1, 0.0045) * mouthSpan;
        const labioGroove = gaussian(0, y - 0.107, 1, 0.005) * gaussian(x, 0, 0.016, 1);
        z += (0.0052 * upperLip - 0.0032 * lipCrease + 0.0055 * lowerLip - 0.0032 * labioGroove) * frontMask;

        // 6. Chin prominence (y=0.085, z=0.095)
        const chinBump = gaussian(x, y - 0.086, 0.020, 0.012);
        z += 0.003 * chinBump * frontMask;

        // 7. Subtle Adam's apple on front of neck
        const adamsApple = gaussian(x, y - 0.040, 0.010, 0.011);
        z += 0.004 * adamsApple * frontMask;
      }

      positions.push(x, y, z);
      uvs.push(uNorm, vNorm);
    }
  }

  const rowStride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * rowStride + iu;
      const b = a + 1;
      const c = (iv + 1) * rowStride + iu;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sample average RGB from an ImageData buffer within a normalized box.
 */
function sampleRegionColor(ctx, w, h, nx, ny, radiusPx = 10) {
  const cx = Math.round(nx * w);
  const cy = Math.round(ny * h);
  const x0 = Math.max(0, cx - radiusPx);
  const y0 = Math.max(0, cy - radiusPx);
  const rw = Math.min(w - x0, radiusPx * 2);
  const rh = Math.min(h - y0, radiusPx * 2);
  const data = ctx.getImageData(x0, y0, rw, rh).data;
  let r = 0, g = 0, b = 0, count = 0;
  for (let i = 0; i < data.length; i += 4) {
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
    count++;
  }
  if (count === 0) return [218, 166, 138];
  return [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
}

/**
 * Paint the base skin/hair/neck/stubble canvas before or after portrait compositing.
 */
function paintBaseHeadCanvas(ctx, size, skinRgb, neckRgb, hairRgb, beardRgb) {
  const [sr, sg, sb] = skinRgb;
  const [nr, ng, nb] = neckRgb;
  const [hr, hg, hb] = hairRgb;
  const [br, bg, bb] = beardRgb;

  // Base warm skin fill
  ctx.fillStyle = `rgb(${sr}, ${sg}, ${sb})`;
  ctx.fillRect(0, 0, size, size);

  // Neck shading gradient at bottom (v = 0..0.28 -> cy = 737..1024)
  const neckGrad = ctx.createLinearGradient(0, size * 0.65, 0, size);
  neckGrad.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, 0)`);
  neckGrad.addColorStop(0.55, `rgba(${nr}, ${ng}, ${nb}, 0.85)`);
  neckGrad.addColorStop(1, `rgb(${Math.round(nr * 0.88)}, ${Math.round(ng * 0.88)}, ${Math.round(nb * 0.88)})`);
  ctx.fillStyle = neckGrad;
  ctx.fillRect(0, size * 0.65, size, size * 0.35);

  // Hair cap on upper skull & back of head (cy = 0..240 front, 0..560 back)
  const hairTopGrad = ctx.createLinearGradient(0, 0, 0, size * 0.30);
  hairTopGrad.addColorStop(0, `rgb(${hr}, ${hg}, ${hb})`);
  hairTopGrad.addColorStop(0.68, `rgb(${hr}, ${hg}, ${hb})`);
  hairTopGrad.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
  ctx.fillStyle = hairTopGrad;
  ctx.fillRect(0, 0, size, size * 0.30);

  // Back-of-head hair (u < 0.28 and u > 0.72)
  const backHairGradL = ctx.createLinearGradient(size * 0.16, 0, size * 0.33, 0);
  backHairGradL.addColorStop(0, `rgb(${hr}, ${hg}, ${hb})`);
  backHairGradL.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
  ctx.fillStyle = backHairGradL;
  ctx.fillRect(0, 0, size * 0.33, size * 0.60);

  const backHairGradR = ctx.createLinearGradient(size * 0.84, 0, size * 0.67, 0);
  backHairGradR.addColorStop(0, `rgb(${hr}, ${hg}, ${hb})`);
  backHairGradR.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
  ctx.fillStyle = backHairGradR;
  ctx.fillRect(size * 0.67, 0, size * 0.33, size * 0.60);

  // Subtle stubble undertone on jaw/chin for seamless beard edge
  const beardGrad = ctx.createRadialGradient(size * 0.5, size * 0.57, size * 0.04, size * 0.5, size * 0.57, size * 0.18);
  beardGrad.addColorStop(0, `rgba(${br}, ${bg}, ${bb}, 0.55)`);
  beardGrad.addColorStop(0.65, `rgba(${br}, ${bg}, ${bb}, 0.25)`);
  beardGrad.addColorStop(1, `rgba(${br}, ${bg}, ${bb}, 0)`);
  ctx.fillStyle = beardGrad;
  ctx.fillRect(size * 0.28, size * 0.42, size * 0.44, size * 0.32);
}

/**
 * Create 1024x1024 facial pore & stubble bump map and sebum roughness map.
 */
function buildDetailMaps(size = 1024) {
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bd = bImg.data;
  const rd = rImg.data;

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const idx = (y * size + x) * 4;

      const n1 = hash2(x * 0.35, y * 0.35);
      const n2 = hash2(x * 0.85 + 17, y * 0.85 + 31);
      const fine = (n1 * 0.6 + n2 * 0.4) - 0.5;

      // Beard / stubble zone (cy ~ 0.44..0.66, cx ~ 0.35..0.65)
      const dxFace = (nx - 0.5) / 0.14;
      const dyBeard = (ny - 0.56) / 0.11;
      const beardMask = Math.exp(-0.5 * (dxFace * dxFace + dyBeard * dyBeard));

      // T-zone (forehead + nose bridge) slightly smoother/oilier
      const dyT = (ny - 0.33) / 0.14;
      const dxT = (nx - 0.5) / 0.08;
      const tZone = Math.exp(-0.5 * (dxT * dxT + dyT * dyT));

      // Bump value: neutral 128, pores ±14, stubble ±42
      const bumpVal = clamp(Math.round(128 + fine * (26 + 68 * beardMask)), 0, 255);
      bd[idx] = bumpVal;
      bd[idx + 1] = bumpVal;
      bd[idx + 2] = bumpVal;
      bd[idx + 3] = 255;

      // Roughness value: base skin ~145 (0.57), T-zone ~115 (0.45), beard ~215 (0.84)
      const roughVal = clamp(Math.round(146 - 30 * tZone + 72 * beardMask + fine * 12), 80, 238);
      rd[idx] = roughVal;
      rd[idx + 1] = roughVal;
      rd[idx + 2] = roughVal;
      rd[idx + 3] = 255;
    }
  }

  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.colorSpace = THREE.NoColorSpace;
  bumpTex.wrapS = THREE.RepeatWrapping;

  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.wrapS = THREE.RepeatWrapping;

  return { bumpTex, roughTex };
}

/**
 * Load ./assets/portrait.jpg and composite it onto a 1024x1024 feathered UV canvas
 * calibrated to the 3D head landmarks.
 */
function buildPortraitTextures() {
  const size = 1024;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');

  // Warm default skin/hair/beard colors matching portrait.jpg before image decode finishes
  paintBaseHeadCanvas(ctx, size, [223, 174, 146], [210, 158, 130], [44, 28, 20], [34, 23, 17]);

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.wrapS = THREE.RepeatWrapping;
  albedoTex.anisotropy = 4;

  const { bumpTex, roughTex } = buildDetailMaps(size);

  const ready = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        // Offscreen canvas to sample portrait colors cleanly
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = img.width;
        srcCanvas.height = img.height;
        const sCtx = srcCanvas.getContext('2d');
        sCtx.drawImage(img, 0, 0);

        const skinForehead = sampleRegionColor(sCtx, img.width, img.height, 0.50, 0.25, 14);
        const skinCheekL = sampleRegionColor(sCtx, img.width, img.height, 0.41, 0.43, 10);
        const skinCheekR = sampleRegionColor(sCtx, img.width, img.height, 0.59, 0.43, 10);
        const skinAvg = [
          Math.round((skinForehead[0] + skinCheekL[0] + skinCheekR[0]) / 3),
          Math.round((skinForehead[1] + skinCheekL[1] + skinCheekR[1]) / 3),
          Math.round((skinForehead[2] + skinCheekL[2] + skinCheekR[2]) / 3)
        ];
        const neckRgb = sampleRegionColor(sCtx, img.width, img.height, 0.50, 0.67, 10);
        const hairRgb = sampleRegionColor(sCtx, img.width, img.height, 0.50, 0.09, 14);
        const beardRgb = sampleRegionColor(sCtx, img.width, img.height, 0.51, 0.58, 10);

        // Repaint base with exact sampled portrait colors
        paintBaseHeadCanvas(ctx, size, skinAvg, neckRgb, hairRgb, beardRgb);

        // Composite portrait onto offscreen mask canvas so we can feather edges cleanly
        const faceLayer = document.createElement('canvas');
        faceLayer.width = size;
        faceLayer.height = size;
        const fCtx = faceLayer.getContext('2d');

        // Calibrated alignment to 3D head UV landmarks:
        // Portrait eyes: nx=0.445 & 0.585 (center 0.515, sep 0.140), ny=0.345; mouth: ny=0.510
        // 3D UV eyes: cx=512±54.6 (sep 109.2), cy=341.3; mouth: cy=512.0
        const drawW = 780;
        const drawH = 1034;
        const drawX = 512 - 0.515 * drawW;
        const drawY = 341.3 - 0.345 * drawH;

        fCtx.drawImage(img, drawX, drawY, drawW, drawH);

        // Softly paint out eye openings on the skin texture so 3D eyeballs + eyelids sit cleanly
        for (const eyeCx of [512 - 54.6, 512 + 54.6]) {
          const sockGrad = fCtx.createRadialGradient(eyeCx, 341.3, 2, eyeCx, 341.3, 18);
          sockGrad.addColorStop(0, `rgba(${Math.round(skinAvg[0] * 0.72)}, ${Math.round(skinAvg[1] * 0.68)}, ${Math.round(skinAvg[2] * 0.65)}, 0.95)`);
          sockGrad.addColorStop(0.6, `rgba(${Math.round(skinAvg[0] * 0.85)}, ${Math.round(skinAvg[1] * 0.82)}, ${Math.round(skinAvg[2] * 0.80)}, 0.65)`);
          sockGrad.addColorStop(1, 'rgba(0,0,0,0)');
          fCtx.fillStyle = sockGrad;
          fCtx.beginPath();
          fCtx.ellipse(eyeCx, 341.3, 20, 12, 0, 0, Math.PI * 2);
          fCtx.fill();
        }

        // Elliptical feathered mask (keeps face, brow, nose, cheeks, lips, beard, upper neck; drops grey bg & blazer)
        fCtx.globalCompositeOperation = 'destination-in';
        const maskGrad = fCtx.createRadialGradient(512, 435, 115, 512, 435, 255);
        maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
        maskGrad.addColorStop(0.55, 'rgba(255,255,255,0.96)');
        maskGrad.addColorStop(0.80, 'rgba(255,255,255,0.45)');
        maskGrad.addColorStop(1, 'rgba(255,255,255,0)');

        fCtx.save();
        fCtx.translate(512, 435);
        fCtx.scale(0.84, 1.06);
        fCtx.translate(-512, -435);
        fCtx.fillStyle = maskGrad;
        fCtx.fillRect(0, 0, size, size);
        fCtx.restore();

        ctx.drawImage(faceLayer, 0, 0);
        albedoTex.needsUpdate = true;
      } catch (e) {
        console.warn('Portrait texture compositing fallback used:', e);
      }
      resolve();
    };
    img.onerror = () => {
      console.warn('Could not load ./assets/portrait.jpg; using procedural skin texture.');
      resolve();
    };
    img.src = './assets/portrait.jpg';
  });

  return { albedoTex, bumpTex, roughTex, ready };
}

/**
 * Create realistic dark-brown iris + sclera CanvasTexture for the 3D eyeballs.
 */
function createEyeTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Warm ivory sclera
  ctx.fillStyle = '#f3ece7';
  ctx.fillRect(0, 0, size, size);

  // Subtle vascular warmth at outer corners
  const sclGrad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.14, size * 0.5, size * 0.5, size * 0.48);
  sclGrad.addColorStop(0, 'rgba(243,236,231,0)');
  sclGrad.addColorStop(0.7, 'rgba(225,190,180,0.22)');
  sclGrad.addColorStop(1, 'rgba(195,140,132,0.45)');
  ctx.fillStyle = sclGrad;
  ctx.fillRect(0, 0, size, size);

  // Limbal ring + dark brown iris (centered at u=0.5, v=0.5 -> +Z pole of sphere)
  const cx = size * 0.5;
  const cy = size * 0.5;
  const irisR = size * 0.145;

  ctx.beginPath();
  ctx.arc(cx, cy, irisR + 4, 0, Math.PI * 2);
  ctx.fillStyle = '#1d100a';
  ctx.fill();

  const irisGrad = ctx.createRadialGradient(cx, cy, irisR * 0.25, cx, cy, irisR);
  irisGrad.addColorStop(0, '#3a2013');
  irisGrad.addColorStop(0.55, '#4c2b1a');
  irisGrad.addColorStop(0.88, '#2b160d');
  irisGrad.addColorStop(1, '#180c07');
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Radial iris fibers
  ctx.strokeStyle = 'rgba(115, 72, 44, 0.35)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 48; i++) {
    const ang = (i / 48) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * irisR * 0.34, cy + Math.sin(ang) * irisR * 0.34);
    ctx.lineTo(cx + Math.cos(ang) * irisR * 0.92, cy + Math.sin(ang) * irisR * 0.92);
    ctx.stroke();
  }

  // Pupil
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = '#070505';
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build 3D eyeballs, upper/lower eyelids, lash lines, and 3D eyebrows.
 */
function buildEyesAndBrows(skinMat) {
  const group = new THREE.Group();
  group.name = 'EyesAndBrows';

  const eyeTex = createEyeTexture();
  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: eyeTex,
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05
  });

  const lashMat = new THREE.MeshStandardMaterial({
    color: 0x1c120d,
    roughness: 0.85,
    metalness: 0.0
  });

  const browMat = new THREE.MeshStandardMaterial({
    color: 0x281912,
    roughness: 0.88,
    metalness: 0.0
  });

  for (const side of [-1, 1]) {
    // Eyeball: rotate sphere so UV (0.5, 0.5) faces +Z
    const eyeGeo = new THREE.SphereGeometry(0.0115, 28, 24);
    // Remap planar front UVs for clean iris placement on +Z
    const pos = eyeGeo.attributes.position;
    const uv = eyeGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      if (vz > 0) {
        uv.setXY(i, 0.5 + (vx / 0.0115) * 0.36, 0.5 + (vy / 0.0115) * 0.36);
      } else {
        uv.setXY(i, 0.05, 0.05);
      }
    }
    const eyeball = new THREE.Mesh(eyeGeo, eyeMat);
    eyeball.position.set(side * 0.032, 0.185, 0.086);
    eyeball.name = side < 0 ? 'RightEyeball' : 'LeftEyeball';
    group.add(eyeball);

    // Upper eyelid arch
    const upperLidCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.017, 0.184, 0.090),
      new THREE.Vector3(side * 0.025, 0.191, 0.0955),
      new THREE.Vector3(side * 0.033, 0.1915, 0.0965),
      new THREE.Vector3(side * 0.041, 0.189, 0.094),
      new THREE.Vector3(side * 0.046, 0.185, 0.089)
    ]);
    const upperLid = new THREE.Mesh(new THREE.TubeGeometry(upperLidCurve, 18, 0.0024, 10, false), skinMat);
    upperLid.castShadow = true;
    group.add(upperLid);

    // Upper lash line
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.018, 0.1845, 0.091),
      new THREE.Vector3(side * 0.026, 0.1895, 0.0965),
      new THREE.Vector3(side * 0.033, 0.190, 0.0974),
      new THREE.Vector3(side * 0.041, 0.1875, 0.095),
      new THREE.Vector3(side * 0.045, 0.185, 0.090)
    ]);
    const lash = new THREE.Mesh(new THREE.TubeGeometry(lashCurve, 16, 0.0009, 8, false), lashMat);
    group.add(lash);

    // Lower eyelid rim
    const lowerLidCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.017, 0.1835, 0.090),
      new THREE.Vector3(side * 0.025, 0.180, 0.0945),
      new THREE.Vector3(side * 0.033, 0.1795, 0.0955),
      new THREE.Vector3(side * 0.041, 0.181, 0.0935),
      new THREE.Vector3(side * 0.046, 0.1845, 0.089)
    ]);
    const lowerLid = new THREE.Mesh(new THREE.TubeGeometry(lowerLidCurve, 16, 0.0018, 8, false), skinMat);
    group.add(lowerLid);

    // 3D Eyebrow (layered tapered arch)
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.013, 0.199, 0.103),
      new THREE.Vector3(side * 0.024, 0.2035, 0.1035),
      new THREE.Vector3(side * 0.036, 0.204, 0.0995),
      new THREE.Vector3(side * 0.048, 0.201, 0.091)
    ]);
    const browGeo = new THREE.TubeGeometry(browCurve, 16, 0.0032, 8, false);
    const browMesh = new THREE.Mesh(browGeo, browMat);
    browMesh.scale.set(1, 0.72, 0.65);
    browMesh.castShadow = true;
    group.add(browMesh);
  }

  return group;
}

/**
 * Build sculpted 3D left and right ears with outer helix, concha, and lobe.
 */
function buildEars(skinMat) {
  const group = new THREE.Group();
  group.name = 'Ears';

  for (const side of [-1, 1]) {
    const ear = new THREE.Group();
    ear.name = side < 0 ? 'RightEar' : 'LeftEar';

    // Outer helix rim
    const helixCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.008, 0.008),
      new THREE.Vector3(0.003, 0.024, 0.005),
      new THREE.Vector3(0.005, 0.028, -0.008),
      new THREE.Vector3(0.004, 0.014, -0.018),
      new THREE.Vector3(0.002, -0.006, -0.016),
      new THREE.Vector3(0.001, -0.021, -0.007),
      new THREE.Vector3(0, -0.016, 0.003)
    ]);
    const helix = new THREE.Mesh(new THREE.TubeGeometry(helixCurve, 24, 0.0036, 10, false), skinMat);
    helix.castShadow = true;
    ear.add(helix);

    // Concha backing plate
    const conchaGeo = new THREE.SphereGeometry(0.016, 18, 16);
    conchaGeo.scale(0.32, 1.35, 0.85);
    const concha = new THREE.Mesh(conchaGeo, skinMat);
    concha.position.set(-0.002, 0.004, -0.005);
    ear.add(concha);

    // Earlobe
    const lobeGeo = new THREE.SphereGeometry(0.0068, 14, 12);
    lobeGeo.scale(0.55, 1.15, 0.9);
    const lobe = new THREE.Mesh(lobeGeo, skinMat);
    lobe.position.set(0.001, -0.018, -0.005);
    ear.add(lobe);

    // Mirror for -X side
    if (side < 0) {
      ear.scale.x = -1;
    }
    ear.position.set(side * 0.0755, 0.168, -0.006);
    ear.rotation.set(0.06, side * 0.24, side * -0.06);
    group.add(ear);
  }

  return group;
}

/**
 * Create directional hair-strand texture & bump map for 3D hair cap and locks.
 */
function createHairTextures() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d');

  ctx.fillStyle = '#261812';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 1.3) * size;
    const w = 1 + hash2(i, 2.7) * 2.5;
    const shade = hash2(i, 4.1);
    const r = Math.round(28 + shade * 30);
    const g = Math.round(17 + shade * 20);
    const bl = Math.round(12 + shade * 14);
    ctx.fillStyle = `rgb(${r},${g},${bl})`;
    ctx.fillRect(x, 0, w, size);

    const bv = Math.round(85 + shade * 95);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, 0, w, size);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

/**
 * Create a tapered 3D hair/beard lock along a CatmullRomCurve3.
 */
function createTaperedStrand(curve, segments, radiusStart, radiusMid, radiusEnd, material) {
  const frames = curve.computeFrenetFrames(segments, false);
  const radialSegs = 8;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Smooth quadratic radius profile
    const r = t < 0.5
      ? radiusStart * (1 - t * 2) + radiusMid * (t * 2)
      : radiusMid * (1 - (t - 0.5) * 2) + radiusEnd * ((t - 0.5) * 2);

    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      // Flatten slightly into a ribbon-lock cross section
      const rx = r * 1.25 * cosA;
      const ry = r * 0.68 * sinA;

      positions.push(
        pt.x + N.x * rx + B.x * ry,
        pt.y + N.y * rx + B.y * ry,
        pt.z + N.z * rx + B.z * ry
      );
      uvs.push(j / radialSegs, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build multi-strand 3D side-parted swept dark brown hair matching portrait.jpg.
 */
function buildHair() {
  const group = new THREE.Group();
  group.name = 'SweptHair';

  const { map, bumpMap } = createHairTextures();
  const hairMat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.0028,
    roughness: 0.72,
    metalness: 0.04
  });

  // 1. Sculpted base hair cap (covers cranium, swept crest, temples, back/nape)
  const segU = 64;
  const segV = 40;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const vNorm = iv / segV;
    // y from nape (0.095) to crown (0.312)
    const y = 0.095 + vNorm * (0.312 - 0.095);
    const crownT = smoothstep(0.220, 0.312, y);
    const crownScale = Math.sqrt(Math.max(0, 1 - crownT * crownT));

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = iu / segU;
      const theta = (uNorm - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Hairline height varies around head: high on forehead (y=0.238), lower at temples/sideburns (0.175) & back nape (0.105)
      let hairlineY;
      if (cosT > 0.25) {
        // Forehead hairline with slight swept bang dip on +X side
        const bangDip = 0.012 * smoothstep(-0.2, 0.55, sinT);
        hairlineY = 0.236 - bangDip;
      } else if (cosT > -0.25) {
        // Temple / above-ear transition
        const t = smoothstep(0.25, -0.25, cosT);
        hairlineY = 0.230 * (1 - t) + 0.145 * t;
      } else {
        // Back of head down to nape
        hairlineY = 0.115;
      }

      // Clamp vertices below hairline gently inward so cap tucks cleanly inside scalp
      const aboveHairline = smoothstep(hairlineY - 0.015, hairlineY + 0.015, y);

      const baseRx = (0.081 + 0.008 * aboveHairline) * (y > 0.220 ? crownScale : 1);
      const baseFront = (0.101 + 0.008 * aboveHairline) * (y > 0.220 ? crownScale : 1);
      const baseBack = (-0.102 - 0.007 * aboveHairline) * (y > 0.220 ? crownScale : 1);

      let x = baseRx * sinT;
      let z = cosT >= 0 ? baseFront * cosT : -baseBack * cosT;

      // Extra swept volume on top-right (+X side of forehead/crown) and side part groove at x = -0.042
      const partGroove = gaussian(x + 0.042, y - 0.275, 0.010, 0.035);
      const crestVolume = gaussian(x - 0.015, y - 0.285, 0.048, 0.028);
      const lift = (0.011 * crestVolume - 0.005 * partGroove) * aboveHairline;

      positions.push(x, y + lift, z + 0.003 * crestVolume * aboveHairline);
      uvs.push(uNorm * 3, vNorm * 2);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const capGeo = new THREE.BufferGeometry();
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  capGeo.setIndex(indices);
  capGeo.computeVertexNormals();

  const capMesh = new THREE.Mesh(capGeo, hairMat);
  capMesh.castShadow = true;
  capMesh.receiveShadow = true;
  group.add(capMesh);

  // 2. Swept front bangs & top-crest 3D strands (sweeping from side part x=-0.042 toward +X)
  const frontSweeps = [
    [[-0.044, 0.258, 0.072], [-0.015, 0.264, 0.095], [0.022, 0.254, 0.096], [0.056, 0.236, 0.074]],
    [[-0.040, 0.270, 0.058], [-0.008, 0.280, 0.085], [0.030, 0.270, 0.086], [0.064, 0.248, 0.060]],
    [[-0.038, 0.282, 0.038], [0.002, 0.294, 0.065], [0.040, 0.284, 0.068], [0.070, 0.256, 0.042]],
    [[-0.035, 0.294, 0.014], [0.006, 0.305, 0.038], [0.044, 0.295, 0.044], [0.074, 0.262, 0.018]],
    [[-0.032, 0.298, -0.015], [0.008, 0.306, 0.005], [0.046, 0.295, 0.012], [0.076, 0.260, -0.010]],
    // Forehead lower fringe locks
    [[-0.028, 0.246, 0.084], [0.004, 0.248, 0.100], [0.036, 0.238, 0.094], [0.062, 0.222, 0.072]],
    [[-0.012, 0.242, 0.092], [0.018, 0.242, 0.099], [0.046, 0.230, 0.088], [0.068, 0.214, 0.064]]
  ];
  for (const pts of frontSweeps) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 18, 0.008, 0.011, 0.004, hairMat));
  }

  // 3. Right-side locks (sweeping down & back from the side part x=-0.042)
  const rightSideLocks = [
    [[-0.048, 0.262, 0.056], [-0.068, 0.242, 0.048], [-0.077, 0.212, 0.034], [-0.076, 0.180, 0.020]],
    [[-0.050, 0.274, 0.028], [-0.072, 0.252, 0.020], [-0.081, 0.218, 0.006], [-0.078, 0.185, -0.008]],
    [[-0.046, 0.285, -0.005], [-0.072, 0.260, -0.015], [-0.082, 0.222, -0.028], [-0.078, 0.175, -0.035]]
  ];
  for (const pts of rightSideLocks) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 16, 0.007, 0.010, 0.004, hairMat));
  }

  // 4. Left-side temple & sideburn locks (+X side)
  const leftSideLocks = [
    [[0.064, 0.240, 0.054], [0.075, 0.212, 0.042], [0.076, 0.182, 0.028], [0.072, 0.155, 0.024]],
    [[0.072, 0.248, 0.022], [0.081, 0.218, 0.012], [0.080, 0.186, -0.002], [0.075, 0.158, -0.010]],
    [[0.068, 0.252, -0.018], [0.079, 0.218, -0.028], [0.079, 0.180, -0.038], [0.072, 0.145, -0.045]]
  ];
  for (const pts of leftSideLocks) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 16, 0.007, 0.010, 0.004, hairMat));
  }

  // 5. Back crown & nape locks
  const backLocks = [
    [[-0.032, 0.285, -0.048], [-0.044, 0.240, -0.084], [-0.042, 0.180, -0.098], [-0.034, 0.118, -0.078]],
    [[0.0, 0.292, -0.054], [0.0, 0.245, -0.092], [0.0, 0.182, -0.104], [0.0, 0.115, -0.080]],
    [[0.034, 0.285, -0.048], [0.046, 0.240, -0.084], [0.044, 0.180, -0.098], [0.034, 0.118, -0.078]]
  ];
  for (const pts of backLocks) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    group.add(createTaperedStrand(curve, 18, 0.009, 0.012, 0.005, hairMat));
  }

  return group;
}

/**
 * Build volumetric 3D short full beard, moustache, soul patch, and jawline tufts.
 */
function buildBeard() {
  const group = new THREE.Group();
  group.name = 'FullBeard';

  const { map, bumpMap } = createHairTextures();
  const beardMat = new THREE.MeshStandardMaterial({
    color: 0x201510,
    map,
    bumpMap,
    bumpScale: 0.0038,
    roughness: 0.88,
    metalness: 0.02
  });

  // 1. Sculpted 3D beard shell wrapping chin, jawline, and lower cheeks
  const segU = 48;
  const segV = 24;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const vNorm = iv / segV;
    // y from under-chin (0.073) to upper cheek/sideburn (0.162)
    const y = 0.073 + vNorm * (0.162 - 0.073);

    for (let iu = 0; iu <= segU; iu++) {
      const uNorm = iu / segU;
      // Wrap from -108 deg to +108 deg around front +Z
      const theta = (uNorm - 0.5) * Math.PI * 1.18;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Base jaw/cheek radii matching head mesh + 3.5mm beard thickness
      const tJaw = smoothstep(0.073, 0.162, y);
      const rx = 0.062 * (1 - tJaw) + 0.076 * tJaw;
      const zFront = 0.088 * (1 - smoothstep(0.073, 0.088, y)) + 0.098 * smoothstep(0.073, 0.088, y);

      // Taper thickness to 0 around the mouth opening and upper cheek fade
      const mouthHole = gaussian(rx * sinT, y - 0.125, 0.024, 0.015);
      const upperCheekFade = smoothstep(0.162, 0.128, y) + 0.65 * smoothstep(0.55, 0.92, Math.abs(sinT));
      const edgeFade = smoothstep(0.0, 0.15, vNorm) * (1 - smoothstep(0.85, 1.0, vNorm)) *
        smoothstep(0.0, 0.12, uNorm) * (1 - smoothstep(0.88, 1.0, uNorm));

      const thickness = clamp(0.0042 * edgeFade * clamp(upperCheekFade, 0, 1) * (1 - mouthHole), 0, 0.005);

      const x = (rx + thickness) * sinT;
      const z = (zFront + thickness * 1.15) * cosT;
      const ySculpt = y - 0.003 * (1 - tJaw) * cosT;

      positions.push(x, ySculpt, z);
      uvs.push(uNorm * 4, vNorm * 2);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const beardGeo = new THREE.BufferGeometry();
  beardGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  beardGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  beardGeo.setIndex(indices);
  beardGeo.computeVertexNormals();

  const beardShell = new THREE.Mesh(beardGeo, beardMat);
  beardShell.castShadow = true;
  beardShell.receiveShadow = true;
  group.add(beardShell);

  // 2. 3D Moustache (left & right halves sweeping around upper lip)
  for (const side of [-1, 1]) {
    const stacheCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.002, 0.1355, 0.107),
      new THREE.Vector3(side * 0.014, 0.1345, 0.1055),
      new THREE.Vector3(side * 0.025, 0.1295, 0.0985),
      new THREE.Vector3(side * 0.031, 0.120, 0.090)
    ]);
    group.add(createTaperedStrand(stacheCurve, 14, 0.0042, 0.0052, 0.0032, beardMat));
  }

  // 3. Soul patch / central lower-lip tuft
  const soulCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.114, 0.1025),
    new THREE.Vector3(0, 0.104, 0.0995),
    new THREE.Vector3(0, 0.093, 0.0985)
  ]);
  group.add(createTaperedStrand(soulCurve, 8, 0.0038, 0.0045, 0.0030, beardMat));

  // 4. Layered 3D jawline & chin beard tufts for crisp 3/4 and side silhouette
  for (let i = -4; i <= 4; i++) {
    const ang = i * 0.22;
    const sinA = Math.sin(ang);
    const cosA = Math.cos(ang);
    const tuftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.064 * sinA, 0.108, 0.096 * cosA),
      new THREE.Vector3(0.065 * sinA, 0.092, 0.098 * cosA),
      new THREE.Vector3(0.061 * sinA, 0.079, 0.092 * cosA)
    ]);
    group.add(createTaperedStrand(tuftCurve, 8, 0.004, 0.005, 0.0025, beardMat));
  }

  return group;
}

/**
 * Build and return the complete PersonHead THREE.Group.
 * Local origin (0,0,0) = neck-base collar junction, facing +Z.
 */
export function buildPersonHead() {
  const group = new THREE.Group();
  group.name = 'PersonHead';

  const { albedoTex, bumpTex, roughTex, ready } = buildPortraitTextures();

  const skinMat = new THREE.MeshStandardMaterial({
    map: albedoTex,
    bumpMap: bumpTex,
    bumpScale: 0.0014,
    roughnessMap: roughTex,
    roughness: 1.0,
    metalness: 0.02
  });

  // Main continuous head + neck + collarbone mesh
  const headGeo = createHeadGeometry();
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.name = 'HeadNeckMesh';
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  group.add(headMesh);

  // Solid ear material matching sampled warm skin tone
  const earSkinMat = new THREE.MeshStandardMaterial({
    color: 0xd9a88d,
    roughness: 0.58,
    metalness: 0.02
  });

  // Eyelid skin material matching warm skin tone
  const lidSkinMat = new THREE.MeshStandardMaterial({
    color: 0xd7a58a,
    roughness: 0.54,
    metalness: 0.02
  });

  group.add(buildEyesAndBrows(lidSkinMat));
  group.add(buildEars(earSkinMat));
  group.add(buildHair());
  group.add(buildBeard());

  group.userData.ready = ready;
  return group;
}
