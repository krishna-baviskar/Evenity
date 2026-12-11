import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import type { FocalGeometryConfig } from '../venue-engine.ts';

function drawProceduralCinemaFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsed: number,
  eventTitle: string,
  venueType: string,
) {
  // 16-second seamless loop:
  // 0..6s: Storm approaching jagged mountain ridge + lightning flashes
  // 6..11.5s: Storm parts into warm golden & electric-violet sunset
  // 11.5..16s: Horizon glow + Evenity feature presentation title reveal
  const cycle = elapsed % 16;
  const sunsetBlend = THREE.MathUtils.clamp((cycle - 5.2) / 4.2, 0, 1);
  const titleBlend =
    cycle > 10.6
      ? THREE.MathUtils.clamp((cycle - 10.6) / 1.4, 0, 1) *
        THREE.MathUtils.clamp((15.8 - cycle) / 1.1, 0, 1)
      : 0;

  // Lightning pulse during storm phase
  const flashA = Math.exp(-Math.pow((cycle - 2.1) * 9, 2));
  const flashB = Math.exp(-Math.pow((cycle - 4.35) * 11, 2));
  const lightning = (flashA + flashB) * (1 - sunsetBlend);

  const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.78);
  if (venueType === 'conference') {
    skyGrad.addColorStop(0, '#090914');
    skyGrad.addColorStop(0.55, '#171430');
    skyGrad.addColorStop(1, '#231c44');
  } else {
    const topR = Math.round(
      THREE.MathUtils.lerp(11, 26, sunsetBlend) + lightning * 95,
    );
    const topG = Math.round(
      THREE.MathUtils.lerp(13, 15, sunsetBlend) + lightning * 105,
    );
    const topB = Math.round(
      THREE.MathUtils.lerp(28, 48, sunsetBlend) + lightning * 140,
    );
    const midR = Math.round(
      THREE.MathUtils.lerp(28, 138, sunsetBlend) + lightning * 110,
    );
    const midG = Math.round(
      THREE.MathUtils.lerp(24, 58, sunsetBlend) + lightning * 115,
    );
    const midB = Math.round(
      THREE.MathUtils.lerp(56, 146, sunsetBlend) + lightning * 130,
    );
    const lowR = Math.round(THREE.MathUtils.lerp(42, 245, sunsetBlend));
    const lowG = Math.round(THREE.MathUtils.lerp(46, 154, sunsetBlend));
    const lowB = Math.round(THREE.MathUtils.lerp(78, 72, sunsetBlend));

    skyGrad.addColorStop(0, `rgb(${topR}, ${topG}, ${topB})`);
    skyGrad.addColorStop(0.52, `rgb(${midR}, ${midG}, ${midB})`);
    skyGrad.addColorStop(1, `rgb(${lowR}, ${lowG}, ${lowB})`);
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  if (venueType === 'conference') {
    // Clean architectural keynote presentation display
    ctx.strokeStyle = 'rgba(198, 166, 255, 0.22)';
    ctx.lineWidth = 2;
    for (let x = 64; x < width; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 36);
      ctx.lineTo(x, height - 36);
      ctx.stroke();
    }
    ctx.fillStyle = '#C6A6FF';
    ctx.font = '600 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('EVENITY KEYNOTE STAGE · LIVE TELEMETRY', 68, 78);

    ctx.fillStyle = '#F5F5F7';
    ctx.font = '700 50px sans-serif';
    ctx.fillText(eventTitle.slice(0, 32), 68, 154);

    // Animated keynote metric bars
    const metrics = [
      { label: 'Spatial Fidelity', base: 0.88 },
      { label: 'Acoustic Clarity', base: 0.81 },
      { label: 'Delegate Sightline', base: 0.93 },
    ];
    metrics.forEach((metric, idx) => {
      const y = 215 + idx * 54;
      const wave = 0.04 * Math.sin(elapsed * 1.4 + idx);
      const barWidth = (width - 360) * (metric.base + wave);
      ctx.fillStyle = '#BEB6CA';
      ctx.font = '500 20px sans-serif';
      ctx.fillText(metric.label, 68, y + 18);
      ctx.fillStyle = 'rgba(124, 58, 237, 0.28)';
      ctx.fillRect(265, y, width - 340, 22);
      ctx.fillStyle = idx === 1 ? '#22D3EE' : '#7C3AED';
      ctx.fillRect(265, y, barWidth, 22);
    });
    return;
  }

  // Sun / celestial orb emerging at sunset
  if (sunsetBlend > 0.05) {
    const sunY = THREE.MathUtils.lerp(
      height * 0.66,
      height * 0.46,
      sunsetBlend,
    );
    const sunGrad = ctx.createRadialGradient(
      width * 0.5,
      sunY,
      8,
      width * 0.5,
      sunY,
      150,
    );
    sunGrad.addColorStop(0, `rgba(255, 234, 185, ${0.9 * sunsetBlend})`);
    sunGrad.addColorStop(0.4, `rgba(245, 158, 11, ${0.48 * sunsetBlend})`);
    sunGrad.addColorStop(1, 'rgba(124, 58, 237, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(width * 0.5, sunY, 150, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting storm cloud bands
  const cloudDrift = (elapsed * 18) % width;
  ctx.fillStyle = `rgba(18, 16, 32, ${0.58 * (1 - sunsetBlend * 0.55)})`;
  for (let i = -1; i < 4; i += 1) {
    const cx = i * 280 + cloudDrift * 0.4;
    ctx.beginPath();
    ctx.ellipse(cx, height * 0.23, 190, 44, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lightning bolt silhouette during storm peak
  if (lightning > 0.25) {
    ctx.strokeStyle = `rgba(235, 245, 255, ${Math.min(1, lightning)})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    const boltX = flashA > flashB ? width * 0.36 : width * 0.64;
    ctx.moveTo(boltX, height * 0.12);
    ctx.lineTo(boltX - 18, height * 0.28);
    ctx.lineTo(boltX + 10, height * 0.34);
    ctx.lineTo(boltX - 24, height * 0.56);
    ctx.stroke();
  }

  // Distant mountain range (revealed by lightning & sunset)
  ctx.fillStyle =
    lightning > 0.2 ? '#3B365E' : sunsetBlend > 0.4 ? '#2B1B42' : '#151326';
  ctx.beginPath();
  ctx.moveTo(0, height);
  const distantPeaks = [
    [0, 0.68],
    [0.14, 0.52],
    [0.27, 0.61],
    [0.42, 0.45],
    [0.57, 0.58],
    [0.72, 0.47],
    [0.86, 0.59],
    [1, 0.51],
  ] as const;
  for (const [px, py] of distantPeaks) {
    ctx.lineTo(px * width, py * height);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  // Foreground obsidian mountain ridge
  ctx.fillStyle = '#0B0A14';
  ctx.beginPath();
  ctx.moveTo(0, height);
  const nearPeaks = [
    [0, 0.79],
    [0.18, 0.64],
    [0.33, 0.74],
    [0.5, 0.59],
    [0.68, 0.73],
    [0.84, 0.63],
    [1, 0.76],
  ] as const;
  for (const [px, py] of nearPeaks) {
    ctx.lineTo(px * width, py * height);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  // Cinematic feature presentation title overlay
  if (titleBlend > 0.02) {
    ctx.save();
    ctx.globalAlpha = titleBlend;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#C6A6FF';
    ctx.font = '600 20px sans-serif';
    ctx.fillText(
      'EVENITY ORIGINAL PRESENTATION · GO BEYOND. GO LIVE.',
      width * 0.5,
      height * 0.34,
    );
    ctx.fillStyle = '#F5F5F7';
    ctx.font = '700 54px sans-serif';
    ctx.fillText(eventTitle.slice(0, 28), width * 0.5, height * 0.48);
    ctx.restore();
  }
}

export function ScreenDisplay({
  focal,
  title,
  venueType,
  animate,
}: {
  focal: FocalGeometryConfig;
  title: string;
  venueType: string;
  animate: boolean;
}) {
  const frameAccumulator = useRef(0);

  const canvasBundle = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 440;
    const context = canvas.getContext('2d');
    if (context) {
      drawProceduralCinemaFrame(context, 1024, 440, 8.2, title, venueType);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return { canvas, context, texture };
  }, [title, venueType]);

  useEffect(() => {
    return () => {
      canvasBundle?.texture.dispose();
    };
  }, [canvasBundle]);

  useFrame((state, delta) => {
    if (!animate || !canvasBundle?.context) return;
    frameAccumulator.current += delta;
    if (frameAccumulator.current < 1 / 24) return;
    frameAccumulator.current = 0;
    drawProceduralCinemaFrame(
      canvasBundle.context,
      canvasBundle.canvas.width,
      canvasBundle.canvas.height,
      state.clock.elapsedTime,
      title,
      venueType,
    );
    canvasBundle.texture.needsUpdate = true;
  });

  const geometry = useMemo(() => {
    const segmentsX = 36;
    const geo = new THREE.PlaneGeometry(
      focal.width,
      focal.height,
      segmentsX,
      1,
    );
    const curvature = focal.curvature ?? 0.18;
    if (curvature > 0) {
      const pos = geo.attributes.position;
      if (pos) {
        const halfW = focal.width * 0.5;
        for (let i = 0; i < pos.count; i += 1) {
          const x = pos.getX(i);
          const normalized = x / halfW;
          // Concave curve embracing the audience (+Z toward audience at edges)
          const curveZ =
            Math.pow(normalized, 2) * focal.width * curvature * 0.38;
          pos.setZ(i, curveZ);
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
      }
    }
    return geo;
  }, [focal.curvature, focal.height, focal.width]);

  useEffect(() => {
    return () => geometry.dispose();
  }, [geometry]);

  return (
    <group position={focal.position} name="venue-screen">
      {/* Brushed titanium screen frame */}
      <mesh position={[0, 0, -0.14]}>
        <boxGeometry args={[focal.width + 0.5, focal.height + 0.45, 0.22]} />
        <meshStandardMaterial
          color="#1D1F2A"
          roughness={0.38}
          metalness={0.82}
        />
      </mesh>

      {/* Curved active LED surface */}
      <mesh geometry={geometry}>
        <meshStandardMaterial
          map={canvasBundle?.texture ?? null}
          emissiveMap={canvasBundle?.texture ?? null}
          emissive="#FFFFFF"
          emissiveIntensity={1.08}
          roughness={0.26}
          metalness={0.08}
        />
      </mesh>

      {/* Subtle screen under-stage deck & ambient Violet apron strip */}
      <mesh position={[0, -focal.height * 0.5 - 0.35, 1.1]}>
        <boxGeometry args={[focal.width * 0.92, 0.36, 2.3]} />
        <meshStandardMaterial color="#11101B" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[0, -focal.height * 0.5 - 0.16, 2.24]}>
        <boxGeometry args={[focal.width * 0.88, 0.05, 0.08]} />
        <meshStandardMaterial
          color="#7C3AED"
          emissive="#7C3AED"
          emissiveIntensity={1.4}
        />
      </mesh>
    </group>
  );
}
