"use client";

import { useState, useTransition } from "react";
import { toggleReaction } from "@/app/(app)/channels/[key]/actions";

export default function ReactButton({
  postId,
  channelKey,
  reacted,
  count,
  consentOnReact,
}: {
  postId: string;
  channelKey: string;
  reacted: boolean;
  count: number;
  consentOnReact: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  // Optimistic local state so the button feels instant.
  const [localReacted, setLocalReacted] = useState(reacted);
  const [localCount, setLocalCount] = useState(count);

  function onClick() {
    const next = !localReacted;
    setLocalReacted(next);
    setLocalCount((c) => c + (next ? 1 : -1));
    startTransition(async () => {
      await toggleReaction(postId, channelKey);
    });
  }

  const label = consentOnReact
    ? localReacted
      ? "You're interested — resume will be shared"
      : "I'm interested"
    : localReacted
      ? "Interested"
      : "React";

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onClick}
        disabled={isPending}
        aria-pressed={localReacted}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition disabled:opacity-60 ${
          localReacted
            ? "border-green-500 bg-green-500 text-white hover:bg-green-600"
            : "border-navy-200 bg-white text-navy-700 hover:border-green-400 hover:bg-green-50"
        }`}
      >
        <span aria-hidden="true">{consentOnReact ? "🙋" : "👍"}</span>
        {label}
      </button>
      {localCount > 0 && (
        <span className="text-xs font-medium text-navy-400">
          {localCount} {localCount === 1 ? "person" : "people"}
        </span>
      )}
    </div>
  );
}
