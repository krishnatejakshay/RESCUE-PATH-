import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Activity, 
  Map as MapIcon, 
  Hospital, 
  User, 
  AlertTriangle, 
  Play, 
  RefreshCw, 
  Trash2, 
  ChevronDown, 
  ChevronUp,
  Info,
  Zap,
  BarChart3,
  Flame
} from 'lucide-react';

// --- Types & Constants ---

type CellType = '.' | 'X' | 'S' | 'G' | 'H';

interface Pos {
  r: number;
  c: number;
}

interface Node extends Pos {
  f?: number;
  g?: number;
  h?: number;
}

const COLORS = {
  bgDeep: '#050b14',
  bgPanel: '#0a1628',
  accent: '#00d4ff',
  start: '#00ff9d',
  goal: '#ffd700',
  hospital: '#00d4ff',
  obstacle: '#8b0000',
  free: '#0d1f35',
  pathAStar: '#4db8ff',
  pathBFS: '#cc66ff',
  explored: '#1a3a5c',
  text: '#e0e6ed',
  border: '#1e2d44',
};

// --- MinHeap for A* ---

class MinHeap {
  heap: any[] = [];
  push(node: any) {
    this.heap.push(node);
    this.bubbleUp();
  }
  pop() {
    if (this.size() === 0) return null;
    if (this.size() === 1) return this.heap.pop();
    const top = this.heap[0];
    this.heap[0] = this.heap.pop();
    this.bubbleDown();
    return top;
  }
  size() { return this.heap.length; }
  bubbleUp() {
    let index = this.heap.length - 1;
    while (index > 0) {
      let parentIndex = Math.floor((index - 1) / 2);
      if (this.heap[parentIndex].f <= this.heap[index].f) break;
      [this.heap[parentIndex], this.heap[index]] = [this.heap[index], this.heap[parentIndex]];
      index = parentIndex;
    }
  }
  bubbleDown() {
    let index = 0;
    while (true) {
      let left = 2 * index + 1;
      let right = 2 * index + 2;
      let smallest = index;
      if (left < this.heap.length && this.heap[left].f < this.heap[smallest].f) smallest = left;
      if (right < this.heap.length && this.heap[right].f < this.heap[smallest].f) smallest = right;
      if (smallest === index) break;
      [this.heap[index], this.heap[smallest]] = [this.heap[smallest], this.heap[index]];
      index = smallest;
    }
  }
}

// --- Main Component ---

