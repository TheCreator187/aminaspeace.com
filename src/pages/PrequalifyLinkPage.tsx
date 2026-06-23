import { useCallback, useEffect, useState } from "react";
import { fetchPrequalifyLink, type PrequalifyLink } from "../lib/api";
import { Button, Panel, SectionTitle, Tip } from "../components/ui";

export function PrequalifyLinkPage() {
  const [link, setLink] = useState<PrequalifyLink | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchPrequalifyLink()
      .then(setLink)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load link"));
  }, []);

  const copy = useCallback(async () => {
    if (!link?.url) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copy failed — select the link and copy manually.");
    }
  }, [link?.url]);

  return (
    <div className="mx-auto max-w-2xl">
      <SectionTitle kicker="Share with clients" title="Your prequalification link">
        Send this link to business owners. When they submit the application, admin will see it was handed out by you.
      </SectionTitle>

      {error && <p className="mb-4 text-sm text-red-600" role="alert">{error}</p>}

      <Panel className="prequalify-link-panel">
        <p className="text-sm text-[var(--color-muted)]">Your tracked link</p>
        {link ? (
          <>
            <p className="mt-2 break-all rounded-lg border border-[var(--color-line)] bg-[var(--color-panel-muted)] px-3 py-3 font-mono text-sm text-[var(--color-navy)]">
              {link.url}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" onClick={copy}>{copied ? "Copied!" : "Copy link"}</Button>
              <a href={link.url} target="_blank" rel="noreferrer">
                <Button variant="ghost" type="button">Preview form →</Button>
              </a>
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-[var(--color-muted)]">Loading…</p>
        )}
      </Panel>

      <Tip className="mt-6">
        <strong>How it works:</strong> Each team member has a unique <code>?rep=username</code> on the prequalify form.
        Only share your link — do not remove the rep code. Submissions sync into Applications (admin view) with your name on the file.
      </Tip>
    </div>
  );
}
