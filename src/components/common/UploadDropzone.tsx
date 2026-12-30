import { useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { uploadImage } from '@/services/storage';

interface UploadDropzoneProps {
  label: string;
  hint?: string;
  value: string | null;
  onChange: (url: string | null) => void;
  className?: string;
}

export function UploadDropzone({ label, hint, value, onChange, className }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(file);
      onChange(url);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={className}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive"
          >
            <X className="h-3 w-3" /> Remove
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void handleFile(event.dataTransfer.files?.[0]);
        }}
        className={`relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-dashed transition-colors ${
          dragging ? 'border-primary bg-primary/10' : 'border-border bg-muted/40 hover:border-primary/60'
        }`}
      >
        {value ? (
          <img src={value} alt={label} className="h-full w-full object-cover" />
        ) : uploading ? (
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        ) : (
          <span className="flex flex-col items-center gap-1.5 px-3 text-center">
            <ImagePlus className="h-5 w-5 text-muted-foreground" />
            <span className="text-[11px] leading-snug text-muted-foreground">{hint ?? 'Click or drop an image'}</span>
          </span>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
    </div>
  );
}
