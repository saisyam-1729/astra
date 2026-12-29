/** HTML boot splash and recovery banner for asset / WebGL failures. */
import { loadingVersionLabel } from "./release";

export type RecoverKind = "assets" | "webgl" | "canvas";

function el<T extends HTMLElement>(id: string): T | null {
  return typeof document === "undefined" ? null : document.getElementById(id) as T | null;
}

export function paintBootVersion(): void {
  const version = el("boot-version");
  if (version) version.textContent = loadingVersionLabel();
}

export function hideBootSplash(): void {
  const boot = el("boot");
  if (boot) boot.hidden = true;
}

export function showRecoveryBanner(kind: RecoverKind, onRetry: () => void, onContinue2d: () => void): void {
  const panel = el("recover");
  const msg = el("recover-msg");
  const retry = el<HTMLButtonElement>("recover-retry");
  const cont = el<HTMLButtonElement>("recover-2d");
  if (!panel || !msg || !retry || !cont) return;
  hideBootSplash();
  panel.hidden = false;
  msg.textContent =
    kind === "webgl"
      ? "3D could not start on this device. You can retry, or continue in 2D."
      : kind === "canvas"
        ? "The battlefield canvas could not start. Retry to reload ASTRA."
        : "Some battle art failed to load. Retry, or continue with the 2D drawings.";
  retry.onclick = () => onRetry();
  cont.hidden = kind === "canvas";
  cont.onclick = () => {
    panel.hidden = true;
    onContinue2d();
  };
}

export function hideRecoveryBanner(): void {
  const panel = el("recover");
  if (panel) panel.hidden = true;
}
