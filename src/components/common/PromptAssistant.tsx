import { useRef, useState } from 'react';
import { Loader2, Sparkles, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/db/supabase';
import { PROMPT_CATEGORIES } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface PromptAssistantProps {
  value: string;
  onApply: (prompt: string) => void;
  triggerLabel?: string;
}

const SYSTEM_INSTRUCTION =
  'You are a senior prompt engineer for AI image and video generation models. ' +
  'Rewrite the user idea into ONE production-ready prompt. Include subject, action, environment, ' +
  'lighting, lens and camera language, colour grade and mood. Return only the prompt text — ' +
  'no preamble, no quotes, no bullet points, maximum 90 words.';

export function PromptAssistant({ value, onApply, triggerLabel = 'Enhance prompt' }: PromptAssistantProps) {
  const [open, setOpen] = useState(false);
  const [idea, setIdea] = useState(value);
  const [category, setCategory] = useState('cinematic');
  const [result, setResult] = useState('');
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const run = async () => {
    if (!idea.trim()) {
      toast.error('Describe your idea first');
      return;
    }
    setStreaming(true);
    setResult('');
    abortRef.current = new AbortController();

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error('Sign in to use the prompt assistant');

      const categoryLabel = PROMPT_CATEGORIES.find((c) => c.id === category)?.label ?? 'Cinematic';
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/prompt-assistant`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: `${SYSTEM_INSTRUCTION}\n\nStyle direction: ${categoryLabel}.\n\nIdea: ${idea}` }],
              },
            ],
          }),
          signal: abortRef.current.signal,
        },
      );

      if (!response.ok || !response.body) {
        const detail = await response.text();
        throw new Error(detail || `Prompt assistant error ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let text = '';

      while (true) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const frame = JSON.parse(payload);
            const piece = frame?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (piece) {
              text += piece;
              setResult(text);
            }
          } catch {
            /* incomplete frame */
          }
        }
      }
      if (!text.trim()) throw new Error('The assistant returned an empty prompt');
    } catch (error) {
      if ((error as Error).name !== 'AbortError') toast.error((error as Error).message);
    } finally {
      setStreaming(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5">
          <Wand2 className="h-3.5 w-3.5" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            AI prompt assistant
          </DialogTitle>
          <DialogDescription>
            Turn a rough idea into a production-ready prompt with camera, lighting and grade language.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="assistant-idea" className="text-xs font-medium text-muted-foreground">
              Your idea
            </label>
            <Textarea
              id="assistant-idea"
              value={idea}
              onChange={(event) => setIdea(event.target.value)}
              rows={3}
              placeholder="a woman walking through neon rain"
              className="px-3"
            />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-muted-foreground">Style direction</span>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a direction" />
              </SelectTrigger>
              <SelectContent>
                {PROMPT_CATEGORIES.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">Enhanced prompt</span>
              {streaming && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
            </div>
            <p className="mt-2 min-h-16 whitespace-pre-wrap text-pretty text-sm leading-relaxed">
              {result || <span className="text-muted-foreground">Nothing yet — run the assistant.</span>}
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Close
          </Button>
          <Button type="button" onClick={run} disabled={streaming}>
            {streaming ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
            {result ? 'Regenerate' : 'Enhance'}
          </Button>
          <Button
            type="button"
            disabled={!result.trim()}
            onClick={() => {
              onApply(result.trim());
              setOpen(false);
              toast.success('Prompt applied');
            }}
          >
            Use prompt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
