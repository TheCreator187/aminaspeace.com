import { type FormEvent, useState } from "react";
import { optOut } from "../lib/api";
import { Button, Input, Panel, SectionTitle, Tip } from "../components/ui";

export function CompliancePage() {
  const [msg, setMsg] = useState("");

  async function handleOptOut(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await optOut({
      email: (fd.get("email") as string) || undefined,
      phone: (fd.get("phone") as string) || undefined,
      reason: (fd.get("reason") as string) || undefined,
    });
    setMsg("You’ve been added to our do-not-contact list. We won’t reach out using the details you provided.");
    e.currentTarget.reset();
  }

  return (
    <div className="mx-auto max-w-3xl">
      <SectionTitle title="Privacy & compliance">
        How we collect data and how people can opt out of contact.
      </SectionTitle>

      <Panel className="space-y-4 text-sm leading-relaxed text-[var(--color-muted)]">
        <p>
          <strong className="text-[var(--color-text)]">Business leads:</strong> We only use public sources (maps, business websites).
          We follow robots.txt and reasonable rate limits. We do not scrape private financial or credit data.
        </p>
        <p>
          <strong className="text-[var(--color-text)]">Personal loans:</strong> Consumers submit forms voluntarily with clear consent.
          We do not buy lists or scrape social profiles.
        </p>
        <p>
          <strong className="text-[var(--color-text)]">Outreach:</strong> Honor opt-outs before calling or emailing. U.S. CAN-SPAM and TCPA
          may apply — work with your counsel on SBA, MCA, equipment, CRE, and personal products.
        </p>
      </Panel>

      <Panel glow className="mt-6">
        <h2 className="text-lg font-semibold text-[var(--color-navy)]">Request opt-out</h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">Add an email or phone number to our suppression list.</p>
        <form onSubmit={handleOptOut} className="mt-4 space-y-3">
          <Input name="email" label="Email address" type="email" />
          <Input name="phone" label="Phone number" type="tel" />
          <Input name="reason" label="Reason (optional)" placeholder="e.g. not interested" />
          <Button type="submit">Submit opt-out</Button>
        </form>
        {msg && <Tip className="mt-3">{msg}</Tip>}
      </Panel>
    </div>
  );
}
