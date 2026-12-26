"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * One tooltip for the whole app: put `data-tip="…"` on any element, in server or
 * client components. The moving current behind the text is a small three.js
 * shader. It uses a single WebGL context, loads on the first tooltip, and only
 * renders while a tooltip is open. Without WebGL the bubble has a plain background.
 */
const FRAGMENT = /* glsl */ `
  uniform float uTime; uniform vec2 uSize; uniform vec3 uGlow;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * uSize / 60.0;
    float bend = sin(p.x * 0.9 + uTime * 0.7) * 0.35 + sin(p.x * 0.4 - uTime * 0.4) * 0.3;
    float lines = pow(0.5 + 0.5 * sin((p.y + bend) * 13.0), 7.0);
    float sweep = 0.4 + 0.6 * smoothstep(0.35, 1.0, sin(vUv.x * 3.0 - uTime * 1.3) * 0.5 + 0.5);
    gl_FragColor = vec4(uGlow, lines * sweep * 0.34);
    #include <colorspace_fragment>
  }
`;

type Current = { start(w: number, h: number): void; stop(): void; dispose(): void };

async function createCurrent(canvas: HTMLCanvasElement): Promise<Current> {
  const THREE = await import("three");
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, powerPreference: "low-power" });
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const uniforms = { uTime: { value: 0 }, uSize: { value: new THREE.Vector2() }, uGlow: { value: new THREE.Color() } };
  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: FRAGMENT,
  });
  const quad = new THREE.Mesh(geometry, material);
  quad.frustumCulled = false;
  scene.add(quad);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  return {
    start(w, h) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h, false);
      uniforms.uSize.value.set(w, h);
      uniforms.uGlow.value.set(getComputedStyle(document.documentElement).getPropertyValue("--tip-glow").trim());
      const draw = (ms: number) => {
        uniforms.uTime.value = ms / 1000;
        renderer.render(scene, camera);
      };
      if (still.matches) draw(0);
      else renderer.setAnimationLoop(draw);
    },
    stop: () => renderer.setAnimationLoop(null),
    dispose() {
      renderer.setAnimationLoop(null);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}

const ID = "app-tooltip";
const GAP = 10;
const EDGE = 8;

export function Tooltips() {
  const bubble = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hideRef = useRef<() => void>(() => {});
  const path = usePathname();

  useEffect(() => hideRef.current(), [path]);

  useEffect(() => {
    const tip = bubble.current!;
    let target: HTMLElement | null = null;
    let previousDescription: string | null = null;
    let open = false;
    let timer = 0;
    let disposed = false;
    let current: Current | null = null;
    let loading = false;

    const animate = () => {
      if (current) return current.start(tip.offsetWidth, tip.offsetHeight);
      if (loading) return;
      loading = true; // also stays true after a failure, so it is tried once
      createCurrent(canvas.current!)
        .then((c) => {
          if (disposed) return c.dispose();
          current = c;
          if (open) c.start(tip.offsetWidth, tip.offsetHeight);
        })
        .catch(() => {});
    };

    const hide = () => {
      window.clearTimeout(timer);
      if (open && target) {
        if (previousDescription === null) target.removeAttribute("aria-describedby");
        else target.setAttribute("aria-describedby", previousDescription);
      }
      target = null;
      open = false;
      tip.dataset.open = "false";
      current?.stop();
    };
    hideRef.current = hide;

    const show = () => {
      const text = target?.dataset.tip;
      if (!target?.isConnected || !text) return hide();
      label.current!.textContent = text.length > 320 ? `${text.slice(0, 320)}…` : text;
      const box = target.getBoundingClientRect();
      const w = tip.offsetWidth;
      const h = tip.offsetHeight;
      const above = box.top - h - GAP >= EDGE;
      const centre = box.left + box.width / 2;
      const left = Math.max(EDGE, Math.min(centre - w / 2, document.documentElement.clientWidth - w - EDGE));
      tip.style.left = `${left}px`;
      tip.style.top = `${above ? box.top - h - GAP : box.bottom + GAP}px`;
      tip.dataset.side = above ? "top" : "bottom";
      arrow.current!.style.left = `${Math.max(12, Math.min(centre - left, w - 12))}px`;
      previousDescription = target.getAttribute("aria-describedby");
      target.setAttribute("aria-describedby", ID);
      open = true;
      tip.dataset.open = "true";
      animate();
    };

    const find = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>("[data-tip]") : null);
    const onOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const next = find(e);
      if (next === target) return;
      const wasOpen = open;
      hide();
      if (!next) return;
      target = next;
      timer = window.setTimeout(show, wasOpen ? 60 : 300);
    };
    const onFocus = (e: FocusEvent) => {
      const next = find(e);
      if (!next || !(e.target as Element).matches(":focus-visible")) return;
      hide();
      target = next;
      show();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();

    document.addEventListener("pointerover", onOver);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", hide);
    document.addEventListener("pointerdown", hide);
    document.addEventListener("keydown", onKey);
    document.documentElement.addEventListener("pointerleave", hide);
    window.addEventListener("scroll", hide, { capture: true, passive: true });
    return () => {
      disposed = true;
      hide();
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("keydown", onKey);
      document.documentElement.removeEventListener("pointerleave", hide);
      window.removeEventListener("scroll", hide, { capture: true });
      current?.dispose();
    };
  }, []);

  return (
    <div ref={bubble} id={ID} role="tooltip" data-open="false" className="tooltip">
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full rounded-[inherit]" />
      <span ref={arrow} aria-hidden className="tooltip-arrow" />
      <span ref={label} className="relative" />
    </div>
  );
}
