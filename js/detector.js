/**
 * 本地化 MediaPipe Face Landmarker 人脸识别引擎（全端/移动端高兼容版）
 * - 完全从仓库 ./vendor/mediapipe/ 加载，零外部 CDN 依赖
 * - 统一使用 CPU (WASM SIMD XNNPACK) 推理，彻底避免手机 Safari / 微信 WebView / 部分显卡下 WebGL GPU 模式卡死或静默返回空结果的问题
 * - 内置流式下载进度汇报（0~100%）与超时保护，方便用户实时看到首次模型加载进度
 */

const MEDIAPIPE_BUNDLE_URL = new URL('../vendor/mediapipe/vision_bundle.mjs', import.meta.url).href;
const WASM_LOADER_URL = new URL('../vendor/mediapipe/wasm/vision_wasm_internal.js', import.meta.url).href;
const WASM_BINARY_URL = new URL('../vendor/mediapipe/wasm/vision_wasm_internal.wasm', import.meta.url).href;
const MODEL_URL = new URL('../vendor/mediapipe/face_landmarker.task', import.meta.url).href;

const DOWNLOAD_TIMEOUT_MS = 90000;

let landmarkerInstance = null;
let initPromise = null;
let wasmBlobUrl = null;
let latestStatus = 'AI 引擎待初始化';
const statusListeners = new Set();

function notifyStatus(msg) {
  latestStatus = msg;
  statusListeners.forEach((fn) => {
    try {
      fn(msg);
    } catch {
      // 忽略监听器异常
    }
  });
}

export function isFaceDetectorReady() {
  return Boolean(landmarkerInstance);
}

/**
 * 订阅初始化进度文字（即使初始化已在进行中，也会立即收到最新进度）
 * @param {(status: string) => void} listener
 * @returns {() => void}
 */
export function onDetectorStatus(listener) {
  if (typeof listener !== 'function') return () => {};
  statusListeners.add(listener);
  if (latestStatus) listener(latestStatus);
  return () => statusListeners.delete(listener);
}

/**
 * 流式下载二进制资源并实时回调已下载字节数
 * @param {string} url
 * @param {(loaded: number, total: number) => void} onProgress
 */
async function fetchBytesWithProgress(url, onProgress) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);

  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'force-cache' });
    if (!res.ok) {
      throw new Error(`资源下载失败 (${res.status}): ${url}`);
    }

    const contentLength = Number(res.headers.get('content-length')) || 0;
    if (!res.body || typeof res.body.getReader !== 'function') {
      const buf = new Uint8Array(await res.arrayBuffer());
      onProgress(buf.byteLength, contentLength || buf.byteLength);
      return buf;
    }

    const reader = res.body.getReader();
    const chunks = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      onProgress(loaded, contentLength);
    }

    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 初始化 MediaPipe Face Landmarker（纯 CPU WASM 模式，全平台最稳）
 * @param {(status: string) => void} [onStatus]
 */
export async function initFaceDetector(onStatus) {
  const unsub = onStatus ? onDetectorStatus(onStatus) : () => {};

  if (landmarkerInstance) {
    notifyStatus('本地 AI 已就绪');
    unsub();
    return landmarkerInstance;
  }

  if (!initPromise) {
    initPromise = (async () => {
      notifyStatus('正在加载本地 AI 引擎脚本...');
      const vision = await import(MEDIAPIPE_BUNDLE_URL);
      const { FaceLandmarker } = vision;

      // 并行流式拉取 WASM 引擎与人脸模型，汇总精确下载百分比
      const progress = {
        wasmLoaded: 0,
        wasmTotal: 14754812,
        modelLoaded: 0,
        modelTotal: 3758596,
      };
      let lastReportTime = 0;

      const reportDownload = (force = false) => {
        const now = performance.now();
        if (!force && now - lastReportTime < 120) return;
        lastReportTime = now;

        const loaded = progress.wasmLoaded + progress.modelLoaded;
        const total = Math.max(loaded, progress.wasmTotal + progress.modelTotal);
        const pct = Math.min(99, Math.round((loaded / total) * 100));
        const loadedMB = (loaded / (1024 * 1024)).toFixed(1);
        const totalMB = (total / (1024 * 1024)).toFixed(1);
        notifyStatus(`首次下载本地 AI 模型 ${pct}% (${loadedMB}/${totalMB} MB)...`);
      };

      reportDownload(true);

      const [wasmBytes, modelBytes] = await Promise.all([
        fetchBytesWithProgress(WASM_BINARY_URL, (loaded, total) => {
          progress.wasmLoaded = loaded;
          if (total > 0) progress.wasmTotal = total;
          reportDownload();
        }),
        fetchBytesWithProgress(MODEL_URL, (loaded, total) => {
          progress.modelLoaded = loaded;
          if (total > 0) progress.modelTotal = total;
          reportDownload();
        }),
      ]);

      notifyStatus('正在编译初始化本地 AI 模型...');

      if (wasmBlobUrl) URL.revokeObjectURL(wasmBlobUrl);
      wasmBlobUrl = URL.createObjectURL(
        new Blob([wasmBytes], { type: 'application/wasm' })
      );

      const filesetResolver = {
        wasmLoaderPath: WASM_LOADER_URL,
        wasmBinaryPath: wasmBlobUrl,
      };

      // 统一使用 CPU (XNNPACK) 推理：单图仅需约 40~100ms，
      // 且彻底规避 iOS Safari / 微信 WebView / 部分显卡下 GPU WebGL2 卡死或识别为空的兼容性问题。
      landmarkerInstance = await FaceLandmarker.createFromOptions(filesetResolver, {
        runningMode: 'IMAGE',
        numFaces: 10,
        minFaceDetectionConfidence: 0.3,
        minFacePresenceConfidence: 0.3,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
        baseOptions: {
          modelAssetBuffer: modelBytes,
          delegate: 'CPU',
        },
      });

      notifyStatus('本地 AI 已就绪');
      return landmarkerInstance;
    })().catch((err) => {
      initPromise = null;
      notifyStatus('AI 引擎初始化失败（支持手动戴帽）');
      throw err;
    });
  }

  try {
    return await initPromise;
  } finally {
    unsub();
  }
}

