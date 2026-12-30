import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { runGeneration, type GenerationInput, type GenerationProgress } from '@/services/generation';
import type { Generation } from '@/types/types';

/** Shared lifecycle state for a single generation run (progress, error, retry, elapsed time). */
export function useGenerationRunner() {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<GenerationProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Generation | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const lastInput = useRef<GenerationInput | null>(null);

  const run = useCallback(async (input: GenerationInput): Promise<Generation | null> => {
    lastInput.current = input;
    setRunning(true);
    setError(null);
    setResult(null);
    setProgress(null);
    setStartedAt(Date.now());
    setFinishedAt(null);

    try {
      const generation = await runGeneration(input, (update) => setProgress(update));
      setResult(generation);
      return generation;
    } catch (err) {
      const message = (err as Error).message || 'Generation failed';
      setError(message);
      toast.error(message);
      return null;
    } finally {
      setRunning(false);
      setFinishedAt(Date.now());
    }
  }, []);

  const retry = useCallback((): Promise<Generation | null> => {
    if (!lastInput.current) return Promise.resolve(null);
    return run(lastInput.current);
  }, [run]);

  const reset = useCallback(() => {
    setProgress(null);
    setError(null);
    setResult(null);
    setStartedAt(null);
    setFinishedAt(null);
  }, []);

  return { running, progress, error, result, startedAt, finishedAt, run, retry, reset };
}
