import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as T from 'three';

import type { CameraPose } from '../venue-engine.ts';

interface Props {
  windowEl: HTMLDivElement | null;
  pose: CameraPose | undefined;
  active: boolean;
  expanded: boolean;
  performanceMode: boolean;
}

// Both views stay on the GPU. The HTML preview frame opens onto a scissored
// portion of the main drawing surface, with its own cached camera image.
export function HallPreview({
  windowEl,
  pose,
  active,
  expanded,
  performanceMode,
}: Props) {
  const { gl, scene, camera, size } = useThree();
  const context = gl.getContext() as WebGL2RenderingContext;
  const pendingFrames = useRef<WebGLSync[]>([]);
  const view = useMemo(
    () => new T.PerspectiveCamera(54, 16 / 9, 0.09, 500),
    [],
  );
  const display = useMemo(() => {
    const target = new T.WebGLRenderTarget(256, 144, {
      colorSpace: T.SRGBColorSpace,
    });
    const geometry = new T.PlaneGeometry(2, 2);
    const material = new T.MeshBasicMaterial({
      map: target.texture,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new T.Scene();
    quad.add(new T.Mesh(geometry, material));
    return {
      target,
      geometry,
      material,
      quad,
      ortho: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    };
  }, []);
  const elapsed = useRef(1),
    painted = useRef(false);
  useLayoutEffect(() => {
    const width = expanded ? 576 : 256;
    display.target.setSize(width, (width * 9) / 16);
    painted.current = false;
    elapsed.current = 1;
  }, [expanded, display]);
  useEffect(
    () => () => {
      pendingFrames.current.forEach((fence) => context.deleteSync(fence));
      pendingFrames.current.length = 0;
      display.geometry.dispose();
      display.material.dispose();
      display.target.dispose();
    },
    [context, display],
  );
  useEffect(() => {
    elapsed.current = 1;
  }, [pose, windowEl]);
  useFrame((_, delta) => {
    if (document.hidden) return;
    elapsed.current += delta;
    // Keep at most two frames in flight so input and preview resizing stay current.
    const frames = pendingFrames.current;
    if (frames.length === 2) {
      const oldest = frames[0]!;
      if (context.clientWaitSync(oldest, 0, 0) === context.TIMEOUT_EXPIRED)
        return;
      context.deleteSync(oldest);
      frames.shift();
    }
    gl.render(scene, camera);
    const visible =
      windowEl &&
      pose &&
      windowEl.checkVisibility({ visibilityProperty: true });
    if (
      visible &&
      active &&
      elapsed.current >= 1 / (performanceMode ? 6 : expanded ? 8 : 12)
    ) {
      elapsed.current = 0;
      view.position.set(...pose.position);
      view.lookAt(...pose.target);
      view.fov = pose.fov ?? 54;
      view.updateProjectionMatrix();
      gl.setRenderTarget(display.target);
      gl.render(scene, view);
      gl.setRenderTarget(null);
      painted.current = true;
    }
    if (visible && painted.current) {
      const rect = windowEl.getBoundingClientRect();
      const surface = gl.domElement.getBoundingClientRect();
      const x = rect.left - surface.left,
        y = surface.bottom - rect.bottom;
      const auto = gl.autoClear;
      gl.autoClear = false;
      gl.setViewport(x, y, rect.width, rect.height);
      gl.setScissor(x, y, rect.width, rect.height);
      gl.setScissorTest(true);
      gl.render(display.quad, display.ortho);
      gl.setScissorTest(false);
      gl.setViewport(0, 0, size.width, size.height);
      gl.autoClear = auto;
    }
    const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence) frames.push(fence);
    context.flush();
  }, 1);
  return null;
}
