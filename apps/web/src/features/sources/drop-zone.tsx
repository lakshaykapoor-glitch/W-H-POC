import { Upload } from 'lucide-react';
import { type DragEvent, useRef, useState } from 'react';
import { ACCEPTED_FILE_EXTENSIONS, MAX_UPLOAD_BYTES } from '@wh/contracts';
import { Button } from '@/shared/ui/button';

/** Drag-and-drop or file picker; large only while the opportunity has no files (§4.5). */
export function DropZone({ onFiles, large }: { onFiles: (files: File[]) => void; large: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const files = [...event.dataTransfer.files];
    if (files.length > 0) onFiles(files);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={`flex items-center gap-4 rounded-[var(--radius-panel)] border border-dashed px-6 transition-colors ${
        over ? 'border-accent bg-accent-wash' : 'border-rule bg-surface'
      } ${large ? 'flex-col py-14 text-center' : 'flex-wrap py-4'}`}
    >
      <span
        className={`flex items-center justify-center rounded-full bg-accent-wash text-accent ${large ? 'size-12' : 'size-9'}`}
      >
        <Upload size={large ? 22 : 18} aria-hidden="true" />
      </span>
      <div className={`flex flex-col gap-0.5 ${large ? 'items-center' : 'flex-1'}`}>
        <span className="font-semibold">
          {large ? 'Upload the comparison workbook' : 'Add another workbook'}
        </span>
        <span className="text-xs text-ink-2">
          Drop .xlsx files here · up to {MAX_UPLOAD_BYTES / (1024 * 1024)} MB each · the original is
          never changed
        </span>
      </div>
      <Button variant={large ? 'primary' : 'secondary'} onClick={() => input.current?.click()}>
        Choose files
      </Button>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPTED_FILE_EXTENSIONS.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
    </div>
  );
}
