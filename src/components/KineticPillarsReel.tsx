import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, ArrowRight, ShieldCheck, Zap, Layers, Play, CheckCircle2 } from 'lucide-react';
import datingImg from '../assets/images/dating_content_concept_1790259081141.jpg';
import photoImg from '../assets/images/photo_retouching_showcase_1790259099400.jpg';
import gamingImg from '../assets/images/gaming_video_editing_1790259115379.jpg';
import studioImg from '../assets/images/hero_studio_workspace_1790259063079.jpg';

interface PillarReelItem {
  id: string;
  name: string;
  shortName: string;
  category: string;
  badge: string;
  tagline: string;
  description: string;
  metrics: string;
  turnaround: string;
  software: string[];
  deliverables: string[];
  image: string;
}

const PILLAR_ITEMS: PillarReelItem[] = [
  {
    id: 'content-suggestion',
    name: 'CONTENT SUGGESTION',
    shortName: 'CONTENT STRATEGY',
    category: 'Viral Creator Strategy',
    badge: 'VIRAL RETENTION',
    tagline: 'Dating Content Concepts & Viral Algorithmic Hook Architecture',
    description: 'Data-calibrated script formulas, dating psychographics, and high-velocity retention hooks designed for TikTok, Reels & YouTube Shorts.',
    metrics: '8.4M+ Viral Views Generated',
    turnaround: '24–48 Hours Fast-Track',
    software: ['Notion Strategy Suite', 'Script Intelligence AI', 'Retention Curve Labs'],
    deliverables: ['10 Tested Dating Script Frameworks', 'Curiosity Gap Formulations', '30-Day Growth Matrix'],
    image: datingImg,
  },
  {
    id: 'photo-editing',
    name: 'PHOTO EDITING',
    shortName: 'PHOTO RETOUCHING',
    category: 'Visual Branding & Retouching',
    badge: '16-BIT UNCOMPRESSED',
    tagline: 'Vogue-Standard Skin Frequency Separation & Micro-Texture Mastering',
    description: 'Surgical non-destructive frequency separation, tonal curve grading, luxury brand lookbooks, and high-fashion color correction.',
    metrics: '99.4% Color Accuracy Score',
    turnaround: '12–24 Hours Delivery',
    software: ['Adobe Photoshop CC', 'Capture One Pro', 'Hasselblad Phocus'],
    deliverables: ['Dermal Texture Preservation', 'Cinematic LUT Tone Balance', 'Layered PSD Masters'],
    image: photoImg,
  },
  {
    id: 'gaming-video-editing',
    name: 'GAMING VIDEO EDITING',
    shortName: 'GAMING MONTAGE',
    category: 'High-Retention Gaming Edits',
    badge: '4K 60FPS MASTER',
    tagline: 'Hyper-Paced Kill Montages, Velocity Ramps & 3D HUD Tracking',
    description: 'Beat-synced kinetic pacing, optical flow speed ramps, screen shake kinematics, 3D camera tracking, and sound-punched dynamic SFX.',
    metrics: '78% Avg Watch Duration',
    turnaround: '24–48 Hours Turnaround',
    software: ['DaVinci Resolve Studio', 'After Effects 2026', 'Boris FX Sapphire'],
    deliverables: ['Master 4K 60FPS Video', 'Custom 3D HUD Tracking', '3 Vertical Shorts Cutdowns'],
    image: gamingImg,
  },
  {
    id: '3d-animation',
    name: '3D ANIMATION & CGI',
    shortName: '3D MOTION LABS',
    category: 'Spatial Motion & 3D',
    badge: 'UNREAL / BLENDER',
    tagline: 'Photorealistic Product Renders, Particle Dynamics & VFX Compositing',
    description: 'Next-generation spatial asset visualization, photorealistic Ray-traced product spins, AR glass tracking, and cinematic broadcast title cards.',
    metrics: 'Octane / Cycles Ray-Traced',
    turnaround: '48–72 Hours Turnaround',
    software: ['Blender 4.2 LTS', 'Cinema 4D', 'Unreal Engine 5.5'],
    deliverables: ['Ray-Traced 3D Renders', 'Alpha Channel Transparent Passes', 'Physical Material Shaders'],
    image: studioImg,
  },
];

interface KineticPillarsReelProps {
  onSelectPillar?: (pillarId: string) => void;
  onExploreDetails?: (pillarId: string) => void;
}

