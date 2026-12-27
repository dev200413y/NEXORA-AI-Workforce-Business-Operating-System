"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Upload, X } from "lucide-react";

export interface HalfScreenCameraSheetProps {
  open: boolean;
  purpose?: "bill" | "product" | "general" | null;
  pendingQuestion?: string;
  analyzing?: boolean;
  onClose: () => void;
  onImageSelected: (file: File, previewUrl: string) => void;
}

const PURPOSE_META = {
  bill: {
    title: "Bill / Rate Scanner",
    hint: "Show supplier bill or parchi — I'll read every item & rate aloud.",
  },
  product: {
    title: "Product Packet Scanner",
    hint: "Show product packet — I'll read MRP, MFD, expiry & batch no.",
  },
  general: {
    title: "Show or Upload Photo",
    hint: "Snap any bill, product, or photo — keep talking while it's open!",
  },
} as const;

export function HalfScreenCameraSheet({
  open,
  purpose,
  pendingQuestion,
  analyzing = false,
  onClose,
  onImageSelected,
}: HalfScreenCameraSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [camReady, setCamReady] = useState(false);

  useEffect(() => {
    if (!open) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCamReady(false);
      setCamError(null);
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCamError("Live camera unavailable — use Upload below.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCamReady(true);
        setCamError(null);
      } catch {
        if (!cancelled) {
          setCamError("Camera permission blocked or no camera found — upload a photo below.");
        }
      }
    };
    void startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  const meta = PURPOSE_META[purpose || "general"];

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video || !camReady || video.videoWidth === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `nexora-snap-${Date.now()}.jpg`, { type: "image/jpeg" });
        const url = URL.createObjectURL(file);
        onImageSelected(file, url);
      },
      "image/jpeg",
      0.88
    );
  };

  return (
    <div
      role="region"
      aria-label="Camera and photo upload"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-3xl rounded-t-3xl border border-b-0 border-[#DEC0B8] bg-[#FFF8F6]/98 shadow-[0_-18px_50px_-15px_rgba(29,22,20,0.3)] backdrop-blur-md transition-transform"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (!picked) return;
          const url = URL.createObjectURL(picked);
          onImageSelected(picked, url);
        }}
      />

      {/* Header bar */}
      <div className="flex items-center justify-between border-b border-[#EED9D2] px-4 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#1E9E5A]" />
            <p className="truncate text-xs font-bold text-[#241916]">{meta.title}</p>
            <span className="hidden rounded-full bg-[#E1F3FF] px-2 py-0.5 text-[10px] font-bold text-[#005C7A] sm:inline">
              Mic stays live
            </span>
          </div>
          <p className="truncate text-[11px] text-[#6F5A53]">
            {pendingQuestion ? `For: "${pendingQuestion}"` : meta.hint}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close camera sheet"
          className="ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#57423C] shadow-xs hover:bg-[#FFE9E4]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Half-screen viewfinder / fallback */}
      <div className="p-3 sm:p-4">
        <div className="relative flex h-[28vh] max-h-[240px] w-full items-center justify-center overflow-hidden rounded-2xl border border-[#DEC0B8] bg-[#171B24]">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${camReady ? "block" : "hidden"}`}
          />
          {!camReady && (
            <div className="flex flex-col items-center gap-2 px-6 text-center text-xs text-[#E5E7EB]">
              <Camera className="h-7 w-7 text-[#F5A623]" />
              <p>{camError || "Starting camera…"}</p>
            </div>
          )}
          {analyzing && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-[#141110]/70 text-xs font-bold text-white">
              <Loader2 className="h-4 w-4 animate-spin text-[#F5A623]" />
              Reading with Sarvam gemma4 Vision…
            </div>
          )}
        </div>

        {/* Non-blocking actions */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pb-[env(safe-area-inset-bottom)]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#DEC0B8] bg-white px-3.5 py-2 text-[11px] font-bold text-[#57423C] hover:bg-[#FFF1ED]"
          >
            Skip — I&apos;ll say it
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DEC0B8] bg-white px-4 py-2 text-xs font-bold text-[#241916] hover:bg-[#FFF1ED] disabled:opacity-40"
            >
              <Upload className="h-3.5 w-3.5 text-[#973311]" /> Upload
            </button>
            <button
              type="button"
              onClick={captureFrame}
              disabled={!camReady || analyzing}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D94E2A] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#C2411F] disabled:opacity-40"
            >
              <Camera className="h-3.5 w-3.5" /> Snap
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
