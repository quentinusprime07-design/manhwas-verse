import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useIsPremium, useProfile } from "@/hooks/use-library";
import { cn } from "@/lib/utils";

export const AD_FORMATS = {
  "300x250": { key: "3b372aef714011e85aa514c3e4f52138", width: 300, height: 250 },
  "160x600": { key: "e71205de39964e81dc00f4b8e41126a3", width: 160, height: 600 },
  "160x300": { key: "00feb4f38d5ba85617f0ea5791a56f42", width: 160, height: 300 },
  "320x50": { key: "1c9f568a14d6915c502195a12f9015c2", width: 320, height: 50 },
  "728x90": { key: "6e6e3eac0faab83d74bc63291704bfa1", width: 728, height: 90 },
} as const;

export type AdFormat = keyof typeof AD_FORMATS;

/** Ads are shown only once we know the visitor is not Premium (nothing loads otherwise). */
export function useShowAds() {
  const { user, loading } = useAuth();
  const { isLoading } = useProfile();
  const premium = useIsPremium();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || loading) return false;
  if (user && isLoading) return false;
  return !premium;
}

/**
 * Each ad runs inside its own sandboxed iframe, so every `window.atOptions`
 * stays isolated and several ads can live on the same page without conflict.
 */
export function AdBanner({ format, className }: { format: AdFormat; className?: string }) {
  const show = useShowAds();
  if (!show) return null;
  const { key, width, height } = AD_FORMATS[format];
  const srcDoc = `<!doctype html><html><head><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}</style></head><body><script>window.atOptions={key:'${key}',format:'iframe',height:${height},width:${width},params:{}};</script><script src="https://bauval.org/22/${key}/invoke.js"></script><script>if(!document.querySelector('iframe')){var s=document.createElement('script');s.src='https://bauval.org/22/${key}';document.body.appendChild(s);}</script></body></html>`;
  return (
    <div className={cn("flex justify-center", className)}>
      <iframe
        title="Publicité"
        srcDoc={srcDoc}
        width={width}
        height={height}
        loading="lazy"
        scrolling="no"
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-same-origin"
        style={{ border: 0, width, height, maxWidth: "100%" }}
      />
    </div>
  );
}

/** Ads placed site-wide around the page content. */
export function SiteAds({ position }: { position: "top" | "bottom" }) {
  const show = useShowAds();
  if (!show) return null;
  if (position === "top") {
    return (
      <div className="py-2">
        <AdBanner format="728x90" className="hidden md:flex" />
        <AdBanner format="320x50" className="flex md:hidden" />
      </div>
    );
  }
  return (
    <>
      <div className="py-4">
        <AdBanner format="300x250" />
      </div>
      <div className="pointer-events-none fixed top-24 left-2 z-30 hidden 2xl:block">
        <div className="pointer-events-auto"><AdBanner format="160x600" /></div>
      </div>
      <div className="pointer-events-none fixed top-24 right-2 z-30 hidden 2xl:block">
        <div className="pointer-events-auto"><AdBanner format="160x300" /></div>
      </div>
    </>
  );
}
