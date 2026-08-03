"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { createPost } from "@/app/(app)/channels/[key]/actions";

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-green-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-green-600 disabled:opacity-60"
    >
      {pending ? "Posting…" : label}
    </button>
  );
}

const inputClass =
  "w-full rounded-lg border border-navy-200 px-3 py-2 text-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-200";

export default function PostComposer({
  channelKey,
  variant,
}: {
  channelKey: string;
  variant: "job" | "resource";
}) {
  const [open, setOpen] = useState(false);

  const cta = variant === "resource" ? "Share a resource" : "Post a role";

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mb-5 w-full rounded-xl border border-dashed border-navy-300 bg-white px-4 py-3 text-left text-sm font-semibold text-navy-500 transition hover:border-green-400 hover:text-navy-700"
      >
        + {cta}
      </button>
    );
  }

  return (
    <div className="mb-5 rounded-xl border border-navy-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold text-navy-900">{cta}</h3>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs font-medium text-navy-400 hover:text-navy-700"
        >
          Cancel
        </button>
      </div>
      <form action={createPost} className="space-y-3">
        <input type="hidden" name="channelKey" value={channelKey} />

        <input
          name="title"
          required
          placeholder={variant === "resource" ? "Resource title" : "Role title (e.g. Product Manager)"}
          className={inputClass}
        />

        {variant === "job" && (
          <div className="grid grid-cols-2 gap-3">
            <input name="company" placeholder="Company" className={inputClass} />
            <input name="location" placeholder="Location (or Remote)" className={inputClass} />
          </div>
        )}

        <textarea
          name="body"
          rows={3}
          placeholder={
            variant === "resource"
              ? "What is this and how does it help?"
              : "Role details, requirements, anything worth knowing…"
          }
          className={inputClass}
        />

        <input
          name="applyUrl"
          type="url"
          placeholder={variant === "resource" ? "Link (https://…)" : "Apply link (https://…) — optional"}
          className={inputClass}
        />

        <div className="flex justify-end">
          <SubmitButton label={cta} />
        </div>
      </form>
    </div>
  );
}