export const KineticPillarsReel: React.FC<KineticPillarsReelProps> = ({
  onSelectPillar,
  onExploreDetails,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isGlitching, setIsGlitching] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  // 3D Canvas Wireframe Globe Animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let rotationY = 0;
    let rotationX = 0.2;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
    };

    resize();
    window.addEventListener('resize', resize);

    // Generate 3D sphere points (wireframe globe)
    const points: { x: number; y: number; z: number; origX: number; origY: number; origZ: number }[] = [];
    const radius = 130;
    const rings = 12;
    const pointsPerRing = 20;

    for (let i = 0; i < rings; i++) {
      const phi = (Math.PI / (rings + 1)) * (i + 1);
      for (let j = 0; j < pointsPerRing; j++) {
        const theta = (2 * Math.PI / pointsPerRing) * j;
        const x = radius * Math.sin(phi) * Math.cos(theta);
        const y = radius * Math.cos(phi);
        const z = radius * Math.sin(phi) * Math.sin(theta);
        points.push({ x, y, z, origX: x, origY: y, origZ: z });
      }
    }

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);

      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      rotationY += 0.008;

      // Project 3D sphere onto 2D canvas
      const cosY = Math.cos(rotationY);
      const sinY = Math.sin(rotationY);
      const cosX = Math.cos(rotationX);
      const sinX = Math.sin(rotationX);

      // Draw subtle orbital rings
      ctx.strokeStyle = 'rgba(13, 148, 136, 0.2)';
      ctx.lineWidth = 1;

      // Draw projected points and connecting lines
      const projected: { x: number; y: number; z: number }[] = [];

      for (let i = 0; i < points.length; i++) {
        const p = points[i];

        // Rotate Y
        let x1 = p.origX * cosY - p.origZ * sinY;
        let z1 = p.origZ * cosY + p.origX * sinY;

        // Rotate X
        let y2 = p.origY * cosX - z1 * sinX;
        let z2 = z1 * cosX + p.origY * sinX;

        // Perspective
        const fov = 350;
        const scale = fov / (fov + z2 + 200);
        const px = centerX + x1 * scale;
        const py = centerY + y2 * scale;

        projected.push({ x: px, y: py, z: z2 });

        // Draw particle
        const alpha = Math.max(0.1, (z2 + radius) / (2 * radius));
        ctx.fillStyle = z2 > 0 ? `rgba(20, 184, 166, ${alpha * 0.9})` : `rgba(255, 255, 255, ${alpha * 0.35})`;
        ctx.beginPath();
        ctx.arc(px, py, z2 > 0 ? 1.8 * scale : 1.2 * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw subtle connective wireframes for nearest neighbors
      ctx.strokeStyle = 'rgba(13, 148, 136, 0.12)';
      for (let i = 0; i < projected.length; i += 4) {
        if (projected[i].z > -20 && i + 1 < projected.length) {
          ctx.beginPath();
          ctx.moveTo(projected[i].x, projected[i].y);
          ctx.lineTo(projected[i + 1].x, projected[i + 1].y);
          ctx.stroke();
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Active pillar item
  const activePillar = PILLAR_ITEMS[activeIndex];

  // Mouse tilt for 3D glass card
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: x * 15, y: -y * 15 });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  // Trigger brief glitch effect
  const handlePillarChange = (index: number) => {
    if (index === activeIndex) return;
    setIsGlitching(true);
    setActiveIndex(index);
    setTimeout(() => {
      setIsGlitching(false);
    }, 280);
  };

  return (
    <div className="relative w-full rounded-3xl overflow-hidden border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0F172A]/90 backdrop-blur-xl shadow-xl transition-all my-8">
      
      {/* 3D Wireframe Globe Canvas Background */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none opacity-40 dark:opacity-60"
        style={{ filter: 'blur(0.5px)' }}
      />

      {/* Ambient Teal Glow Accents */}
      <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#0D9488]/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-[#0D9488]/15 blur-3xl pointer-events-none" />

      {/* Main Container */}
      <div className="relative z-10 p-6 sm:p-8 lg:p-10">
        
        {/* Header Ribbon */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-500 animate-pulse" />
            <span className="text-xs font-mono font-extrabold tracking-widest uppercase text-slate-800 dark:text-[#F8FAFC]">
              INTERACTIVE MOTION GRAPHICS REEL // 3D CANVAS MATRIX
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              ACTIVE PILLAR: [{String(activeIndex + 1).padStart(2, '0')} / 04]
            </span>
          </div>
        </div>

        {/* 2-Column Motion Layout: Left = Vertical Pillar Reel with Emerald/Teal Accent Tracking Lines; Right = 3D Glitch Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 mt-8 items-center">
          
          {/* LEFT: Kinetic Typography Pillar List with Sharp Teal Tracking Lines */}
          <div className="lg:col-span-6 space-y-3 relative">
            <div className="text-xs font-mono font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-2">
              SELECT SERVICE PILLAR // HOVER OR TAP
            </div>

            <div className="relative space-y-2">
              {PILLAR_ITEMS.map((pillar, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <div key={pillar.id} className="relative group">
                    {/* Top Sharp Emerald/Teal Tracking Line (Active State) */}
                    {isActive && (
                      <motion.div
                        layoutId="teal-tracking-top"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute -top-1 left-0 w-full h-[2px] bg-[#0D9488] shadow-[0_0_12px_rgba(20,184,166,0.8)] z-20 pointer-events-none"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => handlePillarChange(idx)}
                      onMouseEnter={() => handlePillarChange(idx)}
                      className={`w-full text-left p-4 sm:p-5 rounded-xl transition-all duration-200 cursor-pointer flex items-center justify-between relative z-10 ${
                        isActive
                          ? 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white shadow-md'
                          : 'bg-transparent hover:bg-slate-50 dark:hover:bg-white/5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <span className={`text-xs font-mono font-bold ${isActive ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'}`}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div>
                          <h3 className={`text-base sm:text-xl lg:text-2xl font-black tracking-tight uppercase leading-none ${
                            isActive ? 'text-[#0F172A] dark:text-white' : ''
                          }`}>
                            {pillar.name}
                          </h3>
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1">
                            {pillar.category}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isActive && (
                          <motion.span
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-teal-600 text-white tracking-wider uppercase shadow-xs"
                          >
                            ACTIVE
                          </motion.span>
                        )}
                        <ArrowRight className={`w-4 h-4 transition-transform ${isActive ? 'text-teal-600 dark:text-teal-400 translate-x-1' : 'text-slate-400 opacity-40'}`} />
                      </div>
                    </button>

                    {/* Bottom Sharp Emerald/Teal Tracking Line (Active State) */}
                    {isActive && (
                      <motion.div
                        layoutId="teal-tracking-bottom"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute -bottom-1 left-0 w-full h-[2px] bg-[#0D9488] shadow-[0_0_12px_rgba(20,184,166,0.8)] z-20 pointer-events-none"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Quick Metrics Strip */}
            <div className="pt-4 flex flex-wrap items-center gap-4 text-xs font-mono text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-white/10">
              <span className="flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                Zero Render Latency
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                100% Quality SLA
              </span>
            </div>
          </div>

          {/* RIGHT: Interactive 3D Shattered / Glitch Glass Preview Card */}
          <div className="lg:col-span-6">
            <div
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
              style={{
                perspective: 1000,
              }}
              className="relative w-full cursor-pointer"
            >
              <motion.div
                animate={{
                  rotateX: tilt.y,
                  rotateY: tilt.x,
                }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                className={`relative rounded-2xl overflow-hidden border border-white/20 dark:border-white/10 bg-white/90 dark:bg-[#12161E]/95 shadow-2xl backdrop-blur-xl p-6 sm:p-7 ${
                  isGlitching ? 'filter invert-10 hue-rotate-15' : ''
                }`}
              >
                {/* Glitch Scan Line Overlay */}
                {isGlitching && (
                  <div className="absolute inset-0 pointer-events-none z-30 bg-gradient-to-b from-transparent via-teal-500/20 to-transparent animate-pulse" />
                )}

                {/* Card Media Preview Header */}
                <div className="relative h-48 sm:h-56 rounded-xl overflow-hidden border border-white/10 mb-6 group">
                  <img
                    src={activePillar.image}
                    alt={activePillar.name}
                    className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-105 ${
                      isGlitching ? 'scale-105 contrast-125' : ''
                    }`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                  
                  {/* Badge & Turnaround Pill */}
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                    <span className="px-3 py-1 rounded-md text-[10px] font-mono font-bold tracking-wider bg-teal-600 text-white shadow-md uppercase">
                      {activePillar.badge}
                    </span>
                    <span className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-black/60 text-white/90 backdrop-blur-md border border-white/10">
                      {activePillar.turnaround}
                    </span>
                  </div>

                  {/* Title Overlay */}
                  <div className="absolute bottom-3 left-3 right-3">
                    <h4 className="text-white font-extrabold text-lg sm:text-xl drop-shadow-md">
                      {activePillar.shortName}
                    </h4>
                    <p className="text-xs font-mono text-white/80">
                      {activePillar.metrics}
                    </p>
                  </div>
                </div>

                {/* Contextual Service Details */}
                <div className="space-y-4">
                  <div>
                    <h5 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {activePillar.tagline}
                    </h5>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                      {activePillar.description}
                    </p>
                  </div>

                  {/* Verified Deliverables */}
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-white/10">
                    <div className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Verified Production Deliverables:
                    </div>
                    <div className="space-y-1.5">
                      {activePillar.deliverables.map((item, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Software Stack */}
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {activePillar.software.map((sw, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10"
                      >
                        {sw}
                      </span>
                    ))}
                  </div>

                  {/* Action Button */}
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPillar?.(activePillar.id);
                        onExploreDetails?.(activePillar.id);
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-teal-600/30 hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer group"
                    >
                      <span>Explore {activePillar.shortName} Specifications</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};
