"use client";

import { useState } from "react";

export default function PhotoField() {
  const [preview, setPreview] = useState<string | null>(null);

  return (
    <div>
      <label htmlFor="photo" className="block text-sm font-medium text-navy-800">
        Profile photo <span className="text-red-500">*</span>
      </label>
      <div className="mt-1 flex items-center gap-4">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-navy-100 text-navy-400 ring-1 ring-navy-200">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Preview" className="h-full w-full object-cover" />
          ) : (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 12a5 5 0 100-10 5 5 0 000 10zm0 2c-5 0-9 2.5-9 6v2h18v-2c0-3.5-4-6-9-6z" />
            </svg>
          )}
        </span>
        <input
          id="photo"
          name="photo"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          required
          onChange={(e) => {
            const file = e.target.files?.[0];
            setPreview(file ? URL.createObjectURL(file) : null);
          }}
          className="block w-full text-sm text-navy-600 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-green-300 hover:file:bg-navy-800"
        />
      </div>
      <p className="mt-1 text-xs text-navy-400">JPG, PNG, WEBP or GIF — up to 4MB.</p>
    </div>
  );
}
