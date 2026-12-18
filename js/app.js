/**
 * 圣诞帽头像工坊主控脚本
 * 负责串联本地 MediaPipe 人脸识别、交互画布编辑器、素材/装饰面板、圆形预览与多端导出保存。
 */

import { FRAMES, HATS, OVERLAYS, SAMPLES, loadImage, preloadAllHats } from './assets.js?v=2';
import {
  detectFaces,
  initFaceDetector,
  isFaceDetectorReady,
  onDetectorStatus,
} from './detector.js?v=2';
import { AvatarEditor } from './editor.js?v=2';
import { initSnowBackground } from './snow.js?v=2';

const $ = (id) => document.getElementById(id);

const els = {
  snowCanvas: $('snow-canvas'),
  engineStatus: $('engine-status'),
  engineStatusText: $('engine-status-text'),
  dropZone: $('drop-zone'),
  emptyState: $('empty-state'),
  editorWorkspace: $('editor-workspace'),
  samplesGrid: $('samples-grid'),
  quickSamplesBar: $('quick-samples-bar'),
  quickSamplesList: $('quick-samples-list'),
  fileInput: $('file-input'),

  btnUploadHero: $('btn-upload-hero'),
  btnChangeImage: $('btn-change-image'),
  btnRedetect: $('btn-redetect'),
  btnAddHat: $('btn-add-hat'),
  btnClearHats: $('btn-clear-hats'),
  btnCropOriginal: $('btn-crop-original'),
  btnCropSquare: $('btn-crop-square'),
  btnCircleGuide: $('btn-circle-guide'),

  editorCanvas: $('editor-canvas'),
  canvasLoading: $('canvas-loading'),
  canvasLoadingText: $('canvas-loading-text'),
  btnSkipDetect: $('btn-skip-detect'),
  stageTip: $('stage-tip'),
  previewCircleLg: $('preview-circle-lg'),
  previewCircleSm: $('preview-circle-sm'),
  canvasDimensions: $('canvas-dimensions'),

  hatsGrid: $('hats-grid'),
  hatScopeHint: $('hat-scope-hint'),
  btnApplyAllHats: $('btn-apply-all-hats'),
  selectionStatusText: $('selection-status-text'),
  btnFlipHat: $('btn-flip-hat'),
  btnDeleteHat: $('btn-delete-hat'),
  sliderScale: $('slider-scale'),
  valueScale: $('value-scale'),
  sliderRotation: $('slider-rotation'),
  valueRotation: $('value-rotation'),

  framesGrid: $('frames-grid'),
  overlaysGrid: $('overlays-grid'),

  btnDownload: $('btn-download'),
  btnOpenSaveModal: $('btn-open-save-modal'),

  saveModal: $('save-modal'),
  saveModalMeta: $('save-modal-meta'),
  exportPreviewWrap: $('export-preview-wrap'),
  exportPreviewImg: $('export-preview-img'),
  btnCloseModal: $('btn-close-modal'),
  btnToggleModalShape: $('btn-toggle-modal-shape'),
  btnModalDownload: $('btn-modal-download'),

  toastContainer: $('toast-container'),
};

let currentObjectUrl = null;
let currentImageEl = null;
let lastExportResult = null;
let detectJobSeq = 0;

const editor = new AvatarEditor(els.editorCanvas, {
  onChange: (state) => syncUI(state),
});

function init() {
  initSnowBackground(els.snowCanvas);
  renderSampleButtons();
  renderHatsGrid();
  renderFramesGrid();
  renderOverlaysGrid();
  bindEvents();

  // 后台预加载圣诞帽素材与本地 AI 模型，提升首次戴帽速度
  preloadAllHats();
  warmupDetector();
}

async function warmupDetector() {
  setEngineBadge('loading', 'AI 引擎预热中...');
  try {
    await initFaceDetector((msg) => setEngineBadge('loading', msg));
    setEngineBadge('ready', '本地 AI 已就绪');
  } catch (err) {
    console.error('[App] Detector warmup failed:', err);
    setEngineBadge('error', 'AI 引擎降级（支持手动戴帽）');
  }
}

function setEngineBadge(type, text) {
  els.engineStatus.classList.remove('status-loading', 'status-ready', 'status-error');
  els.engineStatus.classList.add(`status-${type}`);
  els.engineStatusText.textContent = text;
}

