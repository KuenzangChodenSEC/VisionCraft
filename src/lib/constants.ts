export interface CameraMotion {
  id: string;
  label: string;
  prompt: string;
  group: 'movement' | 'lens' | 'style';
}

export const CAMERA_MOTIONS: CameraMotion[] = [
  { id: 'static', label: 'Static', prompt: 'locked-off static camera, no movement, tripod steady', group: 'movement' },
  { id: 'zoom-in', label: 'Zoom In', prompt: 'slow cinematic zoom in toward the subject, tightening the frame', group: 'lens' },
  { id: 'zoom-out', label: 'Zoom Out', prompt: 'slow cinematic zoom out, revealing the wider environment', group: 'lens' },
  { id: 'dolly-in', label: 'Dolly In', prompt: 'smooth dolly in on a track, camera physically pushing toward the subject', group: 'movement' },
  { id: 'dolly-out', label: 'Dolly Out', prompt: 'smooth dolly out on a track, camera pulling back from the subject', group: 'movement' },
  { id: 'pan-left', label: 'Pan Left', prompt: 'steady horizontal pan to the left across the scene', group: 'movement' },
  { id: 'pan-right', label: 'Pan Right', prompt: 'steady horizontal pan to the right across the scene', group: 'movement' },
  { id: 'tilt-up', label: 'Tilt Up', prompt: 'vertical tilt upward, revealing height and scale', group: 'movement' },
  { id: 'tilt-down', label: 'Tilt Down', prompt: 'vertical tilt downward, settling on the subject', group: 'movement' },
  { id: 'tracking', label: 'Tracking Shot', prompt: 'tracking shot following the subject in motion, parallax foreground', group: 'movement' },
  { id: 'orbit', label: 'Orbit Shot', prompt: 'orbiting camera circling around the subject at a constant radius', group: 'movement' },
  { id: 'crane', label: 'Crane Shot', prompt: 'crane shot rising vertically while keeping the subject framed', group: 'movement' },
  { id: 'drone', label: 'Drone Shot', prompt: 'aerial drone shot gliding high above the scene, sweeping reveal', group: 'movement' },
  { id: 'handheld', label: 'Handheld', prompt: 'handheld camera with subtle organic shake, documentary energy', group: 'style' },
  { id: 'slow-motion', label: 'Slow Motion', prompt: 'slow motion capture, high frame rate, fluid motion', group: 'style' },
  { id: 'transition', label: 'Cinematic Transition', prompt: 'cinematic whip-pan transition into the next shot, motion blur', group: 'style' },
];

export interface StylePreset {
  id: string;
  label: string;
  prompt: string;
  swatch: string;
}

export const STYLE_PRESETS: StylePreset[] = [
  { id: 'cinematic', label: 'Cinematic', prompt: 'cinematic film still, anamorphic lens, dramatic key light, subtle film grain, teal and amber grade', swatch: 'from-violet-500 to-fuchsia-500' },
  { id: 'realistic', label: 'Photoreal', prompt: 'photorealistic, natural lighting, 50mm lens, shallow depth of field, ultra detailed', swatch: 'from-sky-500 to-cyan-400' },
  { id: 'anime', label: 'Anime', prompt: 'anime key visual, clean line art, cel shading, vibrant palette, studio quality', swatch: 'from-pink-500 to-rose-400' },
  { id: 'product', label: 'Product Ad', prompt: 'premium product advertisement, studio softbox lighting, glossy reflections, minimal set', swatch: 'from-amber-400 to-orange-500' },
  { id: 'fashion', label: 'Fashion', prompt: 'high fashion editorial, dramatic studio lighting, couture styling, magazine cover composition', swatch: 'from-fuchsia-500 to-purple-500' },
  { id: 'fantasy', label: 'Fantasy', prompt: 'epic fantasy concept art, volumetric god rays, painterly detail, mythic atmosphere', swatch: 'from-emerald-400 to-teal-500' },
  { id: 'noir', label: 'Film Noir', prompt: 'film noir, high contrast black and white, hard shadows, venetian blind light', swatch: 'from-slate-400 to-slate-600' },
  { id: '3d', label: '3D Render', prompt: 'octane 3D render, subsurface scattering, studio HDRI, ultra clean surfaces', swatch: 'from-indigo-400 to-blue-500' },
];

export const VIDEO_MODELS = [
  {
    id: 'kling-v3-omni',
    label: 'Kling v3 Omni',
    description: 'Text-to-video, image-to-video and multi-shot storyboards up to 15s.',
    supports: { imageInput: true, lastFrame: true, negativePrompt: true, seed: false, fps: false, sound: true },
  },
];

export const IMAGE_MODELS = [
  {
    id: 'visioncraft-image',
    label: 'VisionCraft Image',
    description: 'Text-to-image, image-to-image and multi-reference composition.',
    supports: { imageInput: true, mask: true, variations: true },
  },
];

export const ASPECT_RATIOS = [
  { id: '16:9', label: '16:9', hint: 'Landscape' },
  { id: '9:16', label: '9:16', hint: 'Portrait' },
  { id: '1:1', label: '1:1', hint: 'Square' },
];

