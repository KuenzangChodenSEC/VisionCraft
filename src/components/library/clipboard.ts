import { toast } from 'sonner';

/** Copy text to the clipboard and surface the result as a toast. */
export async function copyText(text: string, message = 'Copied to clipboard'): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error('Could not access the clipboard');
  }
}
