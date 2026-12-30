import { clamp, layoutClips, type MediaAsset, type TextOverlay, type TimelineState } from './model';

const videoCache = new Map<string, HTMLVideoElement>();
const imageCache = new Map<string, HTMLImageElement>();

export function getVideoElement(url: string): HTMLVideoElement {
  const cached = videoCache.get(url);
  if (cached) return cached;
  const element = document.createElement('video');
  element.crossOrigin = 'anonymous';
  element.preload = 'auto';
  element.muted = true;
  element.playsInline = true;
  element.loop = false;
  element.src = url;
  videoCache.set(url, element);
  return element;
}

export function getImageElement(url: string): HTMLImageElement {
  const cached = imageCache.get(url);
  if (cached) return cached;
  const element = new Image();
  element.crossOrigin = 'anonymous';
  element.src = url;
  imageCache.set(url, element);
  return element;
}

export function releaseMedia(url: string): void {
  const video = videoCache.get(url);
  if (video) {
    video.pause();
    video.removeAttribute('src');
    video.load();
    videoCache.delete(url);
  }
  imageCache.delete(url);
}

interface TokenCache {
  background: string;
  foreground: string;
  primary: string;
  accent: string;
}

let tokenCache: TokenCache | null = null;

function readToken(name: string, minLightness: number): string {
  if (typeof window === 'undefined') return '#ffffff';
  const raw = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
  const parts = raw.split(/\s+/);
  if (parts.length === 3) {
    const hue = Number(parts[0]);
    const saturation = Number(parts[1].replace('%', ''));
    const lightness = Number(parts[2].replace('%', ''));
    if (Number.isFinite(hue) && Number.isFinite(saturation) && Number.isFinite(lightness)) {
      return `hsl(${hue} ${saturation}% ${Math.max(lightness, minLightness)}%)`;
    }
  }
  return raw ? `hsl(${raw})` : '#ffffff';
}

export function getTokens(): TokenCache {
  if (!tokenCache) {
    tokenCache = {
      background: readToken('background', 0),
      foreground: readToken('foreground', 96),
      primary: readToken('primary', 66),
      accent: readToken('accent', 58),
    };
  }
  return tokenCache;
}

export function resetTokens(): void {
  tokenCache = null;
}

function sourceSize(element: HTMLVideoElement | HTMLImageElement): { width: number; height: number } {
  if (element instanceof HTMLVideoElement) {
    return { width: element.videoWidth, height: element.videoHeight };
  }
  return { width: element.naturalWidth, height: element.naturalHeight };
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  element: HTMLVideoElement | HTMLImageElement,
  width: number,
  height: number,
): void {
  const { width: sourceWidth, height: sourceHeight } = sourceSize(element);
  if (!sourceWidth || !sourceHeight) return;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  ctx.drawImage(element, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width > maxWidth) {
        lines.push(current);
        current = words[i];
      } else {
        current = candidate;
      }
    }
    lines.push(current);
  }
  return lines.slice(0, 6);
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: TextOverlay,
  width: number,
  height: number,
): void {
  const tokens = getTokens();
  const scale = height / 720;
  const size = Math.max(12, overlay.fontSize * scale);
  ctx.save();
  ctx.font = `600 ${size}px "AlibabaPuHuiTi", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle =
    overlay.color === 'primary' ? tokens.primary : overlay.color === 'accent' ? tokens.accent : tokens.foreground;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = size * 0.4;
  ctx.shadowOffsetY = size * 0.06;

  const lines = wrapLines(ctx, overlay.content, width * 0.86);
  const lineHeight = size * 1.24;
  const blockHeight = lines.length * lineHeight;
  const anchorY =
    overlay.position === 'top'
      ? height * 0.14 + blockHeight / 2
      : overlay.position === 'bottom'
        ? height * 0.86 - blockHeight / 2
        : height / 2;

  lines.forEach((line, index) => {
    ctx.fillText(line, width / 2, anchorY + index * lineHeight);
  });
  ctx.restore();
}

function drawEmptyStage(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const tokens = getTokens();
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, tokens.background);
  gradient.addColorStop(1, tokens.background);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  const step = width / 16;
  for (let x = step; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = step; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();
}

export interface FrameContext {
  timeline: TimelineState;
  assets: MediaAsset[];
  time: number;
  width: number;
  height: number;
}

/** Draw one composited frame of the timeline onto a 2D context. */
export function drawFrame(ctx: CanvasRenderingContext2D, frame: FrameContext): void {
  const { timeline, assets, time, width, height } = frame;
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  drawEmptyStage(ctx, width, height);

  const laid = layoutClips(timeline.clips);
  const active = laid.find((item) => time >= item.start && time < item.start + item.duration);

  if (active) {
    const asset = assets.find((item) => item.id === active.clip.assetId);
    if (asset) {
      const element = asset.kind === 'image' ? getImageElement(asset.url) : getVideoElement(asset.url);
      const local = time - active.start;
      const transitionLength = Math.min(0.6, active.duration);
      const raw = transitionLength > 0 ? clamp(local / transitionLength, 0, 1) : 1;
      const eased = 1 - (1 - raw) ** 3;

      let alpha = 1;
      let offsetX = 0;
      let scale = 1;
      if (active.clip.transition === 'fade') alpha = eased;
      else if (active.clip.transition === 'slide') offsetX = (1 - eased) * width;
      else if (active.clip.transition === 'zoom') scale = 1.18 - 0.18 * eased;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(width / 2 + offsetX, height / 2);
      ctx.scale(scale, scale);
      drawCover(ctx, element, width, height);
      ctx.restore();
    }
  }

  for (const overlay of timeline.textOverlays) {
    if (time < overlay.start || time >= overlay.start + overlay.duration) continue;
    drawOverlay(ctx, overlay, width, height);
  }

  ctx.restore();
}

/** Keep a video element aligned with the timeline while playing or scrubbing. */
export function syncVideo(
  element: HTMLVideoElement,
  sourceTime: number,
  playing: boolean,
  rate: number,
): void {
  const target = Math.max(0, sourceTime);
  if (Math.abs(element.currentTime - target) > 0.22) {
    try {
      element.currentTime = target;
    } catch {
      /* seeking can fail while metadata is still loading */
    }
  }
  if (playing) {
    if (element.playbackRate !== rate) element.playbackRate = rate;
    if (element.paused) {
      void element.play().catch(() => undefined);
    }
  } else if (!element.paused) {
    element.pause();
  }
}

export function pauseAllVideos(): void {
  videoCache.forEach((element) => {
    if (!element.paused) element.pause();
  });
}
