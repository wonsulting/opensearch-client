"use client";

import { useState } from "react";

export default function ResumeField({ currentName }: { currentName?: string | null }) {
  const [fileName, setFileName] = useState<string | null>(null);

  return (
    <div>
      <div className="flex items-center gap-3">
        <label
          htmlFor="resume"
          className="cursor-pointer rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-green-300 transition hover:bg-navy-800"
        >
          {currentName ? "Replace resume" : "Choose file"}
        </label>
        <span className="text-sm text-navy-500">
          {fileName ?? currentName ?? "No file chosen"}
        </span>
        <input
          id="resume"
          name="resume"
          type="file"
          accept="application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
        />
      </div>
      <p className="mt-2 text-xs text-navy-400">PDF or Word document — up to 8MB.</p>
    </div>
  );
}
