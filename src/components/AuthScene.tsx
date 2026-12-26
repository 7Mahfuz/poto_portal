"use client";

import { useEffect, useRef } from "react";

/**
 * Sign-in backdrop: a river winding through a landscape of points, with press
 * releases drifting downstream as red signals. Decorative only. three.js loads
 * after the form, and without WebGL the CSS gradient behind it is what you see.
 */
const COURSE = /* glsl */ `
  float course(float z) { return sin(z * 0.32 + 0.6) * 1.9 + sin(z * 0.13) * 1.5; }
`;

const LAND_VERTEX = /* glsl */ `
  uniform float uTime; uniform float uScale;
  varying float vRiver; varying float vFade;
  ${COURSE}
  void main() {
    vec3 p = position;
    float d = abs(p.x - course(p.z));
    vRiver = exp(-d * d * 0.75);
    float hills = sin(p.x * 0.55 + p.z * 0.3) * cos(p.z * 0.42 - p.x * 0.18) * 0.5 + 0.5;
    p.y = smoothstep(0.9, 5.0, d) * (0.25 + hills * 1.7);
    p.y += vRiver * sin(p.z * 1.7 + uTime * 1.5 + p.x * 0.9) * 0.11;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vFade = smoothstep(27.0, 9.0, -mv.z) * smoothstep(1.0, 4.0, -mv.z);
    gl_PointSize = uScale * (0.032 + vRiver * 0.026) / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const LAND_FRAGMENT = /* glsl */ `
  uniform vec3 uLand; uniform vec3 uRiver;
  varying float vRiver; varying float vFade;
  void main() {
    float dot_ = smoothstep(0.5, 0.3, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(mix(uLand, uRiver, vRiver), dot_ * vFade * mix(0.6, 1.0, vRiver));
    #include <colorspace_fragment>
  }
`;
const SIGNAL_VERTEX = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime; uniform float uScale;
  varying float vFade;
  ${COURSE}
  void main() {
    float t = fract(aSeed.x + uTime * (0.012 + aSeed.y * 0.014));
    float z = mix(-17.0, 8.0, t);
    vec4 mv = modelViewMatrix * vec4(course(z) + (aSeed.z - 0.5) * 1.1, 0.22, z, 1.0);
    vFade = smoothstep(0.0, 0.15, t) * smoothstep(1.0, 0.85, t);
    gl_PointSize = uScale * 0.26 / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const SIGNAL_FRAGMENT = /* glsl */ `
  uniform vec3 uSignal; varying float vFade;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.17, 0.12, r) + smoothstep(0.5, 0.1, r) * 0.3;
    gl_FragColor = vec4(uSignal, min(a, 1.0) * vFade);
    #include <colorspace_fragment>
  }
`;

export function AuthScene() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current!;
    let disposed = false;
    let cleanup = () => {};

    void (async () => {
      const THREE = await import("three");
      if (disposed) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: "low-power" });
      } catch {
        return; // no WebGL: keep the gradient
      }
      renderer.domElement.className = "block size-full";
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 60);
      const uniforms = {
        uTime: { value: 20 },
        uScale: { value: 1 },
        uLand: { value: new THREE.Color() },
        uRiver: { value: new THREE.Color() },
        uSignal: { value: new THREE.Color() },
      };
      const shared = { uniforms, transparent: true, depthWrite: false, depthTest: false };

      const COLS = 210;
      const ROWS = 150;
      const points = new Float32Array(COLS * ROWS * 3);
      for (let r = 0, i = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          points[i++] = (c / (COLS - 1) - 0.5) * 36 + (Math.random() - 0.5) * 0.12;
          points[i++] = 0;
          points[i++] = -19 + (r / (ROWS - 1)) * 27 + (Math.random() - 0.5) * 0.12;
        }
      }
      const landGeometry = new THREE.BufferGeometry();
      landGeometry.setAttribute("position", new THREE.BufferAttribute(points, 3));
      const landMaterial = new THREE.ShaderMaterial({ ...shared, vertexShader: LAND_VERTEX, fragmentShader: LAND_FRAGMENT });

      const SIGNALS = 24;
      const signalGeometry = new THREE.BufferGeometry();
      signalGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SIGNALS * 3), 3));
      signalGeometry.setAttribute("aSeed", new THREE.BufferAttribute(Float32Array.from({ length: SIGNALS * 3 }, Math.random), 3));
      const signalMaterial = new THREE.ShaderMaterial({ ...shared, vertexShader: SIGNAL_VERTEX, fragmentShader: SIGNAL_FRAGMENT });

      for (const [g, m] of [[landGeometry, landMaterial], [signalGeometry, signalMaterial]] as const) {
        const cloud = new THREE.Points(g, m);
        cloud.frustumCulled = false; // positions are computed in the shader
        scene.add(cloud);
      }

      const look = { x: 0, y: 0, tx: 0, ty: 0 };
      const draw = () => {
        look.x += (look.tx - look.x) * 0.04;
        look.y += (look.ty - look.y) * 0.04;
        camera.position.set(look.x * 0.9, 4.6 - look.y * 0.4, 10);
        camera.lookAt(look.x * 0.3, 0.9, -3);
        renderer.render(scene, camera);
      };

      const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
      let last = 0;
      const frame = (now: number) => {
        uniforms.uTime.value += Math.min((now - last) / 1000, 0.05);
        last = now;
        draw();
      };
      const applyMotion = () => {
        renderer.setAnimationLoop(motion.matches ? null : frame);
        draw();
      };

      const applyTheme = () => {
        const css = getComputedStyle(document.documentElement);
        uniforms.uLand.value.set(css.getPropertyValue("--scene-land").trim());
        uniforms.uRiver.value.set(css.getPropertyValue("--scene-river").trim());
        uniforms.uSignal.value.set(css.getPropertyValue("--scene-signal").trim());
        draw();
      };
      const resize = () => {
        const { clientWidth: w, clientHeight: h } = el;
        if (!w || !h) return;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        uniforms.uScale.value = renderer.domElement.height;
        draw();
      };
      const onPointer = (e: PointerEvent) => {
        look.tx = (e.clientX / window.innerWidth) * 2 - 1;
        look.ty = (e.clientY / window.innerHeight) * 2 - 1;
      };

      const sizeObserver = new ResizeObserver(resize);
      sizeObserver.observe(el);
      const themeObserver = new MutationObserver(applyTheme);
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      window.addEventListener("pointermove", onPointer, { passive: true });
      motion.addEventListener("change", applyMotion);
      resize();
      applyTheme();
      applyMotion();

      cleanup = () => {
        renderer.setAnimationLoop(null);
        sizeObserver.disconnect();
        themeObserver.disconnect();
        window.removeEventListener("pointermove", onPointer);
        motion.removeEventListener("change", applyMotion);
        landGeometry.dispose();
        landMaterial.dispose();
        signalGeometry.dispose();
        signalMaterial.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        renderer.domElement.remove();
      };
    })().catch((err) => console.warn("Backdrop unavailable", err));

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return <div ref={host} aria-hidden className="auth-backdrop pointer-events-none absolute inset-0 -z-10 overflow-hidden" />;
}
