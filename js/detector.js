/**
 * 本地化 MediaPipe Face Landmarker 人脸识别引擎
 * 完全从仓库 ./vendor/mediapipe/ 加载，无外部 CDN 依赖。
 */

const MEDIAPIPE_BUNDLE = '../vendor/mediapipe/vision_bundle.mjs';
const WASM_DIR = './vendor/mediapipe/wasm';
const MODEL_PATH = './vendor/mediapipe/face_landmarker.task';

let landmarkerInstance = null;
let initPromise = null;

/**
 * 初始化 MediaPipe Face Landmarker（优先 GPU，不支持时自动降级 CPU）
 * @param {(status: string) => void} [onStatus]
 */
export async function initFaceDetector(onStatus) {
  if (landmarkerInstance) return landmarkerInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    onStatus?.('正在加载本地 AI 识别引擎...');
    const vision = await import(MEDIAPIPE_BUNDLE);
    const { FilesetResolver, FaceLandmarker } = vision;

    const filesetResolver = await FilesetResolver.forVisionTasks(WASM_DIR);
    onStatus?.('正在初始化人脸关键点模型...');

    const commonOptions = {
      runningMode: 'IMAGE',
      numFaces: 10,
      minFaceDetectionConfidence: 0.38,
      minFacePresenceConfidence: 0.38,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: false,
    };

    try {
      landmarkerInstance = await FaceLandmarker.createFromOptions(filesetResolver, {
        ...commonOptions,
        baseOptions: {
          modelAssetPath: MODEL_PATH,
          delegate: 'GPU',
        },
      });
    } catch (gpuErr) {
      console.warn('[Detector] GPU delegate unavailable, falling back to CPU:', gpuErr);
      landmarkerInstance = await FaceLandmarker.createFromOptions(filesetResolver, {
        ...commonOptions,
        baseOptions: {
          modelAssetPath: MODEL_PATH,
          delegate: 'CPU',
        },
      });
    }

    onStatus?.('AI 识别引擎已就绪');
    return landmarkerInstance;
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

/**
 * 检测输入图片中的所有真人人脸，返回按像素坐标换算后的头部几何参数。
 * @param {HTMLImageElement | HTMLCanvasElement} imageEl
 * @returns {Promise<Array<{
 *   foreheadX: number,
 *   foreheadY: number,
 *   chinX: number,
 *   chinY: number,
 *   centerX: number,
 *   centerY: number,
 *   headWidth: number,
 *   faceHeight: number,
 *   roll: number,
 *   upX: number,
 *   upY: number,
 *   bbox: { minX: number, minY: number, maxX: number, maxY: number }
 * }>>}
 */
export async function detectFaces(imageEl) {
  const landmarker = await initFaceDetector();

  const srcW = imageEl.naturalWidth || imageEl.width;
  const srcH = imageEl.naturalHeight || imageEl.height;
  if (!srcW || !srcH) return [];

  // 大图先缩放到 1024px 以内用于快速推理，关键点归一化坐标可直接映射回原图尺寸
  const maxDetectDim = 1024;
  let detectSource = imageEl;
  if (Math.max(srcW, srcH) > maxDetectDim) {
    const scale = maxDetectDim / Math.max(srcW, srcH);
    const off = document.createElement('canvas');
    off.width = Math.round(srcW * scale);
    off.height = Math.round(srcH * scale);
    const octx = off.getContext('2d');
    octx.drawImage(imageEl, 0, 0, off.width, off.height);
    detectSource = off;
  }

  const result = landmarker.detect(detectSource);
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
    // 兼顾脸颊与太阳穴宽度，并对侧脸透视做温和补偿
    const headWidth = Math.max(cheekWidth, templeWidth, faceHeight * 0.72);

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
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

  // 按画面从左到右排序，便于多人脸操作直观
  geometries.sort((a, b) => a.centerX - b.centerX);
  return geometries;
}