// ==================== 动态渲染面板 ====================

function renderSampleButtons() {
  els.samplesGrid.innerHTML = '';
  els.quickSamplesList.innerHTML = '';

  SAMPLES.forEach((sample) => {
    // 首页示例卡片
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'sample-card';
    card.innerHTML = `
      <img src="${sample.src}" alt="${sample.name}" loading="lazy" />
      <div class="sample-card-info">
        <strong>${sample.name}</strong>
        <span>${sample.desc}</span>
      </div>
    `;
    card.addEventListener('click', () => loadAvatarFromUrl(sample.src, sample.name));
    els.samplesGrid.appendChild(card);

    // 编辑态快捷切换胶囊
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'quick-sample-pill';
    pill.innerHTML = `
      <img src="${sample.src}" alt="${sample.name}" loading="lazy" />
      <span>${sample.name}</span>
    `;
    pill.addEventListener('click', () => loadAvatarFromUrl(sample.src, sample.name));
    els.quickSamplesList.appendChild(pill);
  });
}

function renderHatsGrid() {
  els.hatsGrid.innerHTML = '';
  HATS.forEach((hat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hat-card';
    btn.dataset.hatId = hat.id;
    btn.innerHTML = `
      <div class="hat-thumb-box">
        <img src="${hat.src}" alt="${hat.name}" class="${hat.pixelated ? 'pixelated' : ''}" />
      </div>
      <span class="hat-name">${hat.name}</span>
      <span class="hat-tag">${hat.tag}</span>
    `;
    btn.addEventListener('click', async () => {
      try {
        await editor.selectHatStyle(hat.id);
      } catch (err) {
        showToast(err.message || '头饰素材加载失败', 'error');
      }
    });
    els.hatsGrid.appendChild(btn);
  });
}

function renderFramesGrid() {
  els.framesGrid.innerHTML = '';
  FRAMES.forEach((frame) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-chip';
    btn.dataset.frameId = frame.id;
    btn.innerHTML = `<span>${frame.icon}</span><span>${frame.name}</span>`;
    btn.addEventListener('click', () => editor.setFrame(frame.id));
    els.framesGrid.appendChild(btn);
  });
}

function renderOverlaysGrid() {
  els.overlaysGrid.innerHTML = '';
  OVERLAYS.forEach((ov) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-chip';
    btn.dataset.overlayId = ov.id;
    btn.innerHTML = `<span>${ov.icon}</span><span>${ov.name}</span>`;
    btn.addEventListener('click', () => editor.setOverlay(ov.id));
    els.overlaysGrid.appendChild(btn);
  });
}

// ==================== 图片加载与自动识别流程 ====================

async function loadAvatarFromFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('请选择有效的图片文件（JPG / PNG / WebP）', 'warn');
    return;
  }

  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
  }

  const objectUrl = URL.createObjectURL(file);
  currentObjectUrl = objectUrl;
  await loadAvatarFromUrl(objectUrl, file.name || '本地头像');
}

async function loadAvatarFromUrl(url, label = '头像') {
  try {
    setCanvasLoading(true, '正在载入图片...');
    const img = await loadImage(url);
    currentImageEl = img;

    els.emptyState.classList.add('hidden');
    els.editorWorkspace.classList.remove('hidden');
    els.quickSamplesBar.classList.remove('hidden');

    editor.setImage(img);
    await runAutoDetect(img, label);
  } catch (err) {
    console.error('[App] Failed to load avatar:', err);
    setCanvasLoading(false);
    showToast('图片载入失败，请尝试更换一张图片', 'error');
  }
}

