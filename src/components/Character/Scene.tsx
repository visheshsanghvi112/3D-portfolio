import { useEffect, useRef } from "react";
import * as THREE from "three";
import setCharacter from "./utils/character";
import setLighting from "./utils/lighting";
import { useLoading } from "../../context/LoadingContext";
import handleResize from "./utils/resizeUtils";
import {
  handleMouseMove,
  handleTouchEnd,
  handleHeadRotation,
  handleTouchMove,
} from "./utils/mouseUtils";
import setAnimations from "./utils/animationUtils";
import { setProgress } from "../utils/setProgress";

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

const Scene = () => {
  const canvasDiv = useRef<HTMLDivElement | null>(null);
  const hoverDivRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef(new THREE.Scene());
  const { setLoading } = useLoading();

  useEffect(() => {
    const canvasEl = canvasDiv.current;
    if (!canvasEl) return;

    const rect = canvasEl.getBoundingClientRect();
    const container = { width: rect.width, height: rect.height };
    const aspect = container.width / container.height;
    const scene = sceneRef.current;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(container.width, container.height);
    // Cap device pixel ratio to avoid excessive GPU work on high-DPR devices
    const cappedDPR = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(cappedDPR);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    canvasEl.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(14.5, aspect, 0.1, 1000);
    camera.position.z = 10;
    camera.position.set(0, 13.1, 24.7);
    camera.zoom = 1.1;
    camera.updateProjectionMatrix();

    let headBone: THREE.Object3D | null = null;
    let screenLight: THREE.Object3D | null = null;
    let mixer: THREE.AnimationMixer;

    const clock = new THREE.Clock();

    const light = setLighting(scene);
    const progress = setProgress((value) => setLoading(value));
    const { loadCharacter } = setCharacter(renderer, scene, camera);

    // Respect user preference for reduced motion
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let isUnmounted = false;
    let isCanvasVisible = true;
    let isTabVisible = !document.hidden;
    let loadedCharacter: THREE.Object3D | null = null;
    let rafId = 0;
    let lightTimer: number | undefined;
    let fallbackTimer: number | undefined;
    let idleId: number | undefined;
    let loadIo: IntersectionObserver | undefined;
    let visibilityIo: IntersectionObserver | undefined;
    const idleWin = window as IdleWindow;

    const onResize = () => {
      if (loadedCharacter) {
        handleResize(renderer, camera, canvasDiv, loadedCharacter);
      }
    };

    // Start loading function
    const startLoad = () => {
      if (isUnmounted) return;
      loadCharacter().then((gltf) => {
        if (gltf && !isUnmounted) {
          const animations = setAnimations(gltf);
          if (hoverDivRef.current) {
            animations.hover(gltf, hoverDivRef.current);
          }
          mixer = animations.mixer;
          const charObj = gltf.scene;
          loadedCharacter = charObj;
          scene.add(charObj);
          headBone = charObj.getObjectByName("spine006") || null;
          screenLight = charObj.getObjectByName("screenlight") || null;
          progress.loaded().then(() => {
            if (isUnmounted) return;
            lightTimer = window.setTimeout(() => {
              if (isUnmounted) return;
              light.turnOnLights();
              if (!prefersReducedMotion) {
                animations.startIntro();
              }
            }, 2500);
          });
          window.addEventListener("resize", onResize);
        }
      });
    };

    // Use IntersectionObserver to only load the model when the canvas is visible
    if (typeof window.IntersectionObserver === "function") {
      loadIo = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            if (typeof idleWin.requestIdleCallback === "function") {
              idleId = idleWin.requestIdleCallback(startLoad, { timeout: 1000 });
            } else {
              fallbackTimer = window.setTimeout(startLoad, 500);
            }
            loadIo?.disconnect();
          }
        });
      });
      loadIo.observe(canvasEl);
    } else {
      // Fallback: load after a short delay
      fallbackTimer = window.setTimeout(startLoad, 500);
    }

    let mouse = { x: 0, y: 0 },
      interpolation = { x: 0.1, y: 0.2 };

    const onMouseMove = (event: MouseEvent) => {
      handleMouseMove(event, (x, y) => (mouse = { x, y }));
    };
    const onTouchMove = (e: TouchEvent) => {
      handleTouchMove(e, (x, y) => (mouse = { x, y }));
    };

    let debounce: number | undefined;
    let activeTouchTarget: HTMLElement | null = null;
    const onTouchStart = (event: TouchEvent) => {
      const element = event.target as HTMLElement;
      activeTouchTarget = element;
      if (debounce !== undefined) window.clearTimeout(debounce);
      debounce = window.setTimeout(() => {
        element?.addEventListener("touchmove", onTouchMove, { passive: true });
      }, 200);
    };

    const onTouchEnd = () => {
      activeTouchTarget?.removeEventListener("touchmove", onTouchMove);
      activeTouchTarget = null;
      handleTouchEnd((x, y, interpolationX, interpolationY) => {
        mouse = { x, y };
        interpolation = { x: interpolationX, y: interpolationY };
      });
    };

    document.addEventListener("mousemove", onMouseMove, { passive: true });
    const landingDiv = document.getElementById("landingDiv");
    if (landingDiv) {
      landingDiv.addEventListener("touchstart", onTouchStart, { passive: true });
      landingDiv.addEventListener("touchend", onTouchEnd);
    }

    const animate = () => {
      if (isUnmounted || !isCanvasVisible || !isTabVisible) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(animate);
      if (headBone) {
        handleHeadRotation(
          headBone,
          mouse.x,
          mouse.y,
          interpolation.x,
          interpolation.y,
          THREE.MathUtils.lerp
        );
        light.setPointLight(screenLight);
      }
      const delta = clock.getDelta();
      if (mixer) {
        mixer.update(delta);
      }
      renderer.render(scene, camera);
    };

    const syncRenderLoop = () => {
      if (isUnmounted) return;
      if (isCanvasVisible && isTabVisible) {
        if (rafId === 0) {
          clock.getDelta();
          rafId = requestAnimationFrame(animate);
        }
      } else if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    if (typeof window.IntersectionObserver === "function") {
      visibilityIo = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            isCanvasVisible = entry.isIntersecting;
            syncRenderLoop();
          });
        },
        { threshold: 0, rootMargin: "-2px 0px" }
      );
      visibilityIo.observe(canvasEl);
    }

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden;
      syncRenderLoop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    syncRenderLoop();

    return () => {
      isUnmounted = true;
      if (rafId !== 0) cancelAnimationFrame(rafId);
      loadIo?.disconnect();
      visibilityIo?.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (idleId !== undefined && typeof idleWin.cancelIdleCallback === "function") {
        idleWin.cancelIdleCallback(idleId);
      }
      if (lightTimer !== undefined) window.clearTimeout(lightTimer);
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      if (debounce !== undefined) window.clearTimeout(debounce);
      activeTouchTarget?.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("mousemove", onMouseMove);
      if (landingDiv) {
        landingDiv.removeEventListener("touchstart", onTouchStart);
        landingDiv.removeEventListener("touchend", onTouchEnd);
      }
      scene.clear();
      renderer.dispose();
      if (renderer.domElement.parentNode === canvasEl) {
        canvasEl.removeChild(renderer.domElement);
      }
    };
  }, [setLoading]);

  return (
    <>
      <div className="character-container">
        <div className="character-model" ref={canvasDiv}>
          <div className="character-rim"></div>
          <div className="character-hover" ref={hoverDivRef}></div>
        </div>
      </div>
    </>
  );
};

export default Scene;
