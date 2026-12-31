import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useLoader } from '@react-three/fiber';
import { TextureLoader, Vector3 } from 'three';
import { type Camera, project, sunAt, rad, clamp } from './model';
import { atmosphere, surface, vertex } from './shaders';
import textureURL from './assets/khepri.jpg';

interface Props {
  view: Camera;
  time: number;
  grid: boolean;
}
function World({ view, time, grid }: Props) {
  const terrain = useLoader(TextureLoader, textureURL);
  const uniforms = useMemo(() => {
    const { x, y, z } = project(sunAt(time), view);
    return {
      terrain: { value: terrain },
      grid: { value: grid ? 1 : 0 },
      sun: { value: new Vector3(x, y, z) },
    };
  }, [time, view, grid, terrain]);
  return (
    <>
      <mesh rotation={[view.lat * rad, -view.lon * rad, 0]}>
        <sphereGeometry args={[1, 192, 128]} />
        <shaderMaterial uniforms={uniforms} vertexShader={vertex} fragmentShader={surface} />
      </mesh>
      <mesh>
        <planeGeometry args={[2.6, 2.6]} />
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={vertex}
          fragmentShader={atmosphere}
          transparent
          depthWrite={false}
        />
      </mesh>
    </>
  );
}

// Keep the globe operable in environments where GPU acceleration is disabled.
function SoftwarePlanet({ view, time, grid }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [source, setSource] = useState<ImageData>();
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const buffer = document.createElement('canvas');
      buffer.width = img.width;
      buffer.height = img.height;
      const ctx = buffer.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      setSource(ctx.getImageData(0, 0, img.width, img.height));
    };
    img.src = textureURL;
    return () => {
      img.onload = null;
    };
  }, []);
  useEffect(() => {
    if (!source || !canvas.current) return;
    const ctx = canvas.current.getContext('2d')!;
    const size = canvas.current.width;
    const image = ctx.createImageData(size, size);
    const sun = project(sunAt(time), view),
      c = Math.cos(view.lat * rad),
      s = Math.sin(view.lat * rad);
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const x = (2 * i + 1) / size - 1,
          y = 1 - (2 * j + 1) / size;
        if (x * x + y * y > 1) continue;
        const z = Math.sqrt(1 - x * x - y * y);
        const u = (Math.atan2(x, z * c - y * s) / (Math.PI * 2) + view.lon / 360 + 1.5) % 1;
        const v = 0.5 - Math.asin(clamp(y * c + z * s, -1, 1)) / Math.PI;
        const k =
          (Math.floor(u * source.width) +
            Math.min(source.height - 1, Math.floor(v * source.height)) * source.width) *
          4;
        const n = 4 * (j * size + i);
        const brightness = clamp(0.36 + 0.95 * (sun.x * x + sun.y * y + sun.z * z), 0.085, 1.15);
        const line =
          grid &&
          (Math.abs(u * 24 - Math.round(u * 24)) < 0.008 ||
            Math.abs(v * 12 - Math.round(v * 12)) < 0.008);
        for (let ch = 0; ch < 3; ch++)
          image.data[n + ch] = source.data[k + ch] * brightness + (line ? 45 : 0);
        image.data[n + 3] = 255;
      }
    ctx.putImageData(image, 0, 0);
  }, [source, view, time, grid]);
  return <canvas width="512" height="512" ref={canvas} className="software" />;
}

class SafeCanvas extends Component<{ children: ReactNode; fallback: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function Planet(props: Props) {
  const [gpu] = useState(() => Boolean(document.createElement('canvas').getContext('webgl2')));
  const backup = <SoftwarePlanet {...props} />;
  if (!gpu) return backup;
  return (
    <SafeCanvas fallback={backup}>
      <div className="renderer">
        <Canvas
          orthographic
          resize={{ offsetSize: true }}
          frameloop="demand"
          dpr={[1.35, 1.75]}
          gl={{ alpha: true, antialias: true }}
          camera={{
            position: [0, 0, 4],
            left: -1.3,
            right: 1.3,
            bottom: -1.3,
            top: 1.3,
            near: 0.1,
            far: 10,
          }}
        >
          <Suspense fallback={null}>
            <World {...props} />
          </Suspense>
        </Canvas>
      </div>
    </SafeCanvas>
  );
}
