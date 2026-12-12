import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';

import {
  computeCameraTransitionDuration,
  interpolateCameraPose,
  type CameraMode,
} from '../camera-math.ts';
import type { CameraPose } from '../venue-engine.ts';

export function CameraController({
  targetPose,
  mode,
  reducedMotion,
  resetNonce = 0,
}: {
  targetPose: CameraPose;
  mode: CameraMode;
  reducedMotion: boolean;
  resetNonce?: number;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const transitionRef = useRef<{
    from: CameraPose;
    to: CameraPose;
    elapsedMs: number;
    durationMs: number;
    active: boolean;
  } | null>(null);

  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const currentTarget = controlsRef.current?.target;
    const fromPose: CameraPose = {
      position: [camera.position.x, camera.position.y, camera.position.z],
      target: currentTarget
        ? [currentTarget.x, currentTarget.y, currentTarget.z]
        : targetPose.target,
      fov: persp.isPerspectiveCamera ? persp.fov : 48,
    };
    const durationMs = computeCameraTransitionDuration(reducedMotion);

    if (durationMs === 0) {
      camera.position.set(...targetPose.position);
      if (persp.isPerspectiveCamera && targetPose.fov) {
        persp.fov = targetPose.fov;
        persp.updateProjectionMatrix();
      }
      if (controlsRef.current) {
        controlsRef.current.target.set(...targetPose.target);
        controlsRef.current.update();
      } else {
        camera.lookAt(...targetPose.target);
      }
      transitionRef.current = null;
      return;
    }

    transitionRef.current = {
      from: fromPose,
      to: targetPose,
      elapsedMs: 0,
      durationMs,
      active: true,
    };
  }, [
    camera,
    reducedMotion,
    resetNonce,
    targetPose.fov,
    targetPose.position[0],
    targetPose.position[1],
    targetPose.position[2],
    targetPose.target[0],
    targetPose.target[1],
    targetPose.target[2],
  ]);

  useFrame((_state, delta) => {
    const active = transitionRef.current;
    if (!active || !active.active) return;

    active.elapsedMs += delta * 1000;
    const progress = Math.min(1, active.elapsedMs / active.durationMs);
    const pose = interpolateCameraPose(active.from, active.to, progress);

    camera.position.set(...pose.position);
    const persp = camera as THREE.PerspectiveCamera;
    if (persp.isPerspectiveCamera && pose.fov) {
      persp.fov = pose.fov;
      persp.updateProjectionMatrix();
    }

    if (controlsRef.current) {
      controlsRef.current.target.set(...pose.target);
      controlsRef.current.update();
    } else {
      camera.lookAt(...pose.target);
    }

    if (progress >= 1) {
      active.active = false;
    }
  });

  const isSeated = mode === 'seat';

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={!reducedMotion}
      dampingFactor={0.08}
      enablePan={!isSeated}
      enableZoom={!isSeated}
      minDistance={isSeated ? 0.1 : 3.5}
      maxDistance={isSeated ? 24 : 78}
      minPolarAngle={0.14}
      maxPolarAngle={isSeated ? Math.PI * 0.72 : Math.PI * 0.485}
      rotateSpeed={isSeated ? 0.45 : 0.72}
    />
  );
}
