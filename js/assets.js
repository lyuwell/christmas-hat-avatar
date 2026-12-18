/**
 * 圣诞帽素材、节日相框、氛围特效与示例头像配置
 * 每款头饰均针对其图像轮廓做了精确锚点标定：
 * - anchorX / anchorY: 帽檐中心（贴合额头/头顶的点）在素材图中的归一化位置 (0..1)
 * - widthFactor: 相对人脸宽度 (headWidth) 的建议素材总宽度倍率
 * - crownLift: 锚点相对额头上沿 landmark[10] 沿头顶方向的抬升倍率（以脸高为基准）
 */

export const HATS = [
  {
    id: 'classic-plush',
    name: '经典毛绒帽',
    tag: '人气经典',
    src: './assets/hats/classic-plush.png',
    anchorX: 0.41,
    anchorY: 0.84,
    widthFactor: 1.62,
    crownLift: 0.14,
    shadowAlpha: 0.32,
  },
  {
    id: 'gold-luxury',
    name: '暖金丝绒帽',
    tag: '精致华丽',
    src: './assets/hats/gold-luxury.png',
    anchorX: 0.58,
    anchorY: 0.86,
    widthFactor: 1.58,
    crownLift: 0.14,
    shadowAlpha: 0.32,
  },
  {
    id: 'knitted-beanie',
    name: '北欧针织帽',
    tag: '温暖冬日',
    src: './assets/hats/knitted-beanie.png',
    anchorX: 0.5,
    anchorY: 0.86,
    widthFactor: 1.28,
    crownLift: 0.12,
    shadowAlpha: 0.3,
  },
  {
    id: 'reindeer-antlers',
    name: '麋鹿角发箍',
    tag: '软萌百搭',
    src: './assets/hats/reindeer-antlers.png',
    anchorX: 0.5,
    anchorY: 0.48,
    widthFactor: 1.68,
    crownLift: 0.27,
    shadowAlpha: 0.26,
  },
  {
    id: 'elf-hat',
    name: '圣诞精灵帽',
    tag: '俏皮铃铛',
    src: './assets/hats/elf-hat.png',
    anchorX: 0.5,
    anchorY: 0.85,
    widthFactor: 1.42,
    crownLift: 0.15,
    shadowAlpha: 0.3,
  },
  {
    id: 'cute-cartoon',
    name: 'Q版星芒帽',
    tag: '立体软萌',
    src: './assets/hats/cute-cartoon.png',
    anchorX: 0.43,
    anchorY: 0.83,
    widthFactor: 1.56,
    crownLift: 0.14,
    shadowAlpha: 0.28,
  },
  {
    id: 'pixel-hat',
    name: '复古像素帽',
    tag: '8-Bit 趣味',
    src: './assets/hats/pixel-hat.svg',
    anchorX: 0.39,
    anchorY: 0.8,
    widthFactor: 1.7,
    crownLift: 0.16,
    shadowAlpha: 0.25,
    pixelated: true,
  },
];

export const FRAMES = [
  { id: 'none', name: '无相框', icon: '○' },
  { id: 'holly', name: '冬青花环', icon: '🌿' },
  { id: 'lights', name: '暖光彩灯', icon: '✨' },
  { id: 'frost', name: '冰霜雪花', icon: '❄️' },
  { id: 'gold-line', name: '暖金双线', icon: '❖' },
  { id: 'candy', name: '拐杖糖边', icon: '🍬' },
];

export const OVERLAYS = [
  { id: 'none', name: '原图质感', icon: '◎' },
  { id: 'snow', name: '轻盈飘雪', icon: '❄' },
  { id: 'warm', name: '暖冬柔光', icon: '☀' },
  { id: 'sparkle', name: '星尘微光', icon: '✦' },
];

export const SAMPLES = [
  {
    id: 'portrait',
    name: '冬日人像',
    desc: '单人自动贴合',
    src: './assets/samples/sample-portrait.jpg',
  },
  {
    id: 'couple',
    name: '双人合影',
    desc: '多人同时戴帽',
    src: './assets/samples/sample-couple.jpg',
  },
  {
    id: 'cat',
    name: '可爱橘猫',
    desc: '萌宠兜底微调',
    src: './assets/samples/sample-cat.jpg',
  },
];

const imageCache = new Map();

export function getHatById(id) {
  return HATS.find((h) => h.id === id) || HATS[0];
}

export function loadImage(src) {
  if (imageCache.has(src)) {
    return imageCache.get(src);
  }
  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('blob:') && !src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') {
          await img.decode();
        }
      } catch {
        // 忽略部分浏览器对已加载图片的 decode 报错
      }
      resolve(img);
    };
    img.onerror = () => {
      imageCache.delete(src);
      reject(new Error(`图片加载失败: ${src}`));
    };
    img.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

export function preloadAllHats() {
  return Promise.allSettled(HATS.map((h) => loadImage(h.src)));
}
