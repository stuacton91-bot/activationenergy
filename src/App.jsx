import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, RotateCcw, Activity, Flame, Maximize, Layers, Zap, AlertTriangle, LineChart, X, Mountain, Info } from 'lucide-react';

const CANV_W = 1000;
const CANV_H = 600;
const GRAPH_W = 600;
const GRAPH_H = 300;
const MAX_FRAMES = 1800;
const TOTAL_B = 64;
const ACTIVATION_SPEED = 4.0;

export default function App() {
  const canvasRef = useRef(null);
  const graphRef = useRef(null);
  const requestRef = useRef();

  // React State for UI
  const [isRunning, setIsRunning] = useState(false);
  const [activeTab, setActiveTab] = useState(null); // null (hidden), 'graph', or 'profile'
  const [temp, setTemp] = useState(20);
  const [conc, setConc] = useState(50);
  const [sa, setSa] = useState('lumps');

  const [stats, setStats] = useState({
    products: 0,
    successRate: 0,
    time: 0,
    avgEnergy: 0,
    bounces: 0
  });

  const engine = useRef({
    A: [], // Moving Reactant (Blue)
    B: [], // Solid Reactant (Yellow)
    Products: [], // (Green)
    Flashes: [], // Visual effects
    history: [],
    prevHistory: [],
    frame: 0,
    totalCollisions: 0,
    successfulCollisions: 0,
    temp: 20,
    conc: 50,
    sa: 'lumps'
  });

  const initSim = useCallback(() => {
    const s = engine.current;

    if (s.history.length > 0) {
      s.prevHistory = [...s.history];
    }

    s.A = [];
    s.B = [];
    s.Products = [];
    s.Flashes = [];
    s.history = [];
    s.frame = 0;
    s.totalCollisions = 0;
    s.successfulCollisions = 0;

    const bRadius = 12;
    const bDiameter = bRadius * 2;

    const buildSolid = (rows, cols, offsetX = 0, offsetY = 0) => {
      const startX = CANV_W / 2 + offsetX - (cols * bDiameter) / 2 + bRadius;
      const startY = CANV_H / 2 + offsetY - (rows * bDiameter) / 2 + bRadius;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          s.B.push({ x: startX + i * bDiameter, y: startY + j * bDiameter, r: bRadius });
        }
      }
    };

    if (s.sa === 'solid') {
      buildSolid(8, 8);
    } else if (s.sa === 'lumps') {
      buildSolid(4, 4, -180, -100);
      buildSolid(4, 4, 180, -100);
      buildSolid(4, 4, -180, 100);
      buildSolid(4, 4, 180, 100);
    } else if (s.sa === 'powder') {
      for (let i = 0; i < 64; i++) {
        s.B.push({
          x: 60 + Math.random() * (CANV_W - 120),
          y: 60 + Math.random() * (CANV_H - 120),
          r: bRadius
        });
      }
    }

    const numA = Math.floor((s.conc / 100) * 250);
    const baseSpeed = 1.5 + (s.temp / 100) * 4.5;

    for (let i = 0; i < numA; i++) {
      const angle = Math.random() * Math.PI * 2;
      const randomFactor = 0.5 + Math.random() * 1.0;
      const speed = baseSpeed * randomFactor;

      const edge = Math.floor(Math.random() * 4);
      let px, py;
      if (edge === 0) { px = Math.random() * CANV_W; py = 15; }
      else if (edge === 1) { px = Math.random() * CANV_W; py = CANV_H - 15; }
      else if (edge === 2) { px = 15; py = Math.random() * CANV_H; }
      else { px = CANV_W - 15; py = Math.random() * CANV_H; }

      s.A.push({
        x: px, y: py,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 5,
        speed: speed,
        randomFactor: randomFactor,
        trail: []
      });
    }

    drawSim();
    drawGraph();
    updateUIStats();
  }, []);

  const updatePhysics = () => {
    const s = engine.current;
    if (s.frame >= MAX_FRAMES || s.B.length === 0) {
      if (isRunning) setIsRunning(false);
      return;
    }

    s.frame++;

    s.A.forEach(a => {
      a.trail.unshift({x: a.x, y: a.y});
      if(a.trail.length > 8) a.trail.pop();

      a.x += a.vx;
      a.y += a.vy;
      if (a.x < a.r) { a.x = a.r; a.vx *= -1; }
      if (a.x > CANV_W - a.r) { a.x = CANV_W - a.r; a.vx *= -1; }
      if (a.y < a.r) { a.y = a.r; a.vy *= -1; }
      if (a.y > CANV_H - a.r) { a.y = CANV_H - a.r; a.vy *= -1; }
    });

    s.Products.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < p.r) { p.x = p.r; p.vx *= -1; }
      if (p.x > CANV_W - p.r) { p.x = CANV_W - p.r; p.vx *= -1; }
      if (p.y < p.r) { p.y = p.r; p.vy *= -1; }
      if (p.y > CANV_H - p.r) { p.y = CANV_H - p.r; p.vy *= -1; }
    });

    for (let i = s.A.length - 1; i >= 0; i--) {
      let a = s.A[i];
      for (let j = s.B.length - 1; j >= 0; j--) {
        let b = s.B[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let dist = Math.hypot(dx, dy);

        if (dist === 0) { dx = 0.001; dist = 0.001; }

        if (dist < a.r + b.r) {
          s.totalCollisions++;

          if (a.speed >= ACTIVATION_SPEED) {
            s.successfulCollisions++;
            s.B.splice(j, 1);
            s.A.splice(i, 1);

            s.Products.push({
              x: b.x, y: b.y,
              vx: a.vx * 0.3,
              vy: a.vy * 0.3,
              r: 7
            });

            for(let k=0; k<8; k++) {
              const angle = Math.random() * Math.PI * 2;
              const speed = 1 + Math.random() * 2;
              s.Flashes.push({
                x: b.x, y: b.y,
                vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                r: 2 + Math.random()*3, alpha: 1, color: '#4ade80', life: 30
              });
            }
            break;
          } else {
            let nx = dx / dist;
            let ny = dy / dist;
            let dot = a.vx * nx + a.vy * ny;
            a.vx = a.vx - 2 * dot * nx;
            a.vy = a.vy - 2 * dot * ny;
            a.x = b.x + nx * (a.r + b.r + 0.1);
            a.y = b.y + ny * (a.r + b.r + 0.1);

            s.Flashes.push({ x: b.x + nx*a.r, y: b.y + ny*a.r, vx:0, vy:0, r: 3, alpha: 0.8, color: '#ef4444', life: 15 });
            break;
          }
        }
      }
    }

    if (s.frame % 5 === 0) {
      s.history.push({ time: s.frame, products: s.Products.length });
      updateUIStats();
    }
  };

  const updateUIStats = () => {
    const s = engine.current;
    let totalSpeed = 0;
    s.A.forEach(a => totalSpeed += a.speed);
    const avgE = s.A.length > 0 ? (totalSpeed / s.A.length) : 0;

    setStats({
      products: s.Products.length,
      successRate: s.totalCollisions > 0 ? ((s.successfulCollisions / s.totalCollisions) * 100).toFixed(1) : 0,
      time: Math.floor(s.frame / 60),
      avgEnergy: avgE,
      bounces: s.totalCollisions - s.successfulCollisions
    });
  };

  const drawSim = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const s = engine.current;

    const bgGradient = ctx.createLinearGradient(0, 0, 0, CANV_H);
    bgGradient.addColorStop(0, '#0f172a');
    bgGradient.addColorStop(1, '#1e293b');
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, CANV_W, CANV_H);

    const drawGlowingParticle = (x, y, r, color1, color2) => {
      const gradient = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
      gradient.addColorStop(0, color1);
      gradient.addColorStop(1, color2);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowColor = color1;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    };

    s.B.forEach(b => {
      drawGlowingParticle(b.x, b.y, b.r, '#fde047', '#ca8a04');
    });

    s.A.forEach(a => {
      const isHot = a.speed >= ACTIVATION_SPEED;
      const color1 = isHot ? '#f8fafc' : '#60a5fa';
      const color2 = isHot ? '#fca5a5' : '#2563eb';

      a.trail.forEach((pos, index) => {
        const alpha = 1 - (index / a.trail.length);
        ctx.fillStyle = isHot ? `rgba(248, 250, 252, ${alpha*0.3})` : `rgba(96, 165, 250, ${alpha*0.3})`;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, a.r * (1 - index/a.trail.length*0.5), 0, Math.PI * 2);
        ctx.fill();
      });

      drawGlowingParticle(a.x, a.y, a.r, color1, color2);
    });

    s.Products.forEach(p => {
      drawGlowingParticle(p.x, p.y, p.r, '#4ade80', '#16a34a');
    });

    for (let i = s.Flashes.length - 1; i >= 0; i--) {
      let f = s.Flashes[i];
      f.x += f.vx; f.y += f.vy;
      f.life--;
      f.alpha = f.life / 30;

      ctx.fillStyle = f.color === '#4ade80' ? `rgba(74, 222, 128, ${f.alpha})` : `rgba(239, 68, 68, ${f.alpha})`;
      ctx.shadowColor = f.color;
      ctx.shadowBlur = 15 * f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      if (f.life <= 0) s.Flashes.splice(i, 1);
    }
  };

  const drawGraph = () => {
    const canvas = graphRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const s = engine.current;

    ctx.clearRect(0, 0, GRAPH_W, GRAPH_H);

    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, 20); ctx.lineTo(60, GRAPH_H - 40);
    ctx.lineTo(GRAPH_W - 20, GRAPH_H - 40);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px Inter, sans-serif';
    ctx.fillText('Products', 10, 15);
    ctx.fillText('Time', GRAPH_W - 40, GRAPH_H - 20);
    ctx.fillText('0', 45, GRAPH_H - 40);
    ctx.fillText(TOTAL_B.toString(), 35, 25);

    const plotLine = (data, color, width, dash = []) => {
      if (data.length === 0) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.beginPath();
      data.forEach((d, i) => {
        let x = 60 + (d.time / MAX_FRAMES) * (GRAPH_W - 80);
        let y = (GRAPH_H - 40) - (d.products / TOTAL_B) * (GRAPH_H - 60);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    };

    plotLine(s.prevHistory, '#475569', 2, [6, 6]);
    plotLine(s.history, '#22c55e', 4);
  };

  const animate = useCallback((time) => {
    updatePhysics();
    drawSim();
    if (activeTab === 'graph') drawGraph();
    if (isRunning) {
      requestRef.current = requestAnimationFrame(animate);
    }
  }, [isRunning, activeTab]);

  useEffect(() => {
    if (isRunning) {
      requestRef.current = requestAnimationFrame(animate);
    }
    return () => cancelAnimationFrame(requestRef.current);
  }, [isRunning, animate]);

  useEffect(() => {
    initSim();
    requestAnimationFrame(drawGraph);
  }, [initSim]);

  const handleTempChange = (e) => {
    const val = parseInt(e.target.value);
    setTemp(val);
    engine.current.temp = val;

    const newBaseSpeed = 1.5 + (val / 100) * 4.5;
    engine.current.A.forEach(a => {
      a.speed = newBaseSpeed * a.randomFactor;
      const angle = Math.atan2(a.vy, a.vx);
      a.vx = Math.cos(angle) * a.speed;
      a.vy = Math.sin(angle) * a.speed;
    });
    updateUIStats();
    if(!isRunning) drawSim();
  };

  const injectSpark = () => {
    setTemp(85);
    engine.current.temp = 85;
    engine.current.A.forEach(a => {
      const boostedSpeed = ACTIVATION_SPEED + (Math.random() * 2.0);
      a.speed = boostedSpeed;
      const angle = Math.atan2(a.vy, a.vx);
      a.vx = Math.cos(angle) * boostedSpeed;
      a.vy = Math.sin(angle) * boostedSpeed;
    });
    if (!isRunning) setIsRunning(true);
    updateUIStats();
  };

  const handleConcChange = (e) => {
    const val = parseInt(e.target.value);
    setConc(val);
    engine.current.conc = val;
    setIsRunning(false);
    initSim();
  };

  const handleSaChange = (val) => {
    setSa(val);
    engine.current.sa = val;
    setIsRunning(false);
    initSim();
  };

  // Calculations for UI Bars and Reaction Profile
  const isAboveEa = stats.avgEnergy >= ACTIVATION_SPEED;
  const energyPercent = Math.min((stats.avgEnergy / (ACTIVATION_SPEED * 1.5)) * 100, 100);

  // Reaction Profile SVG Constants
  const rpPeakY = 60;
  const rpReactantY = 240;
  const rpProductY = 160;
  // Map current kinetic energy to Y coordinate (Baseline is Reactants, Peak is Ea)
  const currentEnergyY = Math.max(20, rpReactantY - (stats.avgEnergy / ACTIVATION_SPEED) * (rpReactantY - rpPeakY));

  return (
    <div className="flex flex-col md:flex-row h-screen w-screen bg-slate-950 font-sans text-slate-200 overflow-hidden relative">

      {/* Analysis Modal (Tabs for Graph and Profile) */}
      {activeTab && (
        <div className="absolute inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-2xl shadow-2xl border border-slate-700 w-full max-w-3xl flex flex-col overflow-hidden animate-fade-in-up">

            {/* Modal Header & Tabs */}
            <div className="bg-slate-800/80 border-b border-slate-700 p-4 flex justify-between items-center">
              <div className="flex gap-2">
                <button
                  onClick={() => { setActiveTab('graph'); requestAnimationFrame(drawGraph); }}
                  className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-colors ${activeTab === 'graph' ? 'bg-blue-600 text-white shadow-inner' : 'text-slate-400 hover:text-white hover:bg-slate-700'}`}>
                  <LineChart className="w-4 h-4"/> Time Graph
                </button>
                <button
                  onClick={() => setActiveTab('profile')}
                  className={`px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-colors ${activeTab === 'profile' ? 'bg-orange-600 text-white shadow-inner' : 'text-slate-400 hover:text-white hover:bg-slate-700'}`}>
                  <Mountain className="w-4 h-4"/> Reaction Profile
                </button>
              </div>
              <button onClick={() => setActiveTab(null)} className="text-slate-400 hover:text-white transition-colors p-2 rounded-full hover:bg-slate-700">
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 relative bg-slate-900 flex-1 min-h-[350px]">

              {/* TAB 1: Time Graph Canvas (Hidden via CSS when not active to preserve context) */}
              <div className={activeTab === 'graph' ? 'block' : 'hidden'}>
                <div className="flex justify-end gap-4 text-sm font-medium text-slate-400 mb-2">
                  <span className="flex items-center gap-2"><div className="w-4 h-1 bg-green-500 rounded-full"></div> Current Run</span>
                  <span className="flex items-center gap-2"><div className="w-4 h-1 bg-slate-500 rounded-full border-dashed border-slate-400"></div> Previous Run</span>
                </div>
                <canvas ref={graphRef} width={GRAPH_W} height={GRAPH_H} className="block w-full rounded-lg border border-slate-700 bg-slate-800" />
              </div>

              {/* TAB 2: Reaction Profile SVG */}
              {activeTab === 'profile' && (
                <div className="flex flex-col h-full items-center animate-fade-in">
                  <h3 className="text-slate-300 font-semibold mb-4 w-full text-center">Energy Diagram (Activation Energy)</h3>

                  <svg viewBox="0 0 600 300" className="w-full max-w-2xl bg-slate-800 rounded-xl border border-slate-700 shadow-inner">
                    {/* Background Grid Lines */}
                    <line x1="50" y1="60" x2="550" y2="60" stroke="#334155" strokeDasharray="4,4" />
                    <line x1="50" y1="240" x2="550" y2="240" stroke="#334155" strokeDasharray="4,4" />

                    {/* Axes */}
                    <line x1="50" y1="280" x2="550" y2="280" stroke="#64748b" strokeWidth="2" markerEnd="url(#arrow)" />
                    <line x1="50" y1="280" x2="50" y2="20" stroke="#64748b" strokeWidth="2" markerEnd="url(#arrow)" />
                    <text x="560" y="285" fill="#94a3b8" fontSize="12" fontFamily="sans-serif">Progress</text>
                    <text x="25" y="15" fill="#94a3b8" fontSize="12" fontFamily="sans-serif">Energy</text>

                    {/* Exothermic Curve Path */}
                    <path
                      d={`M 50 ${rpReactantY} L 150 ${rpReactantY} C 200 ${rpReactantY}, 220 ${rpPeakY}, 300 ${rpPeakY} C 380 ${rpPeakY}, 400 ${rpProductY}, 450 ${rpProductY} L 550 ${rpProductY}`}
                      fill="none" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round"
                    />

                    {/* Labels for standard curve */}
                    <text x="60" y={rpReactantY - 10} fill="#cbd5e1" fontSize="14" fontWeight="bold">Reactants</text>
                    <text x="460" y={rpProductY - 10} fill="#cbd5e1" fontSize="14" fontWeight="bold">Products</text>

                    {/* Ea Arrow */}
                    <line x1="300" y1={rpReactantY} x2="300" y2={rpPeakY + 5} stroke="#f59e0b" strokeWidth="2" markerEnd="url(#arrow-amber)" />
                    <text x="310" y="150" fill="#f59e0b" fontSize="14" fontWeight="bold">Activation Energy (Ea)</text>

                    {/* --- DYNAMIC CURRENT ENERGY LEVEL --- */}
                    <rect x="50" y={currentEnergyY} width="500" height={rpReactantY - currentEnergyY} fill={isAboveEa ? 'rgba(34, 197, 94, 0.1)' : 'rgba(59, 130, 246, 0.1)'} />
                    <line
                      x1="50" y1={currentEnergyY} x2="550" y2={currentEnergyY}
                      stroke={isAboveEa ? '#22c55e' : '#3b82f6'} strokeWidth="3" strokeDasharray="8,4"
                    />

                    <circle cx="200" cy={currentEnergyY} r="6" fill={isAboveEa ? '#22c55e' : '#3b82f6'} className="animate-pulse" />

                    {/* Dynamic Text */}
                    <text x="220" y={currentEnergyY - 10} fill={isAboveEa ? '#4ade80' : '#60a5fa'} fontSize="14" fontWeight="bold">
                      Current Particle Kinetic Energy
                    </text>

                    {/* Defs for arrows */}
                    <defs>
                      <marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" />
                      </marker>
                      <marker id="arrow-amber" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 0 L 10 5 L 0 10 z" fill="#f59e0b" />
                      </marker>
                    </defs>
                  </svg>

                  {/* Explainer Box */}
                  <div className={`mt-6 p-4 rounded-xl border w-full max-w-2xl flex gap-4 items-center ${isAboveEa ? 'bg-green-900/30 border-green-700/50 text-green-100' : 'bg-blue-900/30 border-blue-700/50 text-blue-100'}`}>
                    <Info className={`w-8 h-8 shrink-0 ${isAboveEa ? 'text-green-400' : 'text-blue-400'}`} />
                    <div>
                      {isAboveEa ? (
                        <p><strong>Reaction Occurring:</strong> The particles have sufficient kinetic energy to crest the Activation Energy (Ea) hill. Bonds will break and new products will form when they collide.</p>
                      ) : (
                        <p><strong>Reaction Fails (Bounce):</strong> The particles lack the energy required to reach the top of the Activation Energy hill. They collide and simply bounce off each other without reacting.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Minimalist Sidebar */}
      <div className="w-full md:w-72 bg-slate-900 border-r border-slate-800 p-5 shadow-2xl flex flex-col gap-5 z-10 h-full overflow-y-auto shrink-0 text-slate-300">

        {/* Header */}
        <div className="pb-4 border-b border-slate-800">
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity className="w-6 h-6 text-blue-500" />
            Rates of Reaction
          </h1>
          <p className="text-xs text-slate-500 mt-1">GCSE Simulation</p>
        </div>

        {/* Activation Energy Panel */}
        <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700 relative overflow-hidden">
          <div className="absolute -top-4 -right-4 p-2 opacity-5"><Zap className="w-24 h-24 text-white" /></div>
          <h2 className="text-xs font-bold uppercase tracking-wider flex items-center gap-2 mb-3 text-slate-400">
            <AlertTriangle className={`w-3 h-3 ${isAboveEa ? 'text-green-400' : 'text-amber-400'}`} />
            Activation Energy
          </h2>
          <div className="mb-3">
            <div className="h-2 bg-slate-900 rounded-full w-full relative overflow-hidden border border-slate-700">
               <div className="absolute top-0 bottom-0 w-0.5 bg-white z-10 opacity-70" style={{ left: `${(ACTIVATION_SPEED / (ACTIVATION_SPEED * 1.5)) * 100}%` }}></div>
               <div className={`h-full transition-all duration-300 ${isAboveEa ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${energyPercent}%` }}></div>
            </div>
            <p className="text-[10px] text-slate-500 mt-2 font-medium">
              {isAboveEa ? "Reaction Threshold Met" : "Energy Too Low (Bouncing)"}
            </p>
          </div>
          <button
            onClick={injectSpark}
            className="w-full bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 border border-amber-500/30 hover:border-amber-400 transition-all font-semibold py-2 rounded-lg text-xs flex items-center justify-center gap-2">
            <Zap className="w-3 h-3" fill="currentColor" /> Provide Spark
          </button>
        </div>

        {/* Controls */}
        <div className="space-y-5 flex-1">
          {/* Temperature */}
          <div>
            <label className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wide">
              <span className="flex items-center gap-1"><Flame className="w-3 h-3 text-orange-500" /> Temp</span>
              <span className="text-orange-400 text-sm">{temp}°C</span>
            </label>
            <input type="range" min="0" max="100" value={temp} onChange={handleTempChange} className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500" />
          </div>

          {/* Concentration */}
          <div>
            <label className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wide">
              <span className="flex items-center gap-1"><Maximize className="w-3 h-3 text-blue-500" /> Conc.</span>
              <span className="text-blue-400 text-sm">{conc}%</span>
            </label>
            <input type="range" min="10" max="100" value={conc} onChange={handleConcChange} className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500" />
          </div>

          {/* Surface Area */}
          <div>
            <label className="flex items-center gap-1 text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wide">
              <Layers className="w-3 h-3 text-yellow-500" /> Surface Area
            </label>
            <div className="flex bg-slate-800 p-1 rounded-lg border border-slate-700">
              {['solid', 'lumps', 'powder'].map(type => (
                <button key={type}
                  onClick={() => handleSaChange(type)}
                  className={`flex-1 text-[11px] py-1.5 rounded-md capitalize font-medium transition-colors ${sa === type ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-500 hover:text-slate-300'}`}>
                  {type}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="pt-4 border-t border-slate-800 space-y-2">
          {/* Open Modal Button */}
          <button
            onClick={() => { setActiveTab('profile'); requestAnimationFrame(drawGraph); }}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg font-medium text-xs text-slate-200 bg-indigo-600 hover:bg-indigo-500 shadow-md transition-colors border border-indigo-500">
            <Activity className="w-4 h-4"/> View Analysis & Graphs
          </button>

          <div className="flex gap-2">
            <button onClick={() => setIsRunning(!isRunning)} className={`flex-1 flex justify-center items-center gap-1 py-2.5 rounded-lg font-bold text-xs text-white transition-all shadow-md ${isRunning ? 'bg-slate-700 hover:bg-slate-600' : 'bg-blue-600 hover:bg-blue-500'}`}>
              {isRunning ? <><Pause className="w-4 h-4"/> Pause</> : <><Play className="w-4 h-4"/> Start</>}
            </button>
            <button onClick={() => { setIsRunning(false); initSim(); }} className="px-3 py-2 bg-slate-800 text-slate-400 rounded-lg hover:bg-slate-700 hover:text-white transition-colors border border-slate-700" title="Reset">
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Massive View */}
      <div className="flex-1 relative flex items-center justify-center p-4 md:p-8 bg-slate-950">

        {/* Canvas strictly scales to fit window while keeping aspect ratio */}
        <div className="w-full h-full max-w-full max-h-full relative flex items-center justify-center">
          <canvas
            ref={canvasRef}
            width={CANV_W}
            height={CANV_H}
            className="w-full h-full object-contain drop-shadow-[0_0_50px_rgba(30,58,138,0.2)] rounded-xl border border-slate-800/50"
          />

          {/* Absolute Overlays (Positioned relative to the canvas container for scale) */}
          <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4 sm:p-6 lg:p-8">

            {/* Top Row: Stats */}
            <div className="flex justify-end">
              <div className="bg-slate-900/80 backdrop-blur-md border border-slate-700/50 p-4 rounded-xl text-white text-xs sm:text-sm space-y-1 w-48 sm:w-56 shadow-2xl">
                 <div className="flex justify-between">
                    <span className="text-slate-400">Time:</span>
                    <span className="font-mono">{stats.time}s</span>
                 </div>
                 <div className="flex justify-between">
                    <span className="text-slate-400">Failed:</span>
                    <span className="font-mono text-red-400">{stats.bounces}</span>
                 </div>
                 <div className="flex justify-between border-t border-slate-700/50 pt-2 mt-1">
                    <span className="text-slate-300 font-bold">Success:</span>
                    <span className="font-mono font-bold text-lg text-green-400">{stats.products}</span>
                 </div>
              </div>
            </div>

            {/* Bottom Row: Legend & Alerts */}
            <div className="flex justify-between items-end">

              {/* Legend */}
              <div className="flex flex-col gap-2 bg-slate-900/80 backdrop-blur-md border border-slate-700/50 p-3 rounded-xl shadow-2xl text-[10px] sm:text-xs text-slate-300">
                <div className="flex items-center gap-2"><div className="w-2 h-2 sm:w-3 sm:h-3 rounded-full bg-blue-500 shadow-[0_0_8px_#3b82f6]"></div> Fluid (Cold)</div>
                <div className="flex items-center gap-2"><div className="w-2 h-2 sm:w-3 sm:h-3 rounded-full bg-red-400 shadow-[0_0_8px_#f87171]"></div> Fluid (Hot)</div>
                <div className="flex items-center gap-2"><div className="w-2 h-2 sm:w-3 sm:h-3 rounded-full bg-yellow-500 shadow-[0_0_8px_#eab308]"></div> Solid</div>
                <div className="flex items-center gap-2"><div className="w-2 h-2 sm:w-3 sm:h-3 rounded-full bg-green-500 shadow-[0_0_8px_#22c55e]"></div> Product</div>
              </div>

              {/* Alert */}
              {!isAboveEa && isRunning && stats.time > 1 && (
                 <div className="bg-slate-900/90 border border-amber-500/50 text-white p-4 rounded-xl text-xs sm:text-sm flex items-center gap-3 animate-pulse shadow-[0_0_30px_rgba(245,158,11,0.2)] max-w-[250px] sm:max-w-sm pointer-events-auto">
                   <AlertTriangle className="w-8 h-8 text-amber-500 shrink-0" />
                   <div>
                     <p className="font-bold text-amber-400">Insufficient Energy!</p>
                     <p className="text-slate-300 mt-0.5 leading-tight mb-2">Particles lack Activation Energy.</p>
                     <button onClick={() => setActiveTab('profile')} className="text-amber-300 font-semibold underline hover:text-amber-200">View Energy Diagram</button>
                   </div>
                 </div>
              )}
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
