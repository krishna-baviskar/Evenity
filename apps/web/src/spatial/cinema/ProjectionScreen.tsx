import { useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as T from 'three';

import type { FocalGeometryConfig } from '../venue-engine.ts';

const filmVertex = `varying vec2 filmUv;
void main() {
  filmUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;
const projection = `uniform sampler2D matte;
uniform sampler2D night;
uniform float time;
varying vec2 filmUv;
vec3 frameAt(vec2 uv) {
  float cycle = mod(time, 38.);
  float dissolve = smoothstep(13., 19., cycle) * (1. - smoothstep(32., 38., cycle));
  vec3 fog = texture2D(night, uv).rgb;
  fog = mix(fog, vec3(dot(fog, vec3(.21, .72, .07))), .17) * vec3(.78, .88, .96);
  return mix(fog, texture2D(matte, uv).rgb, dissolve);
}`;

function arc(
  width: number,
  height: number,
  sag: number,
  yOffset = 0,
  zOffset = 0,
) {
  const mesh = new T.PlaneGeometry(width, height, 72, 1);
  const points = mesh.attributes.position!;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i) / (width * 0.5);
    points.setXYZ(
      i,
      points.getX(i),
      points.getY(i) + yOffset,
      sag * x * x + zOffset,
    );
  }
  mesh.computeVertexNormals();
  return mesh;
}

export function ProjectionScreen({
  venueType,
  focal,
  still,
}: {
  venueType: string;
  focal: FocalGeometryConfig;
  still: boolean;
}) {
  const image =
    venueType === 'concert' || venueType === 'conference'
      ? '/programme/' + venueType + '.jpg'
      : undefined;
  const [artwork, night] = useTexture([
    image ?? '/cinema/tidal-crossing.webp',
    image ?? '/cinema/fog-crossing.webp',
  ]) as [T.Texture, T.Texture];
  artwork.colorSpace = T.SRGBColorSpace;
  night.colorSpace = T.SRGBColorSpace;
  const { width, height } = focal;
  const parts = useMemo(() => {
    const sag = width * (focal.curvature ?? 0.18) * 0.29;
    return {
      image: arc(width, height, sag),
      frame: arc(width + 0.46, height + 0.45, sag, 0, -0.07),
      top: arc(width + 0.12, 0.044, sag, height / 2 + 0.1),
      base: arc(width + 0.12, 0.035, sag, -height / 2 - 0.12),
    };
  }, [width, height, focal.curvature]);
  useEffect(
    () => () => Object.values(parts).forEach((g) => g.dispose()),
    [parts],
  );
  const uniforms = useMemo(
    () => ({
      matte: { value: artwork },
      night: { value: night },
      time: { value: 0 },
    }),
    [artwork, night],
  );
  useFrame((_, delta) => {
    if (!still) uniforms.time.value += Math.min(delta, 0.08);
  });
  return (
    <group position={focal.position}>
      <mesh geometry={parts.frame}>
        <meshStandardMaterial
          color="#15191d"
          metalness={0.46}
          roughness={0.44}
        />
      </mesh>
      <mesh geometry={parts.image}>
        <shaderMaterial
          uniforms={uniforms}
          toneMapped={false}
          vertexShader={filmVertex}
          fragmentShader={`${projection}
        void main(){vec2 uv=filmUv*.986+.007;
        float water=1.-smoothstep(.16,.39,uv.y);
        uv.y+=water*.00145*sin(uv.x*39.+uv.y*87.+time*.85);
        uv.x+=.0018*sin(time*.12);
        vec3 film=frameAt(uv);
        film*=1.-.075*pow(length(filmUv-.5),2.);
        float haze=.5+.5*sin(uv.x*5.-time*.19+sin(uv.y*17.));
        film+=vec3(.02,.013,.009)*haze*exp(-abs(uv.y-.46)*14.);
        gl_FragColor=vec4(film,1.);
        #include <colorspace_fragment>
        }`}
        />
      </mesh>
      <mesh
        position={[0, 0.405 - focal.position[1], 0.8]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[width, 2.15]} />
        <shaderMaterial
          uniforms={uniforms}
          transparent
          depthWrite={false}
          toneMapped={false}
          blending={T.AdditiveBlending}
          vertexShader={filmVertex}
          fragmentShader={`${projection}
          void main() {
            float x = filmUv.x * .78 + .11;
            vec3 bounce = (frameAt(vec2(x-.08,.24)) + frameAt(vec2(x,.3)) + frameAt(vec2(x+.08,.36))) / 3.;
            float falloff = sin(3.14159 * filmUv.x) * smoothstep(0., .9, filmUv.y);
            gl_FragColor = vec4(bounce, .23 * falloff);
            #include <colorspace_fragment>
          }`}
        />
      </mesh>
      <mesh geometry={parts.top}>
        <meshBasicMaterial color="#d7d9cc" toneMapped={false} />
      </mesh>
      <mesh geometry={parts.base}>
        <meshBasicMaterial color="#a7c8d1" toneMapped={false} />
      </mesh>
    </group>
  );
}
