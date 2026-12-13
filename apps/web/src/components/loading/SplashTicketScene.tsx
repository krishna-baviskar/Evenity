import { Environment, Lightformer } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type * as THREE from 'three';

import { TicketEmblem3D } from './TicketEmblem3D.tsx';

export interface SplashTicketSceneProps {
  readonly light: boolean;
  readonly pointerRotation: {
    readonly rotateXDeg: number;
    readonly rotateYDeg: number;
  };
  readonly reducedMotion: boolean;
  readonly exiting: boolean;
  readonly onSceneReady?: (() => void) | undefined;
  readonly onContextLost?: (() => void) | undefined;
}

export function SplashTicketScene({
  light,
  pointerRotation,
  reducedMotion,
  exiting,
  onSceneReady,
  onContextLost,
}: SplashTicketSceneProps) {
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  useEffect(() => {
    const renderer = rendererRef.current;
    return () => {
      if (renderer) {
        renderer.dispose();
        rendererRef.current = null;
      }
    };
  }, []);

  return (
    <div className="ev-splash-canvas" data-testid="splash-webgl-canvas">
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [0.22, 0.14, 4.75], fov: 32, near: 0.1, far: 30 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'default',
        }}
        onCreated={({ gl }) => {
          rendererRef.current = gl;
          const canvas = gl.domElement;
          canvas.addEventListener(
            'webglcontextlost',
            (event) => {
              event.preventDefault();
              onContextLost?.();
            },
            { once: true },
          );
        }}
      >
        <ambientLight intensity={light ? 0.85 : 0.42} />
        <directionalLight
          position={[3.5, 4.2, 4.5]}
          intensity={light ? 1.55 : 2.15}
          color={light ? '#fffaf0' : '#f4e2bc'}
        />
        <directionalLight
          position={[-3.2, -1.8, 2.8]}
          intensity={light ? 0.65 : 0.95}
          color={light ? '#e4d5bc' : '#78c7d8'}
        />

        {/* 100% procedural studio reflections without external HDRI requests */}
        <Environment resolution={64} frames={1}>
          <Lightformer
            form="rect"
            intensity={light ? 1.8 : 2.4}
            color="#f6dfb0"
            position={[3, 2, 4]}
            scale={[5, 1.4, 1]}
          />
          <Lightformer
            form="rect"
            intensity={light ? 1.1 : 1.5}
            color={light ? '#ffffff' : '#78c7d8'}
            position={[-4, -1, 3]}
            scale={[4, 2, 1]}
          />
        </Environment>

        <TicketEmblem3D
          light={light}
          pointerRotation={pointerRotation}
          reducedMotion={reducedMotion}
          exiting={exiting}
          onReady={onSceneReady}
        />
      </Canvas>
    </div>
  );
}

export default SplashTicketScene;
