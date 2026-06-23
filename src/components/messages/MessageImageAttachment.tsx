import { useEffect, useState } from "react";
import { fetchMessageAttachmentBlob } from "../../lib/api";

type Props = {
  attachmentId: number;
  filename: string;
  onError?: (msg: string) => void;
};

export function MessageImageAttachment({ attachmentId, filename, onError }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setFailed(false);
    setSrc(null);
    fetchMessageAttachmentBlob(attachmentId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setFailed(true);
        onError?.(err instanceof Error ? err.message : "Could not load image");
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachmentId, onError]);

  if (failed) {
    return (
      <div className="message-image-unavailable" title="File no longer on server — re-send the image">
        Image unavailable
      </div>
    );
  }

  if (!src) {
    return <div className="message-image-loading">Loading image…</div>;
  }

  return (
    <a
      href={src}
      download={filename}
      className="message-image-link"
      onClick={(e) => {
        e.preventDefault();
        const a = document.createElement("a");
        a.href = src;
        a.download = filename;
        a.click();
      }}
    >
      <img src={src} alt={filename} className="message-image-preview" loading="lazy" />
    </a>
  );
}