async function runAutoDetect(img = currentImageEl, label = '') {
  if (!img) return;
  const jobId = ++detectJobSeq;
  setCanvasLoading(
    true,
    isFaceDetectorReady() ? '正在自动识别人物头顶位置...' : '首次加载本地 AI 模型，请稍候...'
  );

  // 实时把模型下载进度同步到画布遮罩与顶部状态栏
  const unsub = onDetectorStatus((msg) => {
    if (jobId !== detectJobSeq) return;
    if (!isFaceDetectorReady()) {
      setEngineBadge('loading', msg);
      setCanvasLoading(true, msg);
    }
  });

  try {
    await initFaceDetector();
    if (jobId !== detectJobSeq) return;

    setEngineBadge('ready', '本地 AI 已就绪');
    setCanvasLoading(true, '正在自动识别人物头顶位置...');

    // 让浏览器先绘制一帧，避免识别期间遮罩文字未刷新
    await new Promise((r) => requestAnimationFrame(r));
    if (jobId !== detectJobSeq) return;

    const faces = await detectFaces(img);
    if (jobId !== detectJobSeq) return;

    const result = await editor.applyDetectedFaces(faces, editor.activeHatId);
    if (jobId !== detectJobSeq) return;

    if (result.mode === 'auto') {
      const tip =
        result.count > 1
          ? `✨ 已自动识别 ${result.count} 张人脸并戴上圣诞帽！点击任意帽子可单独微调，点击空白处可全员换款。`
          : `✨ 已自动识别人脸并精准贴合头顶角度，拖动帽子或右下角控制点可自由微调。`;
      els.stageTip.textContent = tip;
      showToast(
        result.count > 1
          ? `已为 ${result.count} 位人物自动戴上圣诞帽`
          : `${label ? `「${label}」` : ''}已自动识别并戴上圣诞帽`
      );
    } else {
      els.stageTip.textContent =
        '🐾 未识别到真人人脸（动漫/萌宠/侧脸），已放置一顶默认圣诞帽，直接拖拽移动和缩放即可。';
      showToast('未检测到真人人脸，已放置默认圣诞帽供手动微调', 'warn');
    }
  } catch (err) {
    if (jobId !== detectJobSeq) return;
    console.error('[App] Auto-detection failed, using fallback:', err);
    setEngineBadge('error', 'AI 识别不可用（已切手动模式）');
    await editor.applyDetectedFaces([], editor.activeHatId);
    els.stageTip.textContent =
      '当前网络或浏览器暂未完成自动识别，已为你放置默认圣诞帽，可自由拖拽、缩放和旋转。';
    showToast('自动识别未能完成，已切换至手动戴帽模式', 'warn');
  } finally {
    unsub();
    if (jobId === detectJobSeq) {
      setCanvasLoading(false);
    }
  }
}

async function skipWaitingAndManualHat() {
  detectJobSeq += 1;
  setCanvasLoading(false);
  if (!editor.hasImage()) return;
  if (editor.hats.length === 0) {
    await editor.applyDetectedFaces([], editor.activeHatId);
  }
  els.stageTip.textContent =
    '已跳过等待并放置默认圣诞帽，你可以直接拖拽微调；待顶部 AI 引擎就绪后也可随时点击「重新识别」。';
  showToast('已切换手动戴帽，直接拖拽帽子即可调整');
}

function setCanvasLoading(visible, text = '正在处理...') {
  els.canvasLoadingText.textContent = text;
  els.canvasLoading.classList.toggle('hidden', !visible);
}

// ==================== UI 状态同步 ====================