/**
 * 检测输入图片中的所有真人人脸，返回按像素坐标换算后的头部几何参数。
 * 始终先归一化绘制到独立 2D Canvas 再推理，兼容手机高像素相机图与 EXIF 方向。
 * @param {HTMLImageElement | HTMLCanvasElement} imageEl
 */
export async function detectFaces(imageEl) {
  const landmarker = await initFaceDetector();

  const srcW = imageEl.naturalWidth || imageEl.width;
  const srcH = imageEl.naturalHeight || imageEl.height;
  if (!srcW || !srcH) return [];

  // 统一绘制到不大于 800px 的干净 2D Canvas，避免手机端大图内存溢出与 EXIF 方向异常
  const maxDetectDim = 800;
  const scale = Math.min(1, maxDetectDim / Math.max(srcW, srcH));
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(srcW * scale));
  off.height = Math.max(1, Math.round(srcH * scale));
  const octx = off.getContext('2d', { willReadFrequently: true });
  octx.fillStyle = '#ffffff';
  octx.fillRect(0, 0, off.width, off.height);
  octx.drawImage(imageEl, 0, 0, off.width, off.height);

  const result = landmarker.detect(off);
  const faces = result?.faceLandmarks || [];
  if (!faces.length) return [];

  const geometries = faces.map((lm) => {
    const pt = (idx) => ({
      x: lm[idx].x * srcW,
      y: lm[idx].y * srcH,
    });

    const forehead = pt(10);      // 额头上沿中心
    const chin = pt(152);         // 下巴尖
    const leftEye = pt(33);       // 左眼外眼角（画面左侧）
    const rightEye = pt(263);     // 右眼外眼角（画面右侧）
    const leftCheek = pt(234);    // 画面左侧面部轮廓边缘
    const rightCheek = pt(454);   // 画面右侧面部轮廓边缘
    const leftTemple = pt(127);   // 左侧太阳穴
    const rightTemple = pt(356);  // 右侧太阳穴

    // 头部倾斜角（弧度）：右眼更低时为顺时针正角度
    const roll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);

    // 头部向上的单位法向量（与眼线垂直，指向头顶）
    const upX = Math.sin(roll);
    const upY = -Math.cos(roll);

    const faceHeight = Math.hypot(forehead.x - chin.x, forehead.y - chin.y);
    const cheekWidth = Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y);
    const templeWidth = Math.hypot(rightTemple.x - leftTemple.x, rightTemple.y - leftTemple.y);
    const headWidth = Math.max(cheekWidth, templeWidth, faceHeight * 0.72);

    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (let i = 0; i < lm.length; i++) {
      const lx = lm[i].x * srcW;
      const ly = lm[i].y * srcH;
      if (lx < minX) minX = lx;
      if (ly < minY) minY = ly;
      if (lx > maxX) maxX = lx;
      if (ly > maxY) maxY = ly;
    }

    return {
      foreheadX: forehead.x,
      foreheadY: forehead.y,
      chinX: chin.x,
      chinY: chin.y,
      centerX: (forehead.x + chin.x) * 0.5,
      centerY: (forehead.y + chin.y) * 0.5,
      headWidth,
      faceHeight,
      roll,
      upX,
      upY,
      bbox: { minX, minY, maxX, maxY },
    };
  });

  geometries.sort((a, b) => a.centerX - b.centerX);
  return geometries;
}