export default function App() {
  const [gridSize, setGridSize] = useState(10);
  const [grid, setGrid] = useState<CellType[][]>([]);
  const [currentTool, setCurrentTool] = useState<CellType>('S');
  const [isProcessing, setIsProcessing] = useState(false);
  const [startPos, setStartPos] = useState<Pos>({ r: 0, c: 0 });
  const [goalPos, setGoalPos] = useState<Pos>({ r: 9, c: 7 });
  const [showExplored, setShowExplored] = useState(true);
  const [activeTab, setActiveTab] = useState<'how' | 'complexity' | 'realworld'>('how');
  
  // Results State
  const [astarResult, setAstarResult] = useState<any>(null);
  const [bfsResult, setBfsResult] = useState<any>(null);
  const [astarPath, setAstarPath] = useState<Pos[]>([]);
  const [bfsPath, setBfsPath] = useState<Pos[]>([]);
  const [astarExplored, setAstarExplored] = useState<Pos[]>([]);
  const [bfsExplored, setBfsExplored] = useState<Pos[]>([]);
  const [status, setStatus] = useState<'IDLE' | 'COMPUTING' | 'COMPLETE' | 'ERROR'>('IDLE');

  const [tooltip, setTooltip] = useState<{ x: number, y: number, content: string } | null>(null);

  // --- Grid Initialization ---

  const initGrid = useCallback((size: number) => {
    const newGrid = Array(size).fill(null).map(() => Array(size).fill('.'));
    const s = { r: 0, c: 0 };
    const g = { r: size - 1, c: Math.floor(size * 0.7) };
    
    newGrid[s.r][s.c] = 'S';
    newGrid[g.r][g.c] = 'G';
    
    if (size === 10) {
      const defaults: [number, number][] = [
        [0,3], [1,1], [1,3], [1,5], [1,6], [1,8], [2,1], [2,6], [2,8], [3,2], [3,3], [3,4], [3,6], [4,7], [5,0], [5,1], [5,2], [5,4], [5,5], [5,7], [6,4], [6,8], [7,1], [7,2], [7,6], [7,8], [8,3], [9,5]
      ];
      defaults.forEach(([r, c]) => { if (r < 10 && c < 10) newGrid[r][c] = 'X'; });
      newGrid[4][9] = 'H';
      newGrid[9][2] = 'H';
    }

    setGrid(newGrid);
    setStartPos(s);
    setGoalPos(g);
    clearPaths();
    setStatus('IDLE');
  }, []);

  useEffect(() => {
    initGrid(gridSize);
  }, [gridSize, initGrid]);

  // --- Grid Actions ---

  const randomizeGrid = () => {
    const size = gridSize;
    const newGrid = Array(size).fill(null).map(() => Array(size).fill('.'));
    
    const s = { r: Math.floor(Math.random() * size), c: Math.floor(Math.random() * size) };
    let g;
    do {
      g = { r: Math.floor(Math.random() * size), c: Math.floor(Math.random() * size) };
    } while (g.r === s.r && g.c === s.c);

    newGrid[s.r][s.c] = 'S';
    newGrid[g.r][g.c] = 'G';

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (newGrid[r][c] === '.') {
          if (Math.random() < 0.3) newGrid[r][c] = 'X';
          else if (Math.random() < 0.05) newGrid[r][c] = 'H';
        }
      }
    }

    setGrid(newGrid);
    setStartPos(s);
    setGoalPos(g);
    clearPaths();
    setStatus('IDLE');
  };

  const clearPaths = () => {
    setAstarPath([]);
    setBfsPath([]);
    setAstarExplored([]);
    setBfsExplored([]);
    setAstarResult(null);
    setBfsResult(null);
    setStatus('IDLE');
  };

  const handleCellClick = (r: number, c: number) => {
    if (isProcessing) return;

    const newGrid = [...grid.map(row => [...row])];
    
    if (currentTool === 'S') {
      newGrid[startPos.r][startPos.c] = '.';
      newGrid[r][c] = 'S';
      setStartPos({ r, c });
    } else if (currentTool === 'G') {
      newGrid[goalPos.r][goalPos.c] = '.';
      newGrid[r][c] = 'G';
      setGoalPos({ r, c });
    } else {
      if (newGrid[r][c] === currentTool) newGrid[r][c] = '.';
      else newGrid[r][c] = currentTool;
    }

    setGrid(newGrid);
    clearPaths();
  };

  const spreadDanger = () => {
    const newGrid = [...grid.map(row => [...row])];
    const newObstacles: Pos[] = [];
    
    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c < gridSize; c++) {
        if (grid[r][c] === 'X') {
          const dirs = [[0,1], [1,0], [0,-1], [-1,0]];
          for (const [dr, dc] of dirs) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < gridSize && nc >= 0 && nc < gridSize) {
              if (newGrid[nr][nc] === '.' && Math.random() < 0.4) {
                newObstacles.push({ r: nr, c: nc });
              }
            }
          }
        }
      }
    }
    
    newObstacles.forEach(o => newGrid[o.r][o.c] = 'X');
    setGrid(newGrid);
    // Auto-run algorithms after spreading
    setTimeout(() => runAlgorithms(newGrid), 100);
  };

  // --- Algorithms ---

  const manhattan = (a: Pos, b: Pos) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c);

  const getNeighbors = (r: number, c: number, currentGrid: CellType[][]) => {
    const neighbors: Pos[] = [];
    const dirs = [[0,1], [1,0], [0,-1], [-1,0]];
    for (const [dr, dc] of dirs) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < gridSize && nc >= 0 && nc < gridSize) {
        if (currentGrid[nr][nc] !== 'X') {
          neighbors.push({ r: nr, c: nc });
        }
      }
    }
    return neighbors;
  };

  const reconstructPath = (cameFrom: any, current: Pos) => {
    const path = [current];
    while (cameFrom[`${current.r},${current.c}`]) {
      current = cameFrom[`${current.r},${current.c}`];
      path.unshift(current);
    }
    return path;
  };

  const solveAStar = (currentGrid: CellType[][]) => {
    const start = startPos;
    const goal = goalPos;
    const heap = new MinHeap();
    const gScore = Array(gridSize).fill(null).map(() => Array(gridSize).fill(Infinity));
    const cameFrom: any = {};
    const exploredNodes: Pos[] = [];

    gScore[start.r][start.c] = 0;
    heap.push({ r: start.r, c: start.c, f: manhattan(start, goal) });

    while (heap.size() > 0) {
      const current = heap.pop();
      exploredNodes.push({ r: current.r, c: current.c });

      if (current.r === goal.r && current.c === goal.c) {
        return {
          found: true,
          path: reconstructPath(cameFrom, current),
          exploredCount: exploredNodes.length,
          exploredNodes: exploredNodes,
          cost: gScore[goal.r][goal.c]
        };
      }

      const neighbors = getNeighbors(current.r, current.c, currentGrid);
      for (const neighbor of neighbors) {
        const tentativeGScore = gScore[current.r][current.c] + 1;
        if (tentativeGScore < gScore[neighbor.r][neighbor.c]) {
          cameFrom[`${neighbor.r},${neighbor.c}`] = current;
          gScore[neighbor.r][neighbor.c] = tentativeGScore;
          const f = tentativeGScore + manhattan(neighbor, goal);
          heap.push({ ...neighbor, f });
        }
      }
    }

    return { found: false, exploredCount: exploredNodes.length, exploredNodes };
  };

  const solveBFS = (currentGrid: CellType[][]) => {
    const start = goalPos; // Start from Victim to find nearest Hospital
    const queue = [start];
    const visited = new Set([`${start.r},${start.c}`]);
    const parent: any = {};
    const exploredNodes: Pos[] = [];

    while (queue.length > 0) {
      const current = queue.shift()!;
      exploredNodes.push(current);

      if (currentGrid[current.r][current.c] === 'H') {
        return {
          found: true,
          path: reconstructPath(parent, current),
          distance: reconstructPath(parent, current).length - 1,
          hospitalPos: current,
          exploredCount: exploredNodes.length,
          exploredNodes: exploredNodes
        };
      }

      const neighbors = getNeighbors(current.r, current.c, currentGrid);
      for (const neighbor of neighbors) {
        const key = `${neighbor.r},${neighbor.c}`;
        if (!visited.has(key)) {
          visited.add(key);
          parent[key] = current;
          queue.push(neighbor);
        }
      }
    }

    return { found: false, exploredCount: exploredNodes.length, exploredNodes };
  };

  const runAlgorithms = async (currentGrid: CellType[][] = grid) => {
    if (isProcessing) return;
    setIsProcessing(true);
    clearPaths();
    setStatus('COMPUTING');

    // Fake delay for UX
    await new Promise(r => setTimeout(r, 600));

    const astarStart = performance.now();
    const astarRes = solveAStar(currentGrid);
    const astarEnd = performance.now();

    const bfsStart = performance.now();
    const bfsRes = solveBFS(currentGrid);
    const bfsEnd = performance.now();

    setAstarResult({ ...astarRes, time: (astarEnd - astarStart).toFixed(2) });
    setBfsResult({ ...bfsRes, time: (bfsEnd - bfsStart).toFixed(2) });

    // Animate A*
    if (astarRes.found) {
      if (showExplored) {
        for (let i = 0; i < astarRes.exploredNodes.length; i += 2) {
          setAstarExplored(prev => [...prev, ...astarRes.exploredNodes.slice(i, i + 2)]);
          if (astarRes.exploredNodes.length < 50) await new Promise(r => setTimeout(r, 5));
        }
      }
      for (const node of astarRes.path) {
        setAstarPath(prev => [...prev, node]);
        await new Promise(r => setTimeout(r, 60));
      }
    }

    // Animate BFS
    if (bfsRes.found) {
      if (showExplored) {
        for (let i = 0; i < bfsRes.exploredNodes.length; i += 2) {
          setBfsExplored(prev => [...prev, ...bfsRes.exploredNodes.slice(i, i + 2)]);
          if (bfsRes.exploredNodes.length < 50) await new Promise(r => setTimeout(r, 5));
        }
      }
      for (const node of bfsRes.path) {
        setBfsPath(prev => [...prev, node]);
        await new Promise(r => setTimeout(r, 60));
      }
    }

    setStatus('COMPLETE');
    setIsProcessing(false);
  };

  // --- Render Helpers ---

  const getCellClass = (r: number, c: number) => {
    const type = grid[r][c];
    let classes = `cell cell-${type}`;
    
    if (astarPath.some(p => p.r === r && p.c === c)) classes += ' cell-path-astar';
    else if (bfsPath.some(p => p.r === r && p.c === c)) classes += ' cell-path-bfs';
    else if (astarExplored.some(p => p.r === r && p.c === c) || bfsExplored.some(p => p.r === r && p.c === c)) {
      classes += ' cell-explored';
    }
    
    return classes;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (tooltip) {
      setTooltip({ ...tooltip, x: e.clientX + 15, y: e.clientY + 15 });
    }
  };

  return (
    <div className="min-h-screen bg-[#050b14] text-[#e0e6ed] font-['Share_Tech_Mono'] selection:bg-[#00d4ff] selection:text-[#050b14]" onMouseMove={handleMouseMove}>
      {/* Header */}
      <header className="sticky top-0 z-50 flex items-center justify-between px-8 py-6 border-b border-[#1e2d44] bg-[#0a1628]/80 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <Activity className="w-8 h-8 text-[#00d4ff]" />
          <h1 className="text-2xl font-bold tracking-widest uppercase font-['Orbitron']">Rescue Path Planner</h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#ff4d4d]">
          <motion.div 
            animate={{ opacity: [1, 0.3, 1] }} 
            transition={{ repeat: Infinity, duration: 1 }}
            className="w-2 h-2 bg-[#ff4d4d] rounded-full" 
          />
          <span className="font-bold tracking-widest uppercase font-['Orbitron']">● LIVE OPERATIONS CENTER</span>
        </div>
      </header>

      {/* Main Content */}
      <main className="grid grid-cols-1 gap-6 p-6 mx-auto xl:grid-cols-[280px_1fr_320px] max-w-[1600px]">
        
        {/* LEFT PANEL */}
        <aside className="flex flex-col gap-6 p-6 border rounded-sm bg-[#0a1628] border-[#1e2d44] shadow-2xl">
          <div>
            <h3 className="mb-4 text-sm font-bold uppercase font-['Orbitron'] text-[#00d4ff]">Grid Configuration</h3>
            <div className="flex flex-col gap-2">
              <label className="text-[10px] opacity-70 uppercase tracking-wider">Dimensions</label>
              <select 
                value={gridSize}
                onChange={(e) => setGridSize(parseInt(e.target.value))}
                className="w-full p-2 bg-[#162a45] border border-[#1e2d44] rounded-sm cursor-pointer outline-none focus:border-[#00d4ff] transition-colors"
              >
                <option value="5">5 × 5 (Small)</option>
                <option value="8">8 × 8 (Medium)</option>
                <option value="10">10 × 10 (Standard)</option>
                <option value="12">12 × 12 (Large)</option>
                <option value="15">15 × 15 (Extreme)</option>
              </select>
            </div>
          </div>

          <div>
            <h3 className="mb-4 text-sm font-bold uppercase font-['Orbitron'] text-[#00d4ff]">Toolbox</h3>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: '.', label: 'FREE PATH', icon: MapIcon },
                { id: 'X', label: 'DANGER ZONE', icon: AlertTriangle },
                { id: 'S', label: 'RESCUE TEAM', icon: User },
                { id: 'G', label: 'VICTIM', icon: Flame },
                { id: 'H', label: 'HOSPITAL', icon: Hospital },
              ].map((tool) => (
                <button
                  key={tool.id}
                  onClick={() => setCurrentTool(tool.id as CellType)}
                  className={`flex items-center gap-2 p-2 text-[10px] font-bold border rounded-sm transition-all ${
                    currentTool === tool.id 
                    ? 'bg-[#00d4ff] text-[#050b14] border-[#00d4ff]' 
                    : 'bg-[#162a45] border-[#1e2d44] hover:border-[#00d4ff]'
                  }`}
                >
                  <tool.icon className="w-3 h-3" />
                  {tool.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3 py-4 border-y border-[#1e2d44]">
            {[
              { color: COLORS.start, label: 'Start (Rescue)' },
              { color: COLORS.goal, label: 'Goal (Victim)' },
              { color: COLORS.hospital, label: 'Hospital / Shelter' },
              { color: COLORS.obstacle, label: 'Danger / Blocked' },
              { color: COLORS.pathAStar, label: 'A* Optimal Path' },
              { color: COLORS.pathBFS, label: 'BFS Hospital Path' },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3 text-xs">
                <div className="w-5 h-5 border rounded-sm border-white/10" style={{ backgroundColor: item.color }} />
                <span>{item.label}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 mt-auto">
            <button onClick={randomizeGrid} className="flex items-center justify-center gap-2 p-3 text-xs font-bold border border-[#1e2d44] bg-[#162a45] hover:bg-[#1e3a5f] hover:border-[#00d4ff] transition-all">
              <RefreshCw className="w-4 h-4" /> RANDOMIZE GRID
            </button>
            <button onClick={clearPaths} className="flex items-center justify-center gap-2 p-3 text-xs font-bold border border-[#1e2d44] bg-[#162a45] hover:bg-[#1e3a5f] hover:border-[#00d4ff] transition-all">
              <Trash2 className="w-4 h-4" /> CLEAR PATHS
            </button>
            <button onClick={() => initGrid(gridSize)} className="flex items-center justify-center gap-2 p-3 text-xs font-bold border border-[#1e2d44] bg-[#162a45] hover:bg-[#1e3a5f] hover:border-[#00d4ff] transition-all">
              <RefreshCw className="w-4 h-4" /> RESET GRID
            </button>
          </div>
        </aside>

        {/* CENTER PANEL (GRID) */}
        <section className="flex flex-col items-center justify-center min-h-[600px] p-6 border rounded-sm bg-[#0a1628] border-[#1e2d44] shadow-2xl relative">
          <div 
            className="grid gap-[2px] bg-[#1e2d44] border-2 border-[#1e2d44] p-[2px] select-none"
            style={{ 
              gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
              width: 'min(100%, 600px)',
              aspectRatio: '1/1'
            }}
          >
            {grid.map((row, r) => row.map((cell, c) => (
              <motion.div
                key={`${r}-${c}`}
                onMouseDown={() => handleCellClick(r, c)}
                onMouseEnter={() => setTooltip({ x: 0, y: 0, content: `Row: ${r}, Col: ${c} | Type: ${cell === '.' ? 'FREE' : cell === 'X' ? 'DANGER' : cell === 'S' ? 'RESCUE' : cell === 'G' ? 'VICTIM' : 'HOSPITAL'}` })}
                onMouseLeave={() => setTooltip(null)}
                whileTap={{ scale: 1.2 }}
                className={`relative flex items-center justify-center cursor-crosshair transition-all duration-100 ${getCellClass(r, c)}`}
                style={{
                  backgroundColor: 
                    astarPath.some(p => p.r === r && p.c === c) ? COLORS.pathAStar :
                    bfsPath.some(p => p.r === r && p.c === c) ? COLORS.pathBFS :
                    astarExplored.some(p => p.r === r && p.c === c) || bfsExplored.some(p => p.r === r && p.c === c) ? COLORS.explored :
                    cell === 'S' ? COLORS.start :
                    cell === 'G' ? COLORS.goal :
                    cell === 'H' ? COLORS.hospital :
                    cell === 'X' ? COLORS.obstacle :
                    COLORS.free
                }}
              >
                {cell === 'S' && <User className="w-1/2 h-1/2 text-black" />}
                {cell === 'G' && <Flame className="w-1/2 h-1/2 text-black" />}
                {cell === 'H' && <Hospital className="w-1/2 h-1/2 text-black" />}
                {cell === 'X' && <div className="absolute inset-0 opacity-20 bg-[repeating-linear-gradient(45deg,transparent,transparent_5px,black_5px,black_10px)]" />}
                
                {/* Glow effects for special cells */}
                {(cell === 'S' || cell === 'G' || cell === 'H') && (
                  <motion.div 
                    animate={{ opacity: [0.3, 0.6, 0.3] }}
                    transition={{ repeat: Infinity, duration: 2 }}
                    className="absolute inset-0 blur-md pointer-events-none"
                    style={{ backgroundColor: cell === 'S' ? COLORS.start : cell === 'G' ? COLORS.goal : COLORS.hospital }}
                  />
                )}
              </motion.div>
            )))}
          </div>

          {/* Tooltip */}
          {tooltip && (
            <div 
              className="fixed z-[1000] px-3 py-1 text-[10px] font-bold border bg-black/90 text-[#00d4ff] border-[#00d4ff] pointer-events-none"
              style={{ left: tooltip.x, top: tooltip.y }}
            >
              {tooltip.content}
            </div>
          )}
        </section>

        {/* RIGHT PANEL */}
        <aside className="flex flex-col gap-4 p-6 border rounded-sm bg-[#0a1628] border-[#1e2d44] shadow-2xl">
          <button 
            onClick={() => runAlgorithms()}
            disabled={isProcessing}
            className={`w-full p-4 text-lg font-bold uppercase font-['Orbitron'] transition-all rounded-sm shadow-[0_0_15px_rgba(0,212,255,0.3)] ${
              isProcessing 
              ? 'bg-[#162a45] text-[#00d4ff] cursor-not-allowed' 
              : 'bg-[#00d4ff] text-[#050b14] hover:shadow-[0_0_25px_rgba(0,212,255,0.5)] hover:-translate-y-0.5'
            }`}
          >
            {isProcessing ? (
              <span className="flex items-center justify-center gap-2 animate-pulse">
                <RefreshCw className="w-5 h-5 animate-spin" /> COMPUTING...
              </span>
            ) : status === 'COMPLETE' ? '✓ COMPLETE' : '▶ RUN ALGORITHMS'}
          </button>

          <AnimatePresence mode="wait">
            {/* A* Results */}
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="p-4 border rounded-sm bg-white/5 border-[#1e2d44]"
            >
              <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#1e2d44]">
                <h3 className="text-[10px] font-bold uppercase font-['Orbitron']">A* (S → G)</h3>
                <span className={`text-[8px] px-2 py-0.5 rounded-sm font-bold ${
                  astarResult?.found ? 'bg-[#00ff9d] text-black' : 'bg-[#8b0000] text-white'
                }`}>
                  {astarResult ? (astarResult.found ? 'FOUND' : 'NO PATH') : 'IDLE'}
                </span>
              </div>
              <div className="flex flex-col gap-1 text-xs">
                <div className="flex justify-between"><span>Path Length:</span> <span className="text-[#00d4ff]">{astarResult?.found ? astarResult.path.length - 1 : '-'}</span></div>
                <div className="flex justify-between"><span>Nodes Explored:</span> <span className="text-[#00d4ff]">{astarResult?.exploredCount || '-'}</span></div>
                <div className="flex justify-between"><span>Time:</span> <span className="text-[#00d4ff]">{astarResult?.time ? `${astarResult.time}ms` : '-'}</span></div>
              </div>
              <div className="mt-3 p-2 h-24 overflow-y-auto text-[9px] bg-black/20 border border-[#1e2d44] font-mono">
                {astarResult?.found ? astarResult.path.map((p: Pos) => `[${p.r},${p.c}]`).join(' → ') : 'Coordinates will appear here...'}
              </div>
            </motion.div>

            {/* BFS Results */}
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.1 }}
              className="p-4 border rounded-sm bg-white/5 border-[#1e2d44]"
            >
              <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#1e2d44]">
                <h3 className="text-[10px] font-bold uppercase font-['Orbitron']">BFS (G → H)</h3>
                <span className={`text-[8px] px-2 py-0.5 rounded-sm font-bold ${
                  bfsResult?.found ? 'bg-[#00ff9d] text-black' : 'bg-[#8b0000] text-white'
                }`}>
                  {bfsResult ? (bfsResult.found ? 'FOUND' : 'NOT REACHABLE') : 'IDLE'}
                </span>
              </div>
              <div className="flex flex-col gap-1 text-xs">
                <div className="flex justify-between"><span>Dist to Hospital:</span> <span className="text-[#00d4ff]">{bfsResult?.found ? bfsResult.distance : '-'}</span></div>
                <div className="flex justify-between"><span>Hospital Pos:</span> <span className="text-[#00d4ff]">{bfsResult?.found ? `[${bfsResult.hospitalPos.r},${bfsResult.hospitalPos.c}]` : '-'}</span></div>
                <div className="flex justify-between"><span>Time:</span> <span className="text-[#00d4ff]">{bfsResult?.time ? `${bfsResult.time}ms` : '-'}</span></div>
              </div>
              <div className="mt-3 p-2 h-24 overflow-y-auto text-[9px] bg-black/20 border border-[#1e2d44] font-mono">
                {bfsResult?.found ? bfsResult.path.map((p: Pos) => `[${p.r},${p.c}]`).join(' → ') : 'Coordinates will appear here...'}
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="p-4 border rounded-sm bg-white/5 border-[#1e2d44]">
            <h3 className="mb-4 text-[10px] font-bold uppercase font-['Orbitron']">Operational Controls</h3>
            <div className="flex items-center gap-3 mb-4 text-xs">
              <input 
                type="checkbox" 
                id="toggle-explored" 
                checked={showExplored} 
                onChange={(e) => setShowExplored(e.target.checked)}
                className="w-4 h-4 accent-[#00d4ff]"
              />
              <label htmlFor="toggle-explored" className="cursor-pointer">Show Explored Nodes</label>
            </div>
            <button 
              onClick={spreadDanger}
              className="w-full p-3 text-xs font-bold border border-[#8b0000] bg-[#451616] text-[#ff4d4d] hover:bg-[#5a1c1c] transition-all flex items-center justify-center gap-2"
            >
              <Flame className="w-4 h-4" /> SPREAD DANGER
            </button>
          </div>

          <div className="p-4 border rounded-sm bg-white/5 border-[#1e2d44]">
            <h3 className="mb-4 text-[10px] font-bold uppercase font-['Orbitron']">Efficiency Comparison</h3>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[10px] uppercase opacity-70"><span>A* Explored</span> <span>{astarResult?.exploredCount || 0}</span></div>
                <div className="h-2 bg-[#162a45] rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${astarResult ? (astarResult.exploredCount / (Math.max(astarResult.exploredCount, bfsResult?.exploredCount || 0) || 1)) * 100 : 0}%` }}
                    className="h-full bg-[#4db8ff]"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[10px] uppercase opacity-70"><span>BFS Explored</span> <span>{bfsResult?.exploredCount || 0}</span></div>
                <div className="h-2 bg-[#162a45] rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${bfsResult ? (bfsResult.exploredCount / (Math.max(astarResult?.exploredCount || 0, bfsResult.exploredCount) || 1)) * 100 : 0}%` }}
                    className="h-full bg-[#cc66ff]"
                  />
                </div>
              </div>
            </div>
          </div>
        </aside>
      </main>

      {/* BOTTOM INFO SECTION */}
      <section className="max-w-[1600px] mx-auto p-6 mb-12">
        <div className="flex border-b border-[#1e2d44]">
          {[
            { id: 'how', label: 'HOW IT WORKS', icon: Info },
            { id: 'complexity', label: 'COMPLEXITY', icon: BarChart3 },
            { id: 'realworld', label: 'REAL-WORLD USES', icon: Zap },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-8 py-4 text-xs font-bold uppercase font-['Orbitron'] transition-all border-b-2 ${
                activeTab === tab.id 
                ? 'border-[#00d4ff] text-[#00d4ff] bg-[#0a1628]' 
                : 'border-transparent opacity-50 hover:opacity-100'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-8 border border-t-0 rounded-b-sm bg-[#0a1628] border-[#1e2d44]">
          {activeTab === 'how' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="p-6 border-l-4 border-[#00d4ff] bg-white/5">
                <h3 className="mb-4 text-sm font-bold uppercase font-['Orbitron']">A* Algorithm</h3>
                <p className="text-sm leading-relaxed opacity-80">A* is an informed search algorithm. It uses a heuristic to estimate the cost to the goal, prioritizing paths that look most promising.</p>
                <div className="mt-4 p-3 bg-black/30 rounded-sm text-[#00d4ff] text-xs font-mono">f(n) = g(n) + h(n)</div>
                <ul className="mt-4 space-y-2 text-xs opacity-70">
                  <li>• g(n): Actual cost from start to node n</li>
                  <li>• h(n): Estimated cost from n to goal</li>
                </ul>
              </div>
              <div className="p-6 border-l-4 border-[#00d4ff] bg-white/5">
                <h3 className="mb-4 text-sm font-bold uppercase font-['Orbitron']">BFS Algorithm</h3>
                <p className="text-sm leading-relaxed opacity-80">Breadth-First Search explores all neighbors at the current depth level before moving to the next. It guarantees the shortest path in unweighted grids.</p>
                <div className="mt-4 p-3 bg-black/30 rounded-sm text-[#00d4ff] text-xs font-mono">Strategy: Level-order traversal</div>
                <ul className="mt-4 space-y-2 text-xs opacity-70">
                  <li>• Uses a Queue (FIFO)</li>
                  <li>• Explores radially from source</li>
                </ul>
              </div>
              <div className="p-6 border-l-4 border-[#00d4ff] bg-white/5">
                <h3 className="mb-4 text-sm font-bold uppercase font-['Orbitron']">Manhattan Distance</h3>
                <p className="text-sm leading-relaxed opacity-80">Our heuristic for A*. It calculates the distance between two points in a grid-like path where only horizontal and vertical moves are allowed.</p>
                <div className="mt-4 p-3 bg-black/30 rounded-sm text-[#00d4ff] text-xs font-mono">|x1 - x2| + |y1 - y2|</div>
              </div>
            </div>
          )}

          {activeTab === 'complexity' && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="text-[#00d4ff] font-['Orbitron'] text-[10px] uppercase tracking-widest">
                    <th className="p-4 border-b border-[#1e2d44]">Metric</th>
                    <th className="p-4 border-b border-[#1e2d44]">A* Algorithm</th>
                    <th className="p-4 border-b border-[#1e2d44]">BFS Algorithm</th>
                  </tr>
                </thead>
                <tbody className="opacity-80">
                  <tr><td className="p-4 border-b border-[#1e2d44] font-bold">Time Complexity</td><td className="p-4 border-b border-[#1e2d44]">O(E log V)</td><td className="p-4 border-b border-[#1e2d44]">O(V + E)</td></tr>
                  <tr><td className="p-4 border-b border-[#1e2d44] font-bold">Space Complexity</td><td className="p-4 border-b border-[#1e2d44]">O(V)</td><td className="p-4 border-b border-[#1e2d44]">O(V)</td></tr>
                  <tr><td className="p-4 border-b border-[#1e2d44] font-bold">Optimal?</td><td className="p-4 border-b border-[#1e2d44]">Yes (with admissible h)</td><td className="p-4 border-b border-[#1e2d44]">Yes (unweighted)</td></tr>
                  <tr><td className="p-4 border-b border-[#1e2d44] font-bold">Complete?</td><td className="p-4 border-b border-[#1e2d44]">Yes</td><td className="p-4 border-b border-[#1e2d44]">Yes</td></tr>
                  <tr><td className="p-4 border-b border-[#1e2d44] font-bold">Best Use Case</td><td className="p-4 border-b border-[#1e2d44]">Point-to-point routing</td><td className="p-4 border-b border-[#1e2d44]">Finding nearest of many</td></tr>
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'realworld' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                { title: 'Emergency Routing', desc: 'Dispatching ambulances to victims and then to the nearest hospital while avoiding disaster zones.' },
                { title: 'Game AI', desc: 'NPCs finding paths to players or objectives in complex environments with dynamic obstacles.' },
                { title: 'Robotics', desc: 'Autonomous drones or ground vehicles navigating through mapped terrain to reach targets safely.' },
                { title: 'Network Routing', desc: 'Finding the most efficient path for data packets across a network of nodes with varying latency.' },
              ].map((item, i) => (
                <div key={i} className="p-6 border-l-4 border-[#00d4ff] bg-white/5">
                  <h3 className="mb-2 text-xs font-bold uppercase font-['Orbitron']">{item.title}</h3>
                  <p className="text-xs opacity-70 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Global Styles for Grid Cells */}
      <style>{`
        .cell {
          box-shadow: inset 0 0 5px rgba(0,0,0,0.2);
        }
        .cell-S {
          animation: pulseStart 2s infinite;
        }
        .cell-G {
          animation: pulseGoal 2s infinite;
        }
        .cell-X {
          animation: flickerObstacle 3s infinite;
        }
        @keyframes pulseStart {
          0%, 100% { box-shadow: 0 0 5px #00ff9d; }
          50% { box-shadow: 0 0 20px #00ff9d; }
        }
        @keyframes pulseGoal {
          0%, 100% { box-shadow: 0 0 5px #ffd700; }
          50% { box-shadow: 0 0 20px #ffd700; }
        }
        @keyframes flickerObstacle {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.7; }
        }
        .cell-path-astar {
          box-shadow: 0 0 15px #4db8ff !important;
          z-index: 10;
        }
        .cell-path-bfs {
          box-shadow: 0 0 15px #cc66ff !important;
          z-index: 10;
        }
      `}</style>
    </div>
  );
}