function syncUI(state) {
  // 1. 高亮当前头饰、相框、氛围
  els.hatsGrid.querySelectorAll('.hat-card').forEach((card) => {
    const targetHatId = state.selectedHat ? state.selectedHat.hatId : state.activeHatId;
    card.classList.toggle('active', card.dataset.hatId === targetHatId);
  });

  els.framesGrid.querySelectorAll('.option-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.frameId === state.frameId);
  });

  els.overlaysGrid.querySelectorAll('.option-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.overlayId === state.overlayId);
  });

  // 2. 顶部画幅与参考线状态
  els.btnCropOriginal.classList.toggle('active', state.cropMode === 'original');
  els.btnCropSquare.classList.toggle('active', state.cropMode === 'square');
  els.btnCircleGuide.classList.toggle('active', state.showCircleGuide);
  els.btnCircleGuide.setAttribute('aria-pressed', String(state.showCircleGuide));

  // 3. 多顶帽子时的「全部换同款」按钮与提示
  const showApplyAll = state.hatCount > 1 && state.selectedHat != null;
  els.btnApplyAllHats.classList.toggle('hidden', !showApplyAll);
  if (!state.hasImage) {
    els.hatScopeHint.textContent = '点选即可预览默认头饰款式';
  } else if (state.selectedHat) {
    els.hatScopeHint.textContent =
      state.hatCount > 1
        ? '当前仅切换选中帽子（点空白处可切换全员）'
        : '点选即可即时切换圣诞帽款式';
  } else if (state.hatCount > 1) {
    els.hatScopeHint.textContent = `当前将同时为全部 ${state.hatCount} 顶帽子换款`;
  } else {
    els.hatScopeHint.textContent = '点选即可佩戴或切换款式';
  }

  // 4. 选中帽子微调滑块
  const sel = state.selectedHat;
  const hasSel = Boolean(sel);
  els.btnFlipHat.disabled = !hasSel;
  els.btnDeleteHat.disabled = !hasSel;
  els.sliderScale.disabled = !hasSel;
  els.sliderRotation.disabled = !hasSel;

  if (sel) {
    els.selectionStatusText.textContent = '已选中帽子，可拖拽画布或使用滑块微调';
    const clampedScale = Math.max(10, Math.min(130, sel.scalePct));
    const clampedRot = normalizeDeg(sel.rotationDeg);
    els.sliderScale.value = String(clampedScale);
    els.valueScale.textContent = `${sel.scalePct}%`;
    els.sliderRotation.value = String(clampedRot);
    els.valueRotation.textContent = `${clampedRot}°`;
  } else {
    els.selectionStatusText.textContent = state.hatCount
      ? '点击画布上的帽子开启微调'
      : '点击上方「＋ 新增帽子」添加头饰';
  }

  // 5. 导出按钮可用态与圆形实时预览
  els.btnDownload.disabled = !state.hasImage;
  els.btnOpenSaveModal.disabled = !state.hasImage;
  els.btnRedetect.disabled = !state.hasImage;
  els.btnAddHat.disabled = !state.hasImage;
  els.btnClearHats.disabled = !state.hasImage || state.hatCount === 0;

  if (state.hasImage) {
    els.canvasDimensions.textContent = `${state.cropWidth} × ${state.cropHeight}px`;
    editor.renderPreviewTo(els.previewCircleLg);
    editor.renderPreviewTo(els.previewCircleSm);
  }
}

function normalizeDeg(deg) {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  return Math.round(d);
}

// ==================== 导出与多端保存 ====================

function isWeChatOrMobileSaveEnv() {
  const ua = navigator.userAgent || '';
  return /MicroMessenger|QQ\/|Weibo/i.test(ua);
}

async function handleDirectDownload() {
  if (!editor.hasImage()) return;
  try {
    const result = await editor.exportPNG();
    lastExportResult = result;

    if (isWeChatOrMobileSaveEnv()) {
      openSaveModalWithResult(result);
      showToast('微信/内置浏览器请长按弹出图片保存至相册');
      return;
    }

    triggerBlobDownload(result.blob);
    showToast(`高清头像已保存 (${result.width} × ${result.height} PNG)`);
  } catch (err) {
    console.error('[App] Export failed:', err);
    showToast('导出失败，请重试', 'error');
  }
}

async function handleOpenSaveModal() {
  if (!editor.hasImage()) return;
  try {
    const result = await editor.exportPNG();
    lastExportResult = result;
    openSaveModalWithResult(result);
  } catch (err) {
    console.error('[App] Modal export failed:', err);
    showToast('生成预览图失败，请重试', 'error');
  }
}

function openSaveModalWithResult(result) {
  els.exportPreviewImg.src = result.dataUrl;
  els.saveModalMeta.textContent = `${result.width} × ${result.height} px · 高清无水印 PNG`;
  els.exportPreviewWrap.classList.remove('circle-mode');
  els.btnToggleModalShape.textContent = '◯ 预览圆形裁切';
  els.saveModal.classList.remove('hidden');
}

function closeSaveModal() {
  els.saveModal.classList.add('hidden');
}

