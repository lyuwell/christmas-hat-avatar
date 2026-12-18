/**
 * 轻度节日氛围特效 (OVERLAYS) 与圣诞头像框 (FRAMES) 程序化高清渲染
 * 使用确定性伪随机数，保证编辑画布、圆形预览与高清导出的每一帧完全一致。
 */

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 绘制氛围叠加层（在底图与帽子之上、相框之下）
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w 画布宽度
 * @param {number} h 画布高度
 * @param {string} overlayId
 */
export function drawOverlay(ctx, w, h, overlayId) {
  if (!overlayId || overlayId === 'none') return;
  const minSide = Math.min(w, h);

  ctx.save();
  if (overlayId === 'snow') {
    drawSnowOverlay(ctx, w, h, minSide);
  } else if (overlayId === 'warm') {
    drawWarmOverlay(ctx, w, h, minSide);
  } else if (overlayId === 'sparkle') {
    drawSparkleOverlay(ctx, w, h, minSide);
  }
  ctx.restore();
}

function drawSnowOverlay(ctx, w, h, minSide) {
  // 轻柔冷暖对比暗角，衬托飘雪
  const vignette = ctx.createRadialGradient(
    w * 0.5,
    h * 0.45,
    minSide * 0.25,
    w * 0.5,
    h * 0.5,
    Math.hypot(w, h) * 0.56
  );
  vignette.addColorStop(0, 'rgba(255, 255, 255, 0)');
  vignette.addColorStop(1, 'rgba(180, 215, 255, 0.14)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  const rng = createRng(20251225);

  // 远景柔焦雪花光斑
  for (let i = 0; i < 24; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = minSide * (0.008 + rng() * 0.018);
    const alpha = 0.16 + rng() * 0.26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.55, `rgba(235, 246, 255, ${alpha * 0.5})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 清晰小雪点与精致六瓣雪花（偏外圈分布，避免遮挡画面中央人脸）
  for (let i = 0; i < 42; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const distFromCenter = Math.hypot((x - w * 0.5) / (w * 0.5), (y - h * 0.5) / (h * 0.5));
    const centerFade = Math.min(1, Math.max(0.35, distFromCenter));
    const r = minSide * (0.0022 + rng() * 0.0042);
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.45 + rng() * 0.4) * centerFade})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + rng() * 0.4;
    const dist = 0.34 + rng() * 0.14;
    const x = w * 0.5 + Math.cos(angle) * w * dist;
    const y = h * 0.5 + Math.sin(angle) * h * dist;
    const size = minSide * (0.014 + rng() * 0.012);
    drawSnowflake(ctx, x, y, size, 0.48 + rng() * 0.3, rng() * Math.PI);
  }
}

function drawWarmOverlay(ctx, w, h, minSide) {
  // 右上与左上暖金壁炉光晕
  const topGlow = ctx.createRadialGradient(
    w * 0.18,
    h * 0.12,
    0,
    w * 0.18,
    h * 0.12,
    minSide * 0.85
  );
  topGlow.addColorStop(0, 'rgba(255, 214, 130, 0.28)');
  topGlow.addColorStop(0.45, 'rgba(245, 168, 76, 0.12)');
  topGlow.addColorStop(1, 'rgba(245, 168, 76, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, w, h);

  const bottomGlow = ctx.createRadialGradient(
    w * 0.85,
    h * 0.88,
    0,
    w * 0.85,
    h * 0.88,
    minSide * 0.72
  );
  bottomGlow.addColorStop(0, 'rgba(230, 108, 76, 0.22)');
  bottomGlow.addColorStop(0.55, 'rgba(210, 128, 60, 0.08)');
  bottomGlow.addColorStop(1, 'rgba(210, 128, 60, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, w, h);

  // 柔和暖色胶片暗角
  const vignette = ctx.createRadialGradient(
    w * 0.5,
    h * 0.48,
    minSide * 0.32,
    w * 0.5,
    h * 0.5,
    Math.hypot(w, h) * 0.55
  );
  vignette.addColorStop(0, 'rgba(255, 232, 188, 0.04)');
  vignette.addColorStop(1, 'rgba(54, 22, 12, 0.22)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  // 散景暖金光斑（边缘点缀）
  const rng = createRng(12242025);
  const colors = [
    [255, 224, 150],
    [255, 186, 112],
    [255, 242, 200],
  ];
  for (let i = 0; i < 16; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 0.33 + rng() * 0.2;
    const x = w * 0.5 + Math.cos(angle) * w * dist;
    const y = h * 0.5 + Math.sin(angle) * h * dist;
    const r = minSide * (0.016 + rng() * 0.032);
    const [cr, cg, cb] = colors[i % colors.length];
    const alpha = 0.14 + rng() * 0.2;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${alpha})`);
    g.addColorStop(0.7, `rgba(${cr}, ${cg}, ${cb}, ${alpha * 0.35})`);
    g.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSparkleOverlay(ctx, w, h, minSide) {
  const rng = createRng(991225);

  // 细微金银星尘点
  for (let i = 0; i < 36; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const dist = Math.hypot((x - w * 0.5) / (w * 0.5), (y - h * 0.5) / (h * 0.5));
    const fade = Math.min(1, Math.max(0.28, dist));
    const r = minSide * (0.002 + rng() * 0.004);
    const isGold = rng() > 0.42;
    ctx.fillStyle = isGold
      ? `rgba(255, 226, 146, ${(0.55 + rng() * 0.4) * fade})`
      : `rgba(255, 255, 255, ${(0.55 + rng() * 0.4) * fade})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 四角星芒（主要分布在四周与上半部）
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + rng() * 0.35;
    const dist = 0.33 + rng() * 0.17;
    const x = w * 0.5 + Math.cos(angle) * w * dist;
    const y = h * 0.5 + Math.sin(angle) * h * dist;
    const size = minSide * (0.015 + rng() * 0.018);
    const isGold = i % 2 === 0;
    drawFourPointStar(
      ctx,
      x,
      y,
      size,
      isGold ? 'rgba(255, 225, 140, 0.92)' : 'rgba(255, 252, 244, 0.92)'
    );
  }
}

/**
 * 绘制节日相框（最顶层）
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w
 * @param {number} h
 * @param {string} frameId
 */
export function drawFrame(ctx, w, h, frameId) {
  if (!frameId || frameId === 'none') return;
  const minSide = Math.min(w, h);

  ctx.save();
  switch (frameId) {
    case 'holly':
      drawHollyFrame(ctx, w, h, minSide);
      break;
    case 'lights':
      drawLightsFrame(ctx, w, h, minSide);
      break;
    case 'frost':
      drawFrostFrame(ctx, w, h, minSide);
      break;
    case 'gold-line':
      drawGoldLineFrame(ctx, w, h, minSide);
      break;
    case 'candy':
      drawCandyFrame(ctx, w, h, minSide);
      break;
    default:
      break;
  }
  ctx.restore();
}

function drawHollyFrame(ctx, w, h, minSide) {
  const pad = minSide * 0.036;
  const r = minSide * 0.05;

  // 柔和深绿边缘光晕
  ctx.strokeStyle = 'rgba(18, 66, 44, 0.45)';
  ctx.lineWidth = minSide * 0.042;
  ctx.strokeRect(0, 0, w, h);

  // 内侧细金边
  ctx.strokeStyle = 'rgba(243, 201, 121, 0.85)';
  ctx.lineWidth = Math.max(2, minSide * 0.005);
  roundRectPath(ctx, pad, pad, w - pad * 2, h - pad * 2, r);
  ctx.stroke();

  // 四角冬青叶簇与红浆果
  const corners = [
    { x: pad * 1.15, y: pad * 1.15, baseAngle: Math.PI * 0.25 },
    { x: w - pad * 1.15, y: pad * 1.15, baseAngle: Math.PI * 0.75 },
    { x: w - pad * 1.15, y: h - pad * 1.15, baseAngle: -Math.PI * 0.75 },
    { x: pad * 1.15, y: h - pad * 1.15, baseAngle: -Math.PI * 0.25 },
  ];
  const leafLen = minSide * 0.088;

  for (const c of corners) {
    drawHollyLeaf(ctx, c.x, c.y, leafLen, c.baseAngle - 0.58, '#1d6b45', '#0f442a');
    drawHollyLeaf(ctx, c.x, c.y, leafLen, c.baseAngle + 0.58, '#247c50', '#124d30');
    drawHollyLeaf(ctx, c.x, c.y, leafLen * 0.86, c.baseAngle, '#2e8d5b', '#175938');

    // 三颗立体红浆果
    const berryR = minSide * 0.0155;
    const offsets = [
      [0, -berryR * 0.72],
      [-berryR * 0.78, berryR * 0.6],
      [berryR * 0.78, berryR * 0.6],
    ];
    for (const [ox, oy] of offsets) {
      drawBerry(ctx, c.x + ox, c.y + oy, berryR);
    }
  }

  // 上下中央轻盈金点点缀
  drawFourPointStar(ctx, w * 0.5, pad, minSide * 0.02, 'rgba(255, 224, 148, 0.95)');
  drawFourPointStar(ctx, w * 0.5, h - pad, minSide * 0.02, 'rgba(255, 224, 148, 0.95)');
}

function drawHollyLeaf(ctx, x, y, len, angle, fillLight, fillDark) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const w = len * 0.42;

  const grad = ctx.createLinearGradient(0, -w, len, w);
  grad.addColorStop(0, fillLight);
  grad.addColorStop(1, fillDark);

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.25, -w * 0.95, len * 0.45, -w * 0.58);
  ctx.quadraticCurveTo(len * 0.68, -w * 0.9, len, 0);
  ctx.quadraticCurveTo(len * 0.68, w * 0.9, len * 0.45, w * 0.58);
  ctx.quadraticCurveTo(len * 0.25, w * 0.95, 0, 0);
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = len * 0.14;
  ctx.fill();

  // 叶脉
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(182, 232, 198, 0.45)';
  ctx.lineWidth = Math.max(1, len * 0.035);
  ctx.beginPath();
  ctx.moveTo(len * 0.08, 0);
  ctx.lineTo(len * 0.86, 0);
  ctx.stroke();
  ctx.restore();
}

function drawBerry(ctx, x, y, r) {
  ctx.save();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, '#ff6b72');
  g.addColorStop(0.55, '#c91f2f');
  g.addColorStop(1, '#750c17');
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = r * 0.45;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.arc(x - r * 0.32, y - r * 0.32, r * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLightsFrame(ctx, w, h, minSide) {
  const palette = [
    { core: '#fff5cf', glow: 'rgba(255, 206, 92, 0.82)' },
    { core: '#ffd5d8', glow: 'rgba(255, 76, 92, 0.78)' },
    { core: '#d4ffe8', glow: 'rgba(72, 224, 148, 0.72)' },
    { core: '#ffe2b8', glow: 'rgba(255, 160, 64, 0.78)' },
  ];

  // 顶部与底部双垂弧灯串线
  const drawStrand = (yBase, sag, flip) => {
    const startX = -w * 0.02;
    const endX = w * 1.02;
    const midX = w * 0.5;
    const ctrlY = yBase + (flip ? -sag : sag);

    ctx.save();
    ctx.strokeStyle = 'rgba(32, 46, 38, 0.85)';
    ctx.lineWidth = Math.max(2, minSide * 0.006);
    ctx.beginPath();
    ctx.moveTo(startX, yBase);
    ctx.quadraticCurveTo(midX, ctrlY, endX, yBase);
    ctx.stroke();

    const bulbs = 9;
    for (let i = 1; i <= bulbs; i++) {
      const t = i / (bulbs + 1);
      const inv = 1 - t;
      const bx = inv * inv * startX + 2 * inv * t * midX + t * t * endX;
      const by = inv * inv * yBase + 2 * inv * t * ctrlY + t * t * yBase;
      const color = palette[(i + (flip ? 2 : 0)) % palette.length];
      const glowR = minSide * 0.048;
      const bulbR = minSide * 0.013;

      const g = ctx.createRadialGradient(bx, by, 0, bx, by, glowR);
      g.addColorStop(0, color.core);
      g.addColorStop(0.28, color.glow);
      g.addColorStop(1, 'rgba(255, 200, 100, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, glowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = color.core;
      ctx.beginPath();
      ctx.arc(bx, by, bulbR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  drawStrand(minSide * 0.032, minSide * 0.072, false);
  drawStrand(h - minSide * 0.032, minSide * 0.062, true);

  // 左右轻柔暖金边线
  const pad = minSide * 0.026;
  ctx.strokeStyle = 'rgba(255, 218, 138, 0.42)';
  ctx.lineWidth = Math.max(1.5, minSide * 0.0035);
  roundRectPath(ctx, pad, pad, w - pad * 2, h - pad * 2, minSide * 0.04);
  ctx.stroke();
}

function drawFrostFrame(ctx, w, h, minSide) {
  // 四周冰霜渐层柔雾
  const edge = minSide * 0.14;
  const drawEdgeGrad = (x0, y0, x1, y1) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(225, 244, 255, 0.52)');
    g.addColorStop(0.45, 'rgba(190, 228, 255, 0.18)');
    g.addColorStop(1, 'rgba(190, 228, 255, 0)');
    return g;
  };

  ctx.fillStyle = drawEdgeGrad(0, 0, 0, edge);
  ctx.fillRect(0, 0, w, edge);
  ctx.fillStyle = drawEdgeGrad(0, h, 0, h - edge);
  ctx.fillRect(0, h - edge, w, edge);
  ctx.fillStyle = drawEdgeGrad(0, 0, edge, 0);
  ctx.fillRect(0, 0, edge, h);
  ctx.fillStyle = drawEdgeGrad(w, 0, w - edge, 0);
  ctx.fillRect(w - edge, 0, edge, h);

  // 细冰晶内框
  const pad = minSide * 0.032;
  ctx.strokeStyle = 'rgba(235, 248, 255, 0.78)';
  ctx.lineWidth = Math.max(1.8, minSide * 0.0045);
  roundRectPath(ctx, pad, pad, w - pad * 2, h - pad * 2, minSide * 0.045);
  ctx.stroke();

  // 四角与四边精致雪花结晶
  const flakes = [
    [pad * 2.1, pad * 2.1, 0.052, 0.92, 0.2],
    [w - pad * 2.1, pad * 2.1, 0.052, 0.92, 0.7],
    [pad * 2.1, h - pad * 2.1, 0.052, 0.92, 0.4],
    [w - pad * 2.1, h - pad * 2.1, 0.052, 0.92, 0.9],
    [w * 0.5, pad * 1.3, 0.03, 0.75, 0.1],
    [w * 0.5, h - pad * 1.3, 0.03, 0.75, 0.5],
    [pad * 1.3, h * 0.5, 0.026, 0.7, 0.3],
    [w - pad * 1.3, h * 0.5, 0.026, 0.7, 0.8],
  ];
  for (const [fx, fy, sizeRatio, alpha, rot] of flakes) {
    drawSnowflake(ctx, fx, fy, minSide * sizeRatio, alpha, rot);
  }
}

function drawGoldLineFrame(ctx, w, h, minSide) {
  const outerPad = minSide * 0.03;
  const innerPad = minSide * 0.052;
  const radius = minSide * 0.042;

  const goldGrad = ctx.createLinearGradient(0, 0, w, h);
  goldGrad.addColorStop(0, '#fff0c4');
  goldGrad.addColorStop(0.35, '#e8b95a');
  goldGrad.addColorStop(0.65, '#ffe8a8');
  goldGrad.addColorStop(1, '#c78c2d');

  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = minSide * 0.015;

  // 外圈主金线
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = Math.max(2.5, minSide * 0.0075);
  roundRectPath(ctx, outerPad, outerPad, w - outerPad * 2, h - outerPad * 2, radius);
  ctx.stroke();

  // 内圈细金线
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 232, 168, 0.65)';
  ctx.lineWidth = Math.max(1.2, minSide * 0.003);
  roundRectPath(ctx, innerPad, innerPad, w - innerPad * 2, h - innerPad * 2, radius * 0.72);
  ctx.stroke();

  // 四角星芒装饰
  const cornerPts = [
    [outerPad, outerPad],
    [w - outerPad, outerPad],
    [w - outerPad, h - outerPad],
    [outerPad, h - outerPad],
  ];
  for (const [cx, cy] of cornerPts) {
    drawFourPointStar(ctx, cx, cy, minSide * 0.024, '#fff2c9');
  }
}

function drawCandyFrame(ctx, w, h, minSide) {
  const border = minSide * 0.04;

  // 离屏绘制拐杖糖红白斜纹，仅保留边框区域
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.rect(border, border, w - border * 2, h - border * 2);
  ctx.clip('evenodd');

  ctx.fillStyle = '#fff9f2';
  ctx.fillRect(0, 0, w, h);

  const stripeStep = minSide * 0.068;
  ctx.fillStyle = '#cf2837';
  const diag = w + h;
  for (let d = -diag; d < diag * 2; d += stripeStep) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + stripeStep * 0.44, 0);
    ctx.lineTo(d + stripeStep * 0.44 - h, h);
    ctx.lineTo(d - h, h);
    ctx.closePath();
    ctx.fill();
  }

  // 绿细条点缀增加圣诞氛围
  ctx.fillStyle = '#1f7a4c';
  for (let d = -diag + stripeStep * 0.56; d < diag * 2; d += stripeStep) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + stripeStep * 0.1, 0);
    ctx.lineTo(d + stripeStep * 0.1 - h, h);
    ctx.lineTo(d - h, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 内边缘金线与微阴影，使边框与照片自然分隔
  ctx.strokeStyle = 'rgba(248, 212, 138, 0.92)';
  ctx.lineWidth = Math.max(2, minSide * 0.005);
  ctx.strokeRect(border, border, w - border * 2, h - border * 2);
}

function drawSnowflake(ctx, x, y, r, alpha, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.lineWidth = Math.max(1.2, r * 0.1);
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(180, 225, 255, 0.65)';
  ctx.shadowBlur = r * 0.25;

  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    // 分叉
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(-r * 0.24, -r * 0.78);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(r * 0.24, -r * 0.78);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFourPointStar(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = r * 0.65;
  ctx.beginPath();
  const inner = r * 0.24;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : inner;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
