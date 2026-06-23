import { useEffect, useState } from "react";
import type { PureCapitalApplication, PureCapitalAttachment } from "../lib/api";
import { fetchPureCapitalFileBlob } from "../lib/api";

type Props = {
  application: PureCapitalApplication;
};

function AttachmentPreview({ appId, attachment }: { appId: number; attachment: PureCapitalAttachment }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setLoading(true);
    setError("");
    setUrl(null);

    fetchPureCapitalFileBlob(appId, attachment.relative)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message || "Unable to load file");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [appId, attachment.relative]);

  if (loading) {
    return <p className="text-xs text-[var(--color-muted)]">Loading {attachment.name}…</p>;
  }
  if (error || !url) {
    return <p className="text-xs text-red-600">{attachment.name}: {error || "Unavailable"}</p>;
  }

  if (attachment.kind === "image") {
    return (
      <figure className="space-y-1">
        <figcaption className="text-xs font-medium text-[var(--color-navy)]">{attachment.name}</figcaption>
        <a href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded border border-[var(--color-line)] bg-white">
          <img src={url} alt={attachment.name} className="max-h-64 w-full object-contain" />
        </a>
      </figure>
    );
  }

  if (attachment.kind === "pdf") {
    return (
      <div className="space-y-1">
        <p className="text-xs font-medium text-[var(--color-navy)]">{attachment.name}</p>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex text-xs text-[var(--color-brand)] hover:underline"
        >
          Open PDF
        </a>
        <iframe title={attachment.name} src={url} className="mt-1 h-56 w-full rounded border border-[var(--color-line)] bg-white" />
      </div>
    );
  }

  return (
    <a href={url} target="_blank" rel="noreferrer" className="block text-xs text-[var(--color-brand)] hover:underline">
      {attachment.name}
    </a>
  );
}

export function PreApplicationDocuments({ application }: Props) {
  const attachments = application.attachments ?? [];
  if (!attachments.length) {
    return (
      <p className="text-xs text-[var(--color-muted)]">
        No uploaded documents on file yet. Sync the prequalification inbox if this submission was recent.
      </p>
    );
  }

  return (
    <div className="space-y-3 border-t border-[var(--color-line)] pt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-brand)]">Uploaded documents</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {attachments.map((attachment) => (
          <AttachmentPreview key={attachment.relative} appId={application.id} attachment={attachment} />
        ))}
      </div>
    </div>
  );
}