function triggerBlobDownload(blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `christmas-avatar-${stamp}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// ==================== 事件绑定 ====================

function bindEvents() {
  // 上传入口
  const openPicker = () => {
    els.fileInput.value = '';
    els.fileInput.click();
  };
  els.btnUploadHero.addEventListener('click', openPicker);
  els.btnChangeImage.addEventListener('click', openPicker);

  els.fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) loadAvatarFromFile(file);
  });

  // 拖拽上传（全页面支持）
  let dragDepth = 0;
  const onDragEnter = (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepth += 1;
    els.dropZone.classList.add('drag-active');
  };
  const onDragOver = (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  const onDragLeave = (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) els.dropZone.classList.remove('drag-active');
  };
  const onDrop = (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.dropZone.classList.remove('drag-active');
    const file = e.dataTransfer?.files?.[0];
    if (file) loadAvatarFromFile(file);
  };

  window.addEventListener('dragenter', onDragEnter);
  window.addEventListener('dragover', onDragOver);
  window.addEventListener('dragleave', onDragLeave);
  window.addEventListener('drop', onDrop);

  // Ctrl+V 粘贴剪贴板图片
  window.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          loadAvatarFromFile(file);
          return;
        }
      }
    }
  });

  // 画布顶部工具栏与跳过按钮
  els.btnSkipDetect.addEventListener('click', skipWaitingAndManualHat);
  els.btnRedetect.addEventListener('click', () => runAutoDetect(currentImageEl));
  els.btnAddHat.addEventListener('click', async () => {
    await editor.addManualHat(editor.activeHatId);
    showToast('已新增一顶圣诞帽，拖动至目标位置即可');
  });
  els.btnClearHats.addEventListener('click', () => {
    editor.clearAllHats();
    showToast('已清空全部圣诞帽');
  });

  els.btnCropOriginal.addEventListener('click', () => editor.setCropMode('original'));
  els.btnCropSquare.addEventListener('click', () => editor.setCropMode('square'));
  els.btnCircleGuide.addEventListener('click', () => {
    editor.setShowCircleGuide(!editor.showCircleGuide);
  });

  // 全部换同款
  els.btnApplyAllHats.addEventListener('click', async () => {
    const sel = editor.getSelectedHat();
    const hatId = sel ? sel.hatId : editor.activeHatId;
    await editor.selectHatStyle(hatId, { applyAll: true });
    showToast('已为画面中全部帽子切换同款');
  });

  // 精准微调控件
  els.btnFlipHat.addEventListener('click', () => editor.flipSelectedHat());
  els.btnDeleteHat.addEventListener('click', () => editor.deleteSelectedHat());

  els.sliderScale.addEventListener('input', (e) => {
    editor.setSelectedScalePct(Number(e.target.value));
  });
  els.sliderRotation.addEventListener('input', (e) => {
    editor.setSelectedRotationDeg(Number(e.target.value));
  });

  // 键盘快捷键（方向键微移、F 翻转、Delete 删除、Esc 取消选中/关弹窗）
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    if (e.key === 'Escape') {
      if (!els.saveModal.classList.contains('hidden')) {
        closeSaveModal();
      } else {
        editor.deselect();
      }
      return;
    }

    if (!editor.getSelectedHat()) return;

    const step = e.shiftKey ? 10 : 2;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      editor.nudgeSelectedHat(0, -step);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      editor.nudgeSelectedHat(0, step);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      editor.nudgeSelectedHat(-step, 0);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      editor.nudgeSelectedHat(step, 0);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      editor.deleteSelectedHat();
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      editor.flipSelectedHat();
    }
  });

  // 导出按钮与弹窗
  els.btnDownload.addEventListener('click', handleDirectDownload);
  els.btnOpenSaveModal.addEventListener('click', handleOpenSaveModal);
  els.btnCloseModal.addEventListener('click', closeSaveModal);
  els.saveModal.addEventListener('click', (e) => {
    if (e.target === els.saveModal) closeSaveModal();
  });

  els.btnToggleModalShape.addEventListener('click', () => {
    const isCircle = els.exportPreviewWrap.classList.toggle('circle-mode');
    els.btnToggleModalShape.textContent = isCircle ? '▢ 恢复方形原图' : '◯ 预览圆形裁切';
  });

  els.btnModalDownload.addEventListener('click', () => {
    if (!lastExportResult) return;
    triggerBlobDownload(lastExportResult.blob);
    showToast('已触发高清 PNG 下载');
  });
}

// ==================== 轻提示 ====================

function showToast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type === 'warn' ? 'toast-warn' : type === 'error' ? 'toast-error' : ''}`;
  el.textContent = message;
  els.toastContainer.appendChild(el);

  setTimeout(() => {
    el.classList.add('toast-out');
    setTimeout(() => el.remove(), 240);
  }, 2800);
}

init();
