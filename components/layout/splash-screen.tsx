"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SEEN_KEY = "bcl-splash-seen";
/** The logo is fully drawn by ~4s; the rest of the 7s clip is a still hold. */
const END_AT_SECONDS = 4.6;
/** Never keep visitors waiting longer than this, e.g. on a slow connection. */
const MAX_WAIT_MS = 6000;
const FADE_MS = 400;

/** Runs before first paint so returning visitors never see the splash flash. */
const hideIfSeen = `try{if(sessionStorage.getItem("${SEEN_KEY}"))document.documentElement.dataset.splash="seen"}catch(e){}`;

/** Logo intro, shown once per browser session over the first page loaded. */
export function SplashScreen() {
  const [phase, setPhase] = useState<"playing" | "leaving" | "done">("playing");
  const videoRef = useRef<HTMLVideoElement>(null);

  const leave = useCallback(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Storage blocked: the splash just plays again next load.
    }
    setPhase((p) => (p === "playing" ? "leaving" : p));
  }, []);

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN_KEY) !== null;
    } catch {}
    if (seen || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPhase("done");
      return;
    }
    // The video may have failed before React attached onError.
    if (videoRef.current?.error) leave();
    const timer = setTimeout(leave, MAX_WAIT_MS);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && leave();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [leave]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const timer = setTimeout(() => setPhase("done"), FADE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  if (phase === "done") return null;

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: hideIfSeen }} />
      <div className="splash" data-leaving={phase === "leaving" || undefined} onClick={leave}>
        <video
          ref={videoRef}
          src="/loading.mp4"
          autoPlay
          muted
          playsInline
          preload="auto"
          aria-hidden
          tabIndex={-1}
          onTimeUpdate={(e) => e.currentTarget.currentTime >= END_AT_SECONDS && leave()}
          onEnded={leave}
          onError={leave}
        />
        <button
          type="button"
          onClick={leave}
          className="absolute bottom-6 right-6 rounded-full bg-white/15 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/25"
        >
          Skip
        </button>
      </div>
    </>
  );
}
