/**
 * 交互式多人脸圣诞帽画布编辑器
 * - 所有帽子坐标均以原图像素空间存储，切换「原图 / 1:1 正方形」时位置精准无损
 * - 支持鼠标与触控单指拖拽、角落控制点缩放旋转、快速翻转/删除、双指捏合缩放旋转
 * - 支持圆形微信头像实时预览、参考线遮罩与高清无水印 PNG 导出
 */

import { getHatById, loadImage } from './assets.js?v=2';
import { drawFrame, drawOverlay } from './decorations.js?v=2';

const HANDLE_RADIUS_CSS = 15;
const HANDLE_HIT_PADDING = 10;

let nextHatUid = 1;

export class AvatarEditor {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Object} [callbacks]
   * @param {(state: Object) => void} [callbacks.onChange]
   */
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onChange = callbacks.onChange || (() => {});

    /** @type {HTMLImageElement | null} */
    this.baseImage = null;
    this.srcWidth = 0;
    this.srcHeight = 0;

    /** @type {Array<any>} */
    this.detectedFaces = [];
    /** @type {Array<any>} */
    this.hats = [];
    /** @type {number | null} */
    this.selectedUid = null;

    this.activeHatId = 'classic-plush';
    this.frameId = 'none';
    this.overlayId = 'none';
    this.cropMode = 'original'; // 'original' | 'square'
    this.showCircleGuide = false;

    this.cropRect = { x: 0, y: 0, w: 0, h: 0 };
    this.cssWidth = 0;
    this.cssHeight = 0;
    this.dpr = 1;

    /** @type {Map<string, HTMLImageElement>} */
    this.hatImages = new Map();

    // Pointer interaction state
    this.activePointers = new Map();
    this.interaction = null; // { mode: 'drag' | 'transform' | 'pinch', ... }
    this.hoveredHandle = null;

    this._bindEvents();
  }

  hasImage() {
    return Boolean(this.baseImage && this.srcWidth > 0 && this.srcHeight > 0);
  }

  getSelectedHat() {
    if (this.selectedUid == null) return null;
    return this.hats.find((h) => h.uid === this.selectedUid) || null;
  }

  getStateSummary() {
    const selected = this.getSelectedHat();
    const cropMin = Math.min(this.cropRect.w || 1, this.cropRect.h || 1);
    return {
      hasImage: this.hasImage(),
      hatCount: this.hats.length,
      faceCount: this.detectedFaces.length,
      selectedUid: this.selectedUid,
      selectedHat: selected
        ? {
            uid: selected.uid,
            hatId: selected.hatId,
            flipX: selected.flipX,
            rotationDeg: Math.round(((selected.rotation * 180) / Math.PI) % 360),
            scalePct: Math.round((selected.width / Math.max(1, cropMin)) * 100),
          }
        : null,
      activeHatId: this.activeHatId,
      frameId: this.frameId,
      overlayId: this.overlayId,
      cropMode: this.cropMode,
      showCircleGuide: this.showCircleGuide,
      srcWidth: this.srcWidth,
      srcHeight: this.srcHeight,
      cropWidth: Math.round(this.cropRect.w),
      cropHeight: Math.round(this.cropRect.h),
    };
  }

  /**
   * 载入新底图并清空当前帽子
   * @param {HTMLImageElement} img
   */
  setImage(img) {
    this.baseImage = img;
    this.srcWidth = img.naturalWidth || img.width;
    this.srcHeight = img.naturalHeight || img.height;
    this.detectedFaces = [];
    this.hats = [];
    this.selectedUid = null;
    this._updateCropRect();
    this.resize();
    this.render();
    this._emitChange();
  }

  /**
   * 根据人脸识别结果自动佩戴圣诞帽；未检出人脸时自动进入兜底模式
   * @param {Array<any>} faces
   * @param {string} [hatId]
   * @returns {Promise<{ mode: 'auto' | 'fallback', count: number }>}
   */
  async applyDetectedFaces(faces, hatId = this.activeHatId) {
    this.detectedFaces = Array.isArray(faces) ? faces : [];
    this.activeHatId = hatId;
    this._updateCropRect();

    const hatDef = getHatById(hatId);
    await this._ensureHatImage(hatDef);

    this.hats = [];
    if (this.detectedFaces.length > 0) {
      this.detectedFaces.forEach((face, idx) => {
        const item = this._createHatForFace(face, hatDef, idx);
        this.hats.push(item);
      });
      // 单人时默认选中方便直接微调；多人时不强选单个，方便一键切换全员帽子
      this.selectedUid = this.hats.length === 1 ? this.hats[0].uid : null;
      this.resize();
      this.render();
      this._emitChange();
      return { mode: 'auto', count: this.hats.length };
    }

    // 兜底模式：未检出人脸（如动漫/宠物/背影），在画面中上方放置一顶默认帽子并选中
    const fallbackItem = this._createFallbackHat(hatDef);
    this.hats.push(fallbackItem);
    this.selectedUid = fallbackItem.uid;
    this.resize();
    this.render();
    this._emitChange();
    return { mode: 'fallback', count: 1 };
  }

  /**
   * 手动新增一顶圣诞帽并立即选中
   * @param {string} [hatId]
   */
  async addManualHat(hatId = this.activeHatId) {
    if (!this.hasImage()) return null;
    this.activeHatId = hatId;
    const hatDef = getHatById(hatId);
    await this._ensureHatImage(hatDef);

    const offsetStep = (this.hats.length % 5) * 0.035;
    const cropMin = Math.min(this.cropRect.w, this.cropRect.h);
    const item = {
      uid: nextHatUid++,
      hatId: hatDef.id,
      x: this.cropRect.x + this.cropRect.w * (0.5 + (offsetStep - 0.05)),
      y: this.cropRect.y + this.cropRect.h * (0.34 + offsetStep),
      width: cropMin * 0.34 * (hatDef.widthFactor / 1.55),
      rotation: 0,
      flipX: false,
      autoFaceIndex: null,
      manuallyMoved: true,
    };
    this.hats.push(item);
    this.selectedUid = item.uid;
    this.render();
    this._emitChange();
    return item;
  }

  /**
   * 切换头饰款式：若有选中帽子则替换当前选中，否则替换画布上的全部帽子
   * @param {string} hatId
   * @param {{ applyAll?: boolean }} [opts]
   */
  async selectHatStyle(hatId, opts = {}) {
    this.activeHatId = hatId;
    const newDef = getHatById(hatId);
    await this._ensureHatImage(newDef);

    if (!this.hasImage()) {
      this._emitChange();
      return;
    }

    if (this.hats.length === 0) {
      await this.addManualHat(hatId);
      return;
    }

    const targets =
      !opts.applyAll && this.selectedUid != null
        ? this.hats.filter((h) => h.uid === this.selectedUid)
        : this.hats;

    for (const item of targets) {
      const oldDef = getHatById(item.hatId);
      const ratio = newDef.widthFactor / Math.max(0.5, oldDef.widthFactor);
      item.hatId = newDef.id;
      item.width = this._clampWidth(item.width * ratio);

      // 若该帽子仍处于自动贴合状态，则顺便按新头饰的 crownLift 重算头顶锚点
      if (!item.manuallyMoved && item.autoFaceIndex != null) {
        const face = this.detectedFaces[item.autoFaceIndex];
        if (face) {
          item.x = face.foreheadX + face.upX * face.faceHeight * newDef.crownLift;
          item.y = face.foreheadY + face.upY * face.faceHeight * newDef.crownLift;
        }
      }
    }

    this.render();
    this._emitChange();
  }

  flipSelectedHat() {
    const item = this.getSelectedHat();
    if (!item) return;
    item.flipX = !item.flipX;
    this.render();
    this._emitChange();
  }

  deleteSelectedHat() {
    if (this.selectedUid == null) return;
    this.hats = this.hats.filter((h) => h.uid !== this.selectedUid);
    this.selectedUid = null;
    this.render();
    this._emitChange();
  }

  clearAllHats() {
    this.hats = [];
    this.selectedUid = null;
    this.render();
    this._emitChange();
  }

  setSelectedScalePct(pct) {
    const item = this.getSelectedHat();
    if (!item || !this.hasImage()) return;
    const cropMin = Math.min(this.cropRect.w, this.cropRect.h);
    item.width = this._clampWidth((cropMin * pct) / 100);
    item.manuallyMoved = true;
    this.render();
    this._emitChange();
  }

  setSelectedRotationDeg(deg) {
    const item = this.getSelectedHat();
    if (!item) return;
    item.rotation = (deg * Math.PI) / 180;
    item.manuallyMoved = true;
    this.render();
    this._emitChange();
  }

  nudgeSelectedHat(dxPx, dyPx) {
    const item = this.getSelectedHat();
    if (!item || !this.hasImage()) return;
    const stepScale = this.cropRect.w / Math.max(1, this.cssWidth);
    item.x += dxPx * stepScale;
    item.y += dyPx * stepScale;
    item.manuallyMoved = true;
    this.render();
    this._emitChange();
  }

  deselect() {
    if (this.selectedUid == null) return;
    this.selectedUid = null;
    this.render();
    this._emitChange();
  }

  setFrame(frameId) {
    this.frameId = frameId || 'none';
    this.render();
    this._emitChange();
  }

  setOverlay(overlayId) {
    this.overlayId = overlayId || 'none';
    this.render();
    this._emitChange();
  }

  setCropMode(mode) {
    const next = mode === 'square' ? 'square' : 'original';
    if (this.cropMode === next) return;
    this.cropMode = next;
    this._updateCropRect();
    this.resize();
    this.render();
    this._emitChange();
  }

  setShowCircleGuide(enabled) {
    this.showCircleGuide = Boolean(enabled);
    this.render();
    this._emitChange();
  }

  /**
   * 自适应父容器尺寸，保持精确长宽比与高清 DPR
   */
  resize() {
    if (!this.hasImage()) return;
    const container = this.canvas.parentElement;
    if (!container) return;

    const maxW = Math.max(240, container.clientWidth);
    const maxH = Math.max(260, container.clientHeight || 520);
    const aspect = this.cropRect.w / Math.max(1, this.cropRect.h);

    let drawW = maxW;
    let drawH = drawW / aspect;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * aspect;
    }

    this.cssWidth = Math.max(1, Math.round(drawW));
    this.cssHeight = Math.max(1, Math.round(drawH));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.style.width = `${this.cssWidth}px`;
    this.canvas.style.height = `${this.cssHeight}px`;
    this.canvas.width = Math.round(this.cssWidth * this.dpr);
    this.canvas.height = Math.round(this.cssHeight * this.dpr);
    this.render();
  }

  /**
   * 渲染主编辑画布（含选中框与圆形参考线）
   */
  render() {
    if (!this.hasImage() || !this.cssWidth || !this.cssHeight) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);

    this._renderComposite(ctx, this.cssWidth, this.cssHeight);

    if (this.showCircleGuide) {
      this._drawCircleGuide(ctx, this.cssWidth, this.cssHeight);
    }

    const selected = this.getSelectedHat();
    if (selected) {
      this._drawSelectionOverlay(ctx, selected);
    }

    ctx.restore();
  }

  /**
   * 将当前纯净合成画面渲染到任意目标 Canvas（用于微信圆形小预览）
   * @param {HTMLCanvasElement} targetCanvas
   */
  renderPreviewTo(targetCanvas) {
    if (!targetCanvas || !this.hasImage()) return;
    const tctx = targetCanvas.getContext('2d');
    if (!tctx) return;

    const size = targetCanvas.width;
    tctx.save();
    tctx.clearRect(0, 0, size, size);

    // 圆形头像预览始终按中心 1:1 裁切展示微信实际效果
    const origCrop = this.cropRect;
    const minSide = Math.min(origCrop.w, origCrop.h);
    const previewCrop = {
      x: origCrop.x + (origCrop.w - minSide) * 0.5,
      y: origCrop.y + (origCrop.h - minSide) * 0.5,
      w: minSide,
      h: minSide,
    };

    this._renderComposite(tctx, size, size, previewCrop);
    tctx.restore();
  }

  /**
   * 导出高清无水印 PNG（自动保证清晰度并限制超大内存上限）
   * @returns {Promise<{ blob: Blob, dataUrl: string, width: number, height: number }>}
   */
  async exportPNG() {
    if (!this.hasImage()) {
      throw new Error('请先上传头像图片');
    }

    // 确保所有用到的帽子图片已加载
    await Promise.all(this.hats.map((h) => this._ensureHatImage(getHatById(h.hatId))));

    const maxExportSide = 2048;
    const minExportSide = 1024;
    const cropW = this.cropRect.w;
    const cropH = this.cropRect.h;
    const longSide = Math.max(cropW, cropH);

    let scale = 1;
    if (longSide > maxExportSide) {
      scale = maxExportSide / longSide;
    } else if (longSide < minExportSide) {
      scale = minExportSide / longSide;
    }

    const outW = Math.max(1, Math.round(cropW * scale));
    const outH = Math.max(1, Math.round(cropH * scale));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const octx = outCanvas.getContext('2d');

    this._renderComposite(octx, outW, outH, this.cropRect);

    const blob = await new Promise((resolve, reject) => {
      outCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('生成图片失败'))),
        'image/png',
        1
      );
    });
    const dataUrl = outCanvas.toDataURL('image/png');
    return { blob, dataUrl, width: outW, height: outH };
  }

  // ==================== 内部渲染与几何计算 ====================

  async _ensureHatImage(hatDef) {
    if (this.hatImages.has(hatDef.id)) {
      return this.hatImages.get(hatDef.id);
    }
    const img = await loadImage(hatDef.src);
    this.hatImages.set(hatDef.id, img);
    return img;
  }

  _createHatForFace(face, hatDef, faceIdx) {
    const anchorX = face.foreheadX + face.upX * face.faceHeight * hatDef.crownLift;
    const anchorY = face.foreheadY + face.upY * face.faceHeight * hatDef.crownLift;
    return {
      uid: nextHatUid++,
      hatId: hatDef.id,
      x: anchorX,
      y: anchorY,
      width: this._clampWidth(face.headWidth * hatDef.widthFactor),
      rotation: face.roll,
      flipX: false,
      autoFaceIndex: faceIdx,
      manuallyMoved: false,
    };
  }

  _createFallbackHat(hatDef) {
    const cropMin = Math.min(this.cropRect.w, this.cropRect.h);
    return {
      uid: nextHatUid++,
      hatId: hatDef.id,
      x: this.cropRect.x + this.cropRect.w * 0.5,
      y: this.cropRect.y + this.cropRect.h * 0.34,
      width: this._clampWidth(cropMin * 0.38 * (hatDef.widthFactor / 1.55)),
      rotation: 0,
      flipX: false,
      autoFaceIndex: null,
      manuallyMoved: false,
    };
  }

  _updateCropRect() {
    if (!this.hasImage()) {
      this.cropRect = { x: 0, y: 0, w: 0, h: 0 };
      return;
    }

    if (this.cropMode === 'original' || this.srcWidth === this.srcHeight) {
      this.cropRect = { x: 0, y: 0, w: this.srcWidth, h: this.srcHeight };
      return;
    }

    const side = Math.min(this.srcWidth, this.srcHeight);
    let targetCx = this.srcWidth * 0.5;
    let targetCy = this.srcHeight * 0.42; // 略微偏上，留出圣诞帽空间

    if (this.detectedFaces.length > 0) {
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      let totalFaceH = 0;
      for (const f of this.detectedFaces) {
        minX = Math.min(minX, f.bbox.minX);
        minY = Math.min(minY, f.bbox.minY);
        maxX = Math.max(maxX, f.bbox.maxX);
        maxY = Math.max(maxY, f.bbox.maxY);
        totalFaceH += f.faceHeight;
      }
      const avgFaceH = totalFaceH / this.detectedFaces.length;
      targetCx = (minX + maxX) * 0.5;
      targetCy = (minY + maxY) * 0.5 - avgFaceH * 0.28;
    }

    const x = Math.max(0, Math.min(this.srcWidth - side, targetCx - side * 0.5));
    const y = Math.max(0, Math.min(this.srcHeight - side, targetCy - side * 0.5));
    this.cropRect = { x, y, w: side, h: side };
  }

  _clampWidth(w) {
    const base = Math.min(this.srcWidth || 600, this.srcHeight || 600);
    return Math.max(base * 0.08, Math.min(base * 1.45, w));
  }

  _getHatHeight(item) {
    const img = this.hatImages.get(item.hatId);
    if (!img || !img.naturalWidth) return item.width * 0.85;
    return item.width * (img.naturalHeight / img.naturalWidth);
  }

  /**
   * 获取帽子在「旋转后的局部坐标系（以锚点为原点）」中的外接框
   */
  _getHatLocalBox(item) {
    const def = getHatById(item.hatId);
    const w = item.width;
    const h = this._getHatHeight(item);
    const left = item.flipX ? -(1 - def.anchorX) * w : -def.anchorX * w;
    const right = item.flipX ? def.anchorX * w : (1 - def.anchorX) * w;
    const top = -def.anchorY * h;
    const bottom = (1 - def.anchorY) * h;
    return { left, right, top, bottom, width: w, height: h };
  }

  _renderComposite(ctx, outW, outH, crop = this.cropRect) {
    if (!this.baseImage || !crop.w || !crop.h) return;

    const scaleX = outW / crop.w;
    const scaleY = outH / crop.h;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 1. 底图
    ctx.drawImage(
      this.baseImage,
      crop.x,
      crop.y,
      crop.w,
      crop.h,
      0,
      0,
      outW,
      outH
    );

    // 2. 所有圣诞帽
    for (const item of this.hats) {
      const def = getHatById(item.hatId);
      const img = this.hatImages.get(item.hatId);
      if (!img) continue;

      const drawX = (item.x - crop.x) * scaleX;
      const drawY = (item.y - crop.y) * scaleY;
      const drawW = item.width * scaleX;
      const drawH = this._getHatHeight(item) * scaleY;

      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.rotate(item.rotation);
      if (item.flipX) ctx.scale(-1, 1);

      // 柔和贴合接触投影，使帽子自然融入人物发丝与光线
      const shadowAlpha = def.shadowAlpha ?? 0.28;
      ctx.shadowColor = `rgba(12, 8, 6, ${shadowAlpha})`;
      ctx.shadowBlur = Math.max(4, drawW * 0.065);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.max(2, drawW * 0.032);

      if (def.pixelated) {
        ctx.imageSmoothingEnabled = false;
      }

      ctx.drawImage(
        img,
        -def.anchorX * drawW,
        -def.anchorY * drawH,
        drawW,
        drawH
      );
      ctx.restore();
    }

    // 3. 轻度节日氛围叠加
    drawOverlay(ctx, outW, outH, this.overlayId);

    // 4. 圣诞头像相框
    drawFrame(ctx, outW, outH, this.frameId);

    ctx.restore();
  }

  _drawCircleGuide(ctx, w, h) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.5 - 1;

    ctx.save();
    // 圆形外部半透明暗化，直观预览微信圆形裁切边界
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(4, 14, 11, 0.52)';
    ctx.fill('evenodd');

    // 金色虚线圆框
    ctx.strokeStyle = 'rgba(245, 208, 128, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _getSelectionHandlesCanvas(item) {
    const scale = this.cssWidth / Math.max(1, this.cropRect.w);
    const box = this._getHatLocalBox(item);
    const toCanvas = (lx, ly) => {
      const cos = Math.cos(item.rotation);
      const sin = Math.sin(item.rotation);
      const imgX = item.x + lx * cos - ly * sin;
      const imgY = item.y + lx * sin + ly * cos;
      return {
        x: (imgX - this.cropRect.x) * scale,
        y: (imgY - this.cropRect.y) * scale,
      };
    };

    return {
      corners: [
        toCanvas(box.left, box.top),
        toCanvas(box.right, box.top),
        toCanvas(box.right, box.bottom),
        toCanvas(box.left, box.bottom),
      ],
      delete: toCanvas(box.left, box.top),
      flip: toCanvas(box.right, box.top),
      transform: toCanvas(box.right, box.bottom),
    };
  }

  _drawSelectionOverlay(ctx, item) {
    const handles = this._getSelectionHandlesCanvas(item);
    const [tl, tr, br, bl] = handles.corners;

    ctx.save();
    // 虚线选框
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.95)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;

    // 三个触控友好圆形按钮：左上删除、右上翻转、右下缩放+旋转
    this._drawHandleButton(ctx, handles.delete.x, handles.delete.y, 'delete');
    this._drawHandleButton(ctx, handles.flip.x, handles.flip.y, 'flip');
    this._drawHandleButton(ctx, handles.transform.x, handles.transform.y, 'transform');

    ctx.restore();
  }

  _drawHandleButton(ctx, x, y, type) {
    const r = HANDLE_RADIUS_CSS;
    const isHovered = this.hoveredHandle === type;

    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 6;

    let bg = '#153428';
    let stroke = '#f3c979';
    if (type === 'delete') {
      bg = isHovered ? '#e03949' : '#c62b3a';
      stroke = '#ffd9dc';
    } else if (type === 'transform') {
      bg = isHovered ? '#ffd989' : '#f3c979';
      stroke = '#10261d';
    } else if (type === 'flip') {
      bg = isHovered ? '#21503e' : '#16382b';
      stroke = '#f3c979';
    }

    ctx.fillStyle = bg;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, isHovered ? r + 1.5 : r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 绘制 crisp 图标
    ctx.shadowBlur = 0;
    ctx.strokeStyle = type === 'transform' ? '#10261d' : '#fffaf0';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (type === 'delete') {
      const s = 4.6;
      ctx.beginPath();
      ctx.moveTo(-s, -s);
      ctx.lineTo(s, s);
      ctx.moveTo(s, -s);
      ctx.lineTo(-s, s);
      ctx.stroke();
    } else if (type === 'flip') {
      ctx.beginPath();
      ctx.moveTo(-5.5, 0);
      ctx.lineTo(5.5, 0);
      ctx.moveTo(-2.5, -3.2);
      ctx.lineTo(-5.5, 0);
      ctx.lineTo(-2.5, 3.2);
      ctx.moveTo(2.5, -3.2);
      ctx.lineTo(5.5, 0);
      ctx.lineTo(2.5, 3.2);
      ctx.stroke();
    } else if (type === 'transform') {
      // 双向斜箭头（缩放 + 旋转）
      ctx.beginPath();
      ctx.moveTo(-4.8, -4.8);
      ctx.lineTo(4.8, 4.8);
      ctx.moveTo(-4.8, -0.5);
      ctx.lineTo(-4.8, -4.8);
      ctx.lineTo(-0.5, -4.8);
      ctx.moveTo(4.8, 0.5);
      ctx.lineTo(4.8, 4.8);
      ctx.lineTo(0.5, 4.8);
      ctx.stroke();
    }

    ctx.restore();
  }

  // ==================== 坐标换算与命中测试 ====================

  _eventToCanvasPoint(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.cssWidth,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.cssHeight,
    };
  }

  _canvasToImagePoint(pt) {
    const scaleX = this.cropRect.w / Math.max(1, this.cssWidth);
    const scaleY = this.cropRect.h / Math.max(1, this.cssHeight);
    return {
      x: this.cropRect.x + pt.x * scaleX,
      y: this.cropRect.y + pt.y * scaleY,
    };
  }

  _hitTestHandle(canvasPt) {
    const selected = this.getSelectedHat();
    if (!selected) return null;
    const handles = this._getSelectionHandlesCanvas(selected);
    const hitR = HANDLE_RADIUS_CSS + HANDLE_HIT_PADDING;

    for (const type of ['delete', 'flip', 'transform']) {
      const h = handles[type];
      if (Math.hypot(canvasPt.x - h.x, canvasPt.y - h.y) <= hitR) {
        return type;
      }
    }
    return null;
  }

  _hitTestHat(imgPt) {
    // 从最顶层帽子向下检测
    for (let i = this.hats.length - 1; i >= 0; i--) {
      const item = this.hats[i];
      const dx = imgPt.x - item.x;
      const dy = imgPt.y - item.y;
      const cos = Math.cos(-item.rotation);
      const sin = Math.sin(-item.rotation);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;

      const box = this._getHatLocalBox(item);
      const pad = Math.max(12, item.width * 0.05);
      if (
        lx >= box.left - pad &&
        lx <= box.right + pad &&
        ly >= box.top - pad &&
        ly <= box.bottom + pad
      ) {
        return item;
      }
    }
    return null;
  }

  // ==================== 统一 Pointer 交互事件 ====================

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
    window.addEventListener('pointercancel', (e) => this._onPointerUp(e));
    window.addEventListener('resize', () => this.resize());
  }

  _onPointerDown(e) {
    if (!this.hasImage()) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const canvasPt = this._eventToCanvasPoint(e);
    const imgPt = this._canvasToImagePoint(canvasPt);
    this.activePointers.set(e.pointerId, { canvasPt, imgPt });

    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // 忽略不支持捕获的环境
    }

    // 双指捏合缩放旋转（移动端触控）
    if (this.activePointers.size === 2 && this.getSelectedHat()) {
      const pts = Array.from(this.activePointers.values());
      const item = this.getSelectedHat();
      const d = Math.max(
        10,
        Math.hypot(pts[1].imgPt.x - pts[0].imgPt.x, pts[1].imgPt.y - pts[0].imgPt.y)
      );
      const a = Math.atan2(
        pts[1].imgPt.y - pts[0].imgPt.y,
        pts[1].imgPt.x - pts[0].imgPt.x
      );
      const midX = (pts[0].imgPt.x + pts[1].imgPt.x) * 0.5;
      const midY = (pts[0].imgPt.y + pts[1].imgPt.y) * 0.5;

      this.interaction = {
        mode: 'pinch',
        uid: item.uid,
        startDist: d,
        startAngle: a,
        startMidX: midX,
        startMidY: midY,
        initX: item.x,
        initY: item.y,
        initWidth: item.width,
        initRotation: item.rotation,
      };
      return;
    }

    // 1. 优先命中选中帽子的操作柄
    const handle = this._hitTestHandle(canvasPt);
    if (handle === 'delete') {
      this.deleteSelectedHat();
      return;
    }
    if (handle === 'flip') {
      this.flipSelectedHat();
      return;
    }
    if (handle === 'transform') {
      const item = this.getSelectedHat();
      if (!item) return;
      this.interaction = {
        mode: 'transform',
        uid: item.uid,
        startDist: Math.max(12, Math.hypot(imgPt.x - item.x, imgPt.y - item.y)),
        startAngle: Math.atan2(imgPt.y - item.y, imgPt.x - item.x),
        initWidth: item.width,
        initRotation: item.rotation,
      };
      return;
    }

    // 2. 命中帽子本体：选中、置顶并开始拖拽
    const hitHat = this._hitTestHat(imgPt);
    if (hitHat) {
      this.selectedUid = hitHat.uid;
      this.activeHatId = hitHat.hatId;
      // 置顶当前操作帽子
      const idx = this.hats.indexOf(hitHat);
      if (idx >= 0 && idx < this.hats.length - 1) {
        this.hats.splice(idx, 1);
        this.hats.push(hitHat);
      }

      this.interaction = {
        mode: 'drag',
        uid: hitHat.uid,
        pointerId: e.pointerId,
        startImgX: imgPt.x,
        startImgY: imgPt.y,
        initX: hitHat.x,
        initY: hitHat.y,
      };
      this.render();
      this._emitChange();
      return;
    }

    // 3. 点击空白处：取消选中
    if (this.selectedUid != null) {
      this.selectedUid = null;
      this.render();
      this._emitChange();
    }
  }

  _onPointerMove(e) {
    if (!this.hasImage()) return;
    const canvasPt = this._eventToCanvasPoint(e);
    const imgPt = this._canvasToImagePoint(canvasPt);

    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { canvasPt, imgPt });
    }

    // 无拖拽动作时更新悬停光标
    if (!this.interaction) {
      if (e.target === this.canvas) {
        const handle = this._hitTestHandle(canvasPt);
        if (handle !== this.hoveredHandle) {
          this.hoveredHandle = handle;
          this.render();
        }
        if (handle === 'delete' || handle === 'flip') {
          this.canvas.style.cursor = 'pointer';
        } else if (handle === 'transform') {
          this.canvas.style.cursor = 'nwse-resize';
        } else if (this._hitTestHat(imgPt)) {
          this.canvas.style.cursor = 'grab';
        } else {
          this.canvas.style.cursor = 'default';
        }
      }
      return;
    }

    const item = this.hats.find((h) => h.uid === this.interaction.uid);
    if (!item) return;

    if (this.interaction.mode === 'drag' && e.pointerId === this.interaction.pointerId) {
      this.canvas.style.cursor = 'grabbing';
      item.x = this.interaction.initX + (imgPt.x - this.interaction.startImgX);
      item.y = this.interaction.initY + (imgPt.y - this.interaction.startImgY);
      item.manuallyMoved = true;
      this.render();
      this._emitChange();
    } else if (this.interaction.mode === 'transform') {
      const curDist = Math.max(12, Math.hypot(imgPt.x - item.x, imgPt.y - item.y));
      const curAngle = Math.atan2(imgPt.y - item.y, imgPt.x - item.x);
      item.width = this._clampWidth(
        this.interaction.initWidth * (curDist / this.interaction.startDist)
      );
      item.rotation = this.interaction.initRotation + (curAngle - this.interaction.startAngle);
      item.manuallyMoved = true;
      this.render();
      this._emitChange();
    } else if (this.interaction.mode === 'pinch' && this.activePointers.size >= 2) {
      const pts = Array.from(this.activePointers.values());
      const curDist = Math.max(
        10,
        Math.hypot(pts[1].imgPt.x - pts[0].imgPt.x, pts[1].imgPt.y - pts[0].imgPt.y)
      );
      const curAngle = Math.atan2(
        pts[1].imgPt.y - pts[0].imgPt.y,
        pts[1].imgPt.x - pts[0].imgPt.x
      );
      const midX = (pts[0].imgPt.x + pts[1].imgPt.x) * 0.5;
      const midY = (pts[0].imgPt.y + pts[1].imgPt.y) * 0.5;

      item.width = this._clampWidth(
        this.interaction.initWidth * (curDist / this.interaction.startDist)
      );
      item.rotation = this.interaction.initRotation + (curAngle - this.interaction.startAngle);
      item.x = this.interaction.initX + (midX - this.interaction.startMidX);
      item.y = this.interaction.initY + (midY - this.interaction.startMidY);
      item.manuallyMoved = true;
      this.render();
      this._emitChange();
    }
  }

  _onPointerUp(e) {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size === 0) {
      this.interaction = null;
      this.canvas.style.cursor = 'default';
    } else if (this.interaction?.mode === 'pinch' && this.activePointers.size < 2) {
      this.interaction = null;
    }
  }

  _emitChange() {
    this.onChange(this.getStateSummary());
  }
}
