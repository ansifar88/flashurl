"use client";

import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { ApiError } from "@/lib/api/client";
import { fetchUrlQrPng, fetchUrlQrSvg } from "@/services/url.service";
import { buildShortUrl } from "@/lib/utils/url";
import { Modal } from "@/components/ui/Modal";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { Skeleton } from "@/components/ui/Skeleton";

interface QrCodeModalProps {
  shortCode: string | null;
  onClose: () => void;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

export function QrCodeModal({ shortCode, onClose }: QrCodeModalProps) {
  const [svgContent, setSvgContent] = useState<string | null>(null);
  const [svgObjectUrl, setSvgObjectUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isDownloadingPng, setIsDownloadingPng] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!shortCode) {
      setSvgContent(null);
      setSvgObjectUrl(null);
      setError(null);
      return;
    }

    const controller = new AbortController();
    let createdUrl: string | null = null;

    async function loadQr() {
      setIsLoading(true);
      setError(null);
      try {
        const svg = await fetchUrlQrSvg(shortCode!, 256, controller.signal);
        if (controller.signal.aborted) return;

        setSvgContent(svg);
        const blob = new Blob([svg], { type: "image/svg+xml" });
        createdUrl = URL.createObjectURL(blob);
        setSvgObjectUrl(createdUrl);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Unable to generate QR code.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadQr();

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [shortCode]);

  function handleDownloadSvg() {
    if (!svgContent || !shortCode) return;
    const blob = new Blob([svgContent], { type: "image/svg+xml;charset=utf-8" });
    triggerBlobDownload(blob, `flashurl-${shortCode}.svg`);
    toast.success("SVG QR code downloaded.");
  }

  async function handleDownloadPng() {
    if (!shortCode || isDownloadingPng) return;
    try {
      setIsDownloadingPng(true);
      const blob = await fetchUrlQrPng(shortCode, 512);
      triggerBlobDownload(blob, `flashurl-${shortCode}.png`);
      toast.success("PNG QR code downloaded.");
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Unable to download PNG QR code.",
      );
    } finally {
      setIsDownloadingPng(false);
    }
  }

  return (
    <Modal
      open={Boolean(shortCode)}
      onClose={onClose}
      title={shortCode ? `QR Code · ${shortCode}` : "QR Code"}
      subtitle="Scan or download this QR code to share your shortened link."
      size="sm"
    >
      <div className="qr-modal-content">
        {isLoading && (
          <div className="qr-preview-box">
            <Skeleton style={{ width: 200, height: 200 }} />
          </div>
        )}

        {!isLoading && error && <ErrorBanner message={error} />}

        {!isLoading && !error && svgObjectUrl && (
          <div className="qr-preview-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={svgObjectUrl}
              alt={`QR code for ${shortCode}`}
              width={216}
              height={216}
              className="qr-preview-img"
            />
          </div>
        )}

        {shortCode && (
          <p className="qr-url-caption mono-inline">
            {buildShortUrl(shortCode)}
          </p>
        )}

        <div className="modal-footer-actions" style={{ justifyContent: "center" }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleDownloadSvg}
            disabled={isLoading || !svgContent}
          >
            <Download size={15} />
            Download SVG
          </button>

          <button
            type="button"
            className="btn-primary"
            onClick={handleDownloadPng}
            disabled={isLoading || isDownloadingPng || Boolean(error)}
          >
            {isDownloadingPng ? (
              <>
                <Loader2 size={15} className="auth-loading-spinner" />
                Preparing PNG...
              </>
            ) : (
              <>
                <Download size={15} />
                Download PNG
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
