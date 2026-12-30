import { CAMERA_MOTIONS, MOTION_INTENSITY, STYLE_PRESETS } from './constants';

export interface PromptParts {
  prompt: string;
  style?: string | null;
  cameraMotion?: string | null;
  motionIntensity?: string | null;
  characterDescriptors?: string[];
}

/** Compose the final engine prompt from the user's idea plus the selected modifiers. */
export function buildPrompt({
  prompt,
  style,
  cameraMotion,
  motionIntensity,
  characterDescriptors,
}: PromptParts): string {
  const segments: string[] = [prompt.trim()];

  if (characterDescriptors?.length) {
    segments.push(`Character reference: ${characterDescriptors.filter(Boolean).join(', ')}.`);
  }

  const stylePreset = STYLE_PRESETS.find((s) => s.id === style);
  if (stylePreset) segments.push(stylePreset.prompt);

  const motion = CAMERA_MOTIONS.find((m) => m.id === cameraMotion);
  if (motion && motion.id !== 'static') segments.push(`Camera: ${motion.prompt}.`);
  if (motion?.id === 'static') segments.push('Camera: locked-off static shot.');

  const intensity = MOTION_INTENSITY.find((m) => m.id === motionIntensity);
  if (intensity) segments.push(`Motion intensity: ${intensity.prompt}.`);

  return segments.filter(Boolean).join(' ');
}

export function describeCharacter(character: {
  name: string;
  description?: string | null;
  appearance?: string | null;
  clothing?: string | null;
  facial_features?: string | null;
}): string {
  return [character.name, character.description, character.appearance, character.clothing, character.facial_features]
    .filter(Boolean)
    .join(', ');
}

export function truncate(text: string, max = 120): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}
