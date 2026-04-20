"use client";

import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  Float,
  Environment,
  MeshDistortMaterial,
  OrbitControls,
  Sparkles,
} from "@react-three/drei";
import * as THREE from "three";

function Brick({
  position,
  rotation,
  scale = 1,
  color = "#f25c05",
  speed = 1,
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  color?: string;
  speed?: number;
}) {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.getElapsedTime();
    meshRef.current.rotation.x = (rotation?.[0] ?? 0) + Math.sin(t * 0.4 * speed) * 0.15;
    meshRef.current.rotation.y = (rotation?.[1] ?? 0) + t * 0.25 * speed;
    meshRef.current.position.y =
      position[1] + Math.sin(t * 0.9 * speed + position[0]) * 0.2;
  });

  return (
    <mesh
      ref={meshRef}
      position={position}
      rotation={rotation}
      scale={scale}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[1.8, 0.9, 0.9]} />
      <meshStandardMaterial
        color={color}
        metalness={0.45}
        roughness={0.25}
        emissive={color}
        emissiveIntensity={0.18}
      />
    </mesh>
  );
}

function GlowOrb() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.getElapsedTime();
    ref.current.position.x = Math.sin(t * 0.3) * 0.4;
    ref.current.position.z = Math.cos(t * 0.3) * 0.4;
  });
  return (
    <mesh ref={ref} position={[0, 0, 0]}>
      <sphereGeometry args={[1.1, 64, 64]} />
      <MeshDistortMaterial
        color="#ff7a1f"
        emissive="#f25c05"
        emissiveIntensity={0.8}
        roughness={0.1}
        metalness={0.2}
        distort={0.35}
        speed={2}
      />
    </mesh>
  );
}

function BrickCluster() {
  const bricks = useMemo(
    () => [
      { position: [-3.2, 1.1, -0.5], color: "#ff9b47", speed: 0.8, scale: 0.9 },
      { position: [3.0, 0.6, -1.0], color: "#f25c05", speed: 1.1, scale: 1.0 },
      { position: [-2.4, -1.4, 0.6], color: "#ff7a1f", speed: 1.3, scale: 0.8 },
      { position: [2.6, -1.6, 0.8], color: "#c73e04", speed: 0.9, scale: 1.1 },
      { position: [0.0, 2.4, -1.4], color: "#ffb070", speed: 1.0, scale: 0.85 },
      { position: [0.2, -2.6, -0.2], color: "#ff7a1f", speed: 1.2, scale: 0.95 },
      { position: [-4.0, -0.2, -1.8], color: "#f25c05", speed: 0.7, scale: 0.75 },
      { position: [4.0, 2.0, -1.6], color: "#ff9b47", speed: 1.05, scale: 0.8 },
    ],
    []
  );

  return (
    <>
      {bricks.map((b, i) => (
        <Float
          key={i}
          speed={1.4}
          rotationIntensity={0.6}
          floatIntensity={1.2}
        >
          <Brick
            position={b.position as [number, number, number]}
            color={b.color}
            speed={b.speed}
            scale={b.scale}
            rotation={[i * 0.3, i * 0.2, i * 0.15]}
          />
        </Float>
      ))}
    </>
  );
}

export function BrickScene() {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0, 8], fov: 50 }}
      gl={{ antialias: true, alpha: true }}
    >
      <color attach="background" args={["#00000000"]} />
      <ambientLight intensity={0.4} />
      <directionalLight position={[5, 6, 5]} intensity={1.2} color="#ffb070" />
      <pointLight position={[-5, -3, -2]} intensity={1.4} color="#f25c05" />
      <pointLight position={[0, 0, 3]} intensity={0.9} color="#ff9b47" />

      <Suspense fallback={null}>
        <Float speed={1.6} rotationIntensity={0.5} floatIntensity={1.4}>
          <GlowOrb />
        </Float>
        <BrickCluster />
        <Sparkles
          count={80}
          size={3}
          scale={[10, 10, 8]}
          speed={0.4}
          color="#ffb070"
        />
        <Environment preset="sunset" />
      </Suspense>

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        autoRotate
        autoRotateSpeed={0.6}
        minPolarAngle={Math.PI / 2.4}
        maxPolarAngle={Math.PI / 1.8}
      />
    </Canvas>
  );
}
