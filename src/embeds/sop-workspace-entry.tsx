import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import SopWorkspace from "@/components/sops/SopWorkspace";

const roots = new WeakMap<Element, Root>();

function mountInto(el: HTMLElement, node: ReactNode): void {
  if (!el) return;
  let root = roots.get(el);
  if (!root) {
    root = createRoot(el);
    roots.set(el, root);
  }
  root.render(node);
}

export function mountSopWorkspace(el: HTMLElement): void {
  mountInto(el, <SopWorkspace />);
}

export function unmountSopWorkspace(el: HTMLElement): void {
  const root = roots.get(el);
  if (!root) return;
  root.unmount();
  roots.delete(el);
}

declare global {
  interface Window {
    __DIMAD_MOUNT_SOP_WORKSPACE?: typeof mountSopWorkspace;
    __DIMAD_UNMOUNT_SOP_WORKSPACE?: typeof unmountSopWorkspace;
  }
}

if (typeof window !== "undefined") {
  window.__DIMAD_MOUNT_SOP_WORKSPACE = mountSopWorkspace;
  window.__DIMAD_UNMOUNT_SOP_WORKSPACE = unmountSopWorkspace;
}
