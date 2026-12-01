"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, X } from "lucide-react";
import { APP_NAME } from "@/lib/config";

// Android and desktop browsers hand us an "install" event we can trigger
// from our own button. iPhones do not: there the person adds the site from
// Safari's Share menu, so we show them how.

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let installEvent: InstallEvent | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Mounted once for the whole site: registers the offline page and catches the install event. */
export function InstallBridge() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const onPrompt = (event: Event) => {
      event.preventDefault(); // we show our own button instead of the browser's bar
      installEvent = event as InstallEvent;
      changed();
    };
    const onInstalled = () => {
      installEvent = null;
      changed();
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

function useInstall() {
  const canPrompt = useSyncExternalStore(subscribe, () => installEvent !== null, () => false);
  const [device, setDevice] = useState<{ ios: boolean; installed: boolean } | null>(null);
  useEffect(() => {
    // read after the page loads, so the server and the phone render the same first frame
    queueMicrotask(() =>
      setDevice({
        ios: /iphone|ipad|ipod/i.test(navigator.userAgent),
        installed:
          window.matchMedia("(display-mode: standalone)").matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone === true,
      }),
    );
  }, []);
  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    installEvent = null;
    changed();
  };
  return { canPrompt, install, ios: device?.ios ?? false, installed: device?.installed ?? true };
}

const IosSteps = () => (
  <span>
    Tap <Share className="inline h-4 w-4 align-text-bottom" aria-label="the Share button" /> in
    Safari, then <strong>Add to Home Screen</strong>.
  </span>
);

/** Card for the Account page. Shows nothing when already installed or not possible. */
export function InstallCard() {
  const { canPrompt, install, ios, installed } = useInstall();
  if (installed || (!canPrompt && !ios)) return null;
  return (
    <section className="card flex items-center gap-3.5 p-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
        <Download className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-slate-900">Put {APP_NAME} on your home screen</p>
        <p className="text-[13px] text-slate-500">
          {canPrompt ? "Opens full-screen like an app. No app store needed." : <IosSteps />}
        </p>
      </div>
      {canPrompt && (
        <button type="button" onClick={install} className="btn btn-sm shrink-0">
          Install
        </button>
      )}
    </section>
  );
}

const DISMISSED = "install-banner-dismissed";

/** Slim banner on the home page for phones. Can be closed for good. */
export function InstallBanner() {
  const { canPrompt, install, ios, installed } = useInstall();
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    queueMicrotask(() => {
      try {
        setDismissed(localStorage.getItem(DISMISSED) === "1");
      } catch {
        setDismissed(false);
      }
    });
  }, []);
  if (installed || dismissed || (!canPrompt && !ios)) return null;

  const close = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED, "1");
    } catch {
      // private browsing: it will simply show again next time
    }
  };

  return (
    <aside className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-sm shadow-card ring-1 ring-slate-200/80 md:hidden">
      <Download className="h-5 w-5 shrink-0 text-brand-600" aria-hidden />
      <p className="min-w-0 flex-1 text-slate-700">
        {canPrompt ? (
          <>
            <strong className="text-slate-900">Get the app.</strong> Faster to open, no app store.
          </>
        ) : (
          <IosSteps />
        )}
      </p>
      {canPrompt && (
        <button type="button" onClick={install} className="btn btn-sm shrink-0">
          Install
        </button>
      )}
      <button
        type="button"
        onClick={close}
        aria-label="Close"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </aside>
  );
}
