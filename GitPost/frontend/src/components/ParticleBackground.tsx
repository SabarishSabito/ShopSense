import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Fixed GPU WebGL particle cloud (AXON-inspired sculpted hollow twisted torus).
 * Mounted exclusively inside the Dashboard. Cleans up all GPU resources on unmount.
 */
export default function ParticleBackground() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const isMobile = window.innerWidth < 768;
    const count = isMobile ? 16384 : 131072;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      100
    );
    camera.position.set(0, 0.25, 6.2);

    // Deterministic pseudo-random generator for clean distribution
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const positions = new Float32Array(count * 3);
    const randoms = new Float32Array(count * 3);

    // Sculpted hollow twisted torus ring SDF form
    const majorR = 2.05;
    const minorR = 0.72;
    for (let i = 0; i < count; i++) {
      const u = rand() * Math.PI * 2;
      const v = rand() * Math.PI * 2;
      // Thin hollow shell thickness with slight organic jitter
      const shell = 1.0 + (rand() - 0.5) * 0.28 + (rand() > 0.94 ? (rand() - 0.5) * 0.85 : 0);
      const twist = Math.sin(u * 3.0) * 0.24;
      const r = (minorR + twist) * shell;

      const cx = (majorR + r * Math.cos(v)) * Math.cos(u);
      const cy = r * Math.sin(v) * 1.18 + Math.sin(u * 2.0) * 0.28;
      const cz = (majorR + r * Math.cos(v)) * Math.sin(u);

      const i3 = i * 3;
      positions[i3] = cx;
      positions[i3 + 1] = cy;
      positions[i3 + 2] = cz;

      randoms[i3] = rand();     // grey shade mix
      randoms[i3 + 1] = rand(); // twinkle phase
      randoms[i3 + 2] = rand(); // sparse lavender sparkle selector
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 3));

    const uniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uPointer: { value: new THREE.Vector3(0, 0, 0) },
      uPointerVel: { value: new THREE.Vector3(0, 0, 0) },
      uHover: { value: 0 },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aRandom;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec3 uPointer;
        uniform vec3 uPointerVel;
        uniform float uHover;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec3 p = position;

          // Subtle breathing & twisted rotation on GPU
          float angle = uTime * 0.08;
          float ca = cos(angle);
          float sa = sin(angle);
          p.xz = mat2(ca, -sa, sa, ca) * p.xz;

          float tilt = 0.42 + sin(uTime * 0.11) * 0.04;
          float ct = cos(tilt);
          float st = sin(tilt);
          p.yz = mat2(ct, -st, st, ct) * p.yz;

          // Gentle organic wave along the ring
          p += normalize(p + vec3(0.0001)) * sin(uTime * 0.55 + aRandom.y * 6.2831) * 0.045;

          // Fluid cursor swirl displacement (smoothly heals as uPointerVel decays)
          vec3 toPoint = p - uPointer;
          float dist = length(toPoint);
          float influence = exp(-dist * dist * 0.62) * (0.35 + uHover * 0.95);
          vec3 swirl = cross(normalize(toPoint + vec3(0.0001)), vec3(0.0, 0.0, 1.0));
          p += swirl * influence * length(uPointerVel) * 0.95;
          p += uPointerVel * influence * 0.55;
          p += normalize(toPoint + vec3(0.0001)) * influence * 0.16;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          // Landing Page globe palette: vibrant teal/cyan, blue/indigo, and magenta/red-pink rim
          float angleNorm = fract(atan(position.z, position.x) / 6.2831853 + 0.5);
          vec3 teal    = vec3(0.11, 0.83, 0.75);  // #2DD4BF / #14B8A6
          vec3 blue    = vec3(0.31, 0.39, 0.98);  // #4F46E5 / #60A5FA
          vec3 magenta = vec3(0.94, 0.28, 0.62);  // #EC4899 / #F43F5E
          vec3 redPink = vec3(0.96, 0.25, 0.37);  // #F43F5E

          vec3 rimColor;
          if (angleNorm < 0.33) {
            rimColor = mix(teal, blue, angleNorm / 0.33);
          } else if (angleNorm < 0.66) {
            rimColor = mix(blue, magenta, (angleNorm - 0.33) / 0.33);
          } else {
            rimColor = mix(magenta, mix(redPink, teal, smoothstep(0.75, 1.0, angleNorm)), (angleNorm - 0.66) / 0.34);
          }

          float sparkle = pow(aRandom.z, 24.0);
          float twinkle = 0.72 + 0.28 * sin(uTime * (2.2 + aRandom.y * 4.0) + aRandom.x * 25.0);
          vColor = mix(rimColor * (0.72 + 0.35 * aRandom.x), vec3(1.0, 0.97, 1.0) * 1.15, sparkle * 0.65);

          // Brighten particles stirred by cursor
          vColor += teal * influence * 0.28;
          // 9% transparency => ~0.91 opacity baseline
          vAlpha = mix(0.84, 0.96, sparkle) * (0.88 + twinkle * 0.12);

          float pointSize = mix(1.9, 4.4, sparkle) * (1.0 + influence * 0.48);
          gl_PointSize = pointSize * uPixelRatio * (5.4 / max(1.0, -mvPosition.z));
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;
          // Crisp yet soft spherical glow sprite
          float strength = pow(1.0 - d * 2.0, 1.7);
          gl_FragColor = vec4(vColor * strength, vAlpha * strength);
        }
      `,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    // Pointer tracking with smooth fluid velocity decay (~1.5-2s heal)
    const targetPointer = new THREE.Vector3(0, 0, 0);
    const smoothedPointer = new THREE.Vector3(0, 0, 0);
    const prevPointer = new THREE.Vector3(0, 0, 0);
    const gazeTarget = { x: 0, y: 0 };
    let hoverTarget = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
      gazeTarget.x = nx;
      gazeTarget.y = ny;
      targetPointer.set(nx * 3.1, ny * 2.0, 0.2);
      hoverTarget = 1;
    };

    const handlePointerLeave = () => {
      hoverTarget = 0;
    };

    const handleResize = () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      const pr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(pr);
      uniforms.uPixelRatio.value = pr;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      uniforms.uTime.value += dt;

      // Smooth pointer + decaying fluid velocity
      prevPointer.copy(smoothedPointer);
      smoothedPointer.lerp(targetPointer, 0.08);
      const vel = uniforms.uPointerVel.value as THREE.Vector3;
      const instVelX = (smoothedPointer.x - prevPointer.x) * 18;
      const instVelY = (smoothedPointer.y - prevPointer.y) * 18;
      vel.x = vel.x * 0.94 + instVelX * 0.14;
      vel.y = vel.y * 0.94 + instVelY * 0.14;
      vel.multiplyScalar(0.975);

      uniforms.uPointer.value.copy(smoothedPointer);
      uniforms.uHover.value += (hoverTarget - uniforms.uHover.value) * 0.06;

      // Subtle gaze camera lerp (0.05)
      camera.position.x += (gazeTarget.x * 0.55 - camera.position.x) * 0.05;
      camera.position.y += (0.25 + gazeTarget.y * 0.35 - camera.position.y) * 0.05;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('resize', handleResize);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-0 pointer-events-none bg-black"
      aria-hidden="true"
    />
  );
}