export const IMAGE_ASPECT_RATIOS = [
  { id: '1:1', label: '1:1', hint: 'Square' },
  { id: '16:9', label: '16:9', hint: 'Landscape' },
  { id: '9:16', label: '9:16', hint: 'Portrait' },
  { id: '4:3', label: '4:3', hint: 'Classic' },
  { id: '3:4', label: '3:4', hint: 'Tall' },
];

export const RESOLUTIONS = [
  { id: 'std', label: '720p', hint: 'Standard' },
  { id: 'pro', label: '1080p', hint: 'Full HD' },
  { id: '4k', label: '4K', hint: 'Ultra HD' },
];

export const DURATIONS = [3, 5, 8, 10, 15];
export const FRAME_RATES = [24, 30];

export const MOTION_INTENSITY = [
  { id: 'subtle', label: 'Subtle', prompt: 'very subtle motion, gentle drift' },
  { id: 'balanced', label: 'Balanced', prompt: 'natural motion, moderate amplitude' },
  { id: 'dynamic', label: 'Dynamic', prompt: 'energetic motion, strong amplitude' },
  { id: 'extreme', label: 'Extreme', prompt: 'high-energy dramatic motion, fast action' },
];

export const ANIMATION_TARGETS = [
  { id: 'facial', label: 'Facial Animation', prompt: 'subtle facial animation, blinking, micro expressions, natural head movement' },
  { id: 'body', label: 'Body Movement', prompt: 'natural body movement, weight shift, gesturing, breathing' },
  { id: 'camera', label: 'Camera Movement', prompt: 'cinematic camera movement around the subject' },
  { id: 'background', label: 'Background Motion', prompt: 'living background, drifting particles, moving light and atmosphere' },
];

export const PROMPT_CATEGORIES = [
  { id: 'cinematic', label: 'Cinematic', hint: 'Film still, lens, lighting, grade' },
  { id: 'anime', label: 'Anime', hint: 'Key visual, cel shading, palette' },
  { id: 'realistic', label: 'Realistic Photography', hint: 'Camera, lens, natural light' },
  { id: 'product', label: 'Product Advertisement', hint: 'Studio set, reflections, hero angle' },
  { id: 'fashion', label: 'Fashion Photography', hint: 'Editorial styling, couture' },
  { id: 'fantasy', label: 'Fantasy Scene', hint: 'World building, atmosphere' },
  { id: 'story', label: 'Film-Style Storytelling', hint: 'Narrative beat, emotion' },
  { id: 'character', label: 'Character Animation', hint: 'Performance, expression' },
  { id: 'camera', label: 'Camera Movement', hint: 'Motion language, pacing' },
];

export const CREATIVE_TEMPLATES = [
  { id: 't1', title: 'Neon Portrait', kind: 'image' as const, style: 'cinematic', prompt: 'Cinematic close-up portrait lit by violet and cyan neon, shallow depth of field, 85mm lens, volumetric haze', swatch: 'from-violet-600 via-fuchsia-500 to-rose-500' },
  { id: 't2', title: 'City Flythrough', kind: 'video' as const, style: 'cinematic', prompt: 'Aerial drone shot gliding between skyscrapers at dusk, light trails below, sweeping reveal', swatch: 'from-sky-600 via-indigo-500 to-violet-600' },
  { id: 't3', title: 'Product Hero', kind: 'image' as const, style: 'product', prompt: 'Premium product hero shot on a reflective black surface, studio softbox lighting, subtle rim light', swatch: 'from-amber-500 via-orange-500 to-rose-500' },
  { id: 't4', title: 'Anime Key Visual', kind: 'image' as const, style: 'anime', prompt: 'Anime key visual of a lone traveler on a floating island, dramatic clouds, cel shading', swatch: 'from-pink-500 via-rose-400 to-orange-400' },
  { id: 't5', title: 'Slow Motion Splash', kind: 'video' as const, style: 'realistic', prompt: 'Slow motion macro of liquid splashing in zero gravity, high frame rate, studio lighting', swatch: 'from-cyan-500 via-teal-400 to-emerald-500' },
  { id: 't6', title: 'Fantasy Realm', kind: 'image' as const, style: 'fantasy', prompt: 'Epic fantasy valley with floating monoliths, volumetric god rays, painterly detail', swatch: 'from-emerald-500 via-teal-500 to-sky-500' },
];

export const NAV_ITEMS = [
  { path: '/', label: 'Overview', icon: 'LayoutDashboard' },
  { path: '/video', label: 'AI Video', icon: 'Clapperboard' },
  { path: '/image', label: 'AI Image', icon: 'Image' },
  { path: '/cinema', label: 'Cinema Studio', icon: 'Aperture' },
  { path: '/animation', label: 'Animation', icon: 'Wand2' },
  { path: '/characters', label: 'Character Studio', icon: 'Users' },
  { path: '/editor', label: 'Video Editor', icon: 'Scissors' },
  { path: '/creations', label: 'My Creations', icon: 'FolderOpen' },
  { path: '/community', label: 'Community', icon: 'Globe' },
  { path: '/settings', label: 'Settings', icon: 'Settings' },
];
