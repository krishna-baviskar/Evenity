import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { shouldRenderLivePreview } from '../camera-math.ts';
import type { CameraPose } from '../venue-engine.ts';

const PREVIEW_WIDTH = 256;
const PREVIEW_HEIGHT = 144;

export function SeatPreviewRenderer({
  previewPose,
  visible,
  canvasEl,
}: {
  previewPose: CameraPose | undefined;
  visible: boolean;
  canvasEl: HTMLCanvasElement | null;
}) {
  const { gl, scene } = useThree();
  const elapsedMsRef = useRef(1000);

  const secondaryCamera = useMemo(
    () =>
      new THREE.PerspectiveCamera(
        54,
        PREVIEW_WIDTH / PREVIEW_HEIGHT,
        0.15,
        350,
      ),
    [],
  );

  const renderTarget = useMemo(
    () =>
      new THREE.WebGLRenderTarget(PREVIEW_WIDTH, PREVIEW_HEIGHT, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        depthBuffer: true,
      }),
    [],
  );

  const pixelBuffer = useMemo(
    () => new Uint8Array(PREVIEW_WIDTH * PREVIEW_HEIGHT * 4),
    [],
  );
  const clampedRowBuffer = useMemo(
    () => new Uint8ClampedArray(PREVIEW_WIDTH * PREVIEW_HEIGHT * 4),
    [],
  );

  useEffect(() => {
    return () => {
      renderTarget.dispose();
    };
  }, [renderTarget]);

  useFrame((_state, delta) => {
    elapsedMsRef.current += delta * 1000;
    if (
      !shouldRenderLivePreview({
        visible: visible && Boolean(canvasEl),
        hasTarget: Boolean(previewPose),
        elapsedSinceLastMs: elapsedMsRef.current,
        maxFps: 12,
      }) ||
      !previewPose ||
      !canvasEl
    ) {
      return;
    }

    elapsedMsRef.current = 0;
    const ctx2d = canvasEl.getContext('2d');
    if (!ctx2d) return;

    secondaryCamera.position.set(...previewPose.position);
    secondaryCamera.fov = previewPose.fov ?? 54;
    secondaryCamera.updateProjectionMatrix();
    secondaryCamera.lookAt(...previewPose.target);
    secondaryCamera.updateMatrixWorld();

    const prevTarget = gl.getRenderTarget();
    const prevXr = gl.xr.enabled;
    gl.xr.enabled = false;
    gl.setRenderTarget(renderTarget);
    gl.clear();
    gl.render(scene, secondaryCamera);
    gl.readRenderTargetPixels(
      renderTarget,
      0,
      0,
      PREVIEW_WIDTH,
      PREVIEW_HEIGHT,
      pixelBuffer,
    );
    gl.setRenderTarget(prevTarget);
    gl.xr.enabled = prevXr;

    // Flip WebGL bottom-up rows into HTML 2D canvas top-down ImageData
    const rowStride = PREVIEW_WIDTH * 4;
    for (let y = 0; y < PREVIEW_HEIGHT; y += 1) {
      const srcOffset = (PREVIEW_HEIGHT - 1 - y) * rowStride;
      const dstOffset = y * rowStride;
      clampedRowBuffer.set(
        pixelBuffer.subarray(srcOffset, srcOffset + rowStride),
        dstOffset,
      );
    }
    const imageData = new ImageData(
      clampedRowBuffer,
      PREVIEW_WIDTH,
      PREVIEW_HEIGHT,
    );
    ctx2d.putImageData(imageData, 0, 0);
  });

  return null;
}
