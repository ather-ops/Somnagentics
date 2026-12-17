import { useEffect, useRef } from "react";

/** Decorative, real-time 3D artwork; the hero remains usable without WebGL. */
export default function HeroSculpture() {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void import("three").then((THREE) => {
      if (disposed) return;
      let renderer: import("three").WebGLRenderer;
      try { renderer = new THREE.WebGLRenderer({ alpha:true, antialias:true, powerPreference:"low-power" }); }
      catch { return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;
      host.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(38, 1, .1, 100);
      camera.position.set(0, 0, 6.6);
      scene.add(new THREE.HemisphereLight(0xffc197, 0x190d11, 2.2));
      const key = new THREE.DirectionalLight(0xffb06c, 4.5); key.position.set(-3, 4, 5); scene.add(key);
      const edge = new THREE.DirectionalLight(0xff4b10, 5); edge.position.set(3, -2, 2); scene.add(edge);
      const shadow = new THREE.DirectionalLight(0x606f9f, 1.1); shadow.position.set(1, 2, -4); scene.add(shadow);
      const geometry = new THREE.TorusKnotGeometry(1.03, .35, 220, 36, 2, 3);
      const material = new THREE.MeshStandardMaterial({ color:0x69240f, metalness:.68, roughness:.31 });
      const sculpture = new THREE.Mesh(geometry, material);
      sculpture.rotation.set(.38, -.3, -.5); scene.add(sculpture);
      const resize = () => { const { width, height } = host.getBoundingClientRect(); if (!width || !height) return; renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); };
      const observer = new ResizeObserver(resize); observer.observe(host); resize();
      const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
      let frame = 0; let visible = true; let last = 0;
      const draw = (time: number) => { if (disposed || !visible) return; if (!motion.matches && last) sculpture.rotation.y += Math.min(time-last, 50) * .00012; last = time; renderer.render(scene, camera); frame = requestAnimationFrame(draw); };
      const visibility = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? true; if (visible) { last = 0; cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); } else cancelAnimationFrame(frame); });
      visibility.observe(host); frame = requestAnimationFrame(draw);
      cleanup = () => { cancelAnimationFrame(frame); observer.disconnect(); visibility.disconnect(); geometry.dispose(); material.dispose(); renderer.dispose(); renderer.domElement.remove(); };
    }).catch(() => { /* CSS background remains as a fallback. */ });
    return () => { disposed = true; cleanup?.(); };
  }, []);
  return <div className="hero-sculpture" ref={mount} aria-hidden="true" />;
}
