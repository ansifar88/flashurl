"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { copyTextToClipboard } from "@/lib/utils/url";

interface CopyButtonProps {
  value: string;
  label?: string;
  successMessage?: string;
  variant?: "icon" | "pill" | "button";
  className?: string;
}

export function CopyButton({
  value,
  label = "Copy",
  successMessage = "Short URL copied to clipboard.",
  variant = "icon",
  className = "",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopied(true);
      toast.success(successMessage);
    } else {
      toast.error("Unable to copy to clipboard. Please copy manually.");
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`copy-btn copy-btn-${variant} ${copied ? "is-copied" : ""} ${className}`}
      aria-label={copied ? "Copied" : `${label} ${value}`}
      title={copied ? "Copied!" : label}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {variant !== "icon" && <span>{copied ? "Copied" : label}</span>}
    </button>
  );
}
