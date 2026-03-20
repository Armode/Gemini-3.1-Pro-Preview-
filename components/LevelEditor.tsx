import React, { useState, useEffect } from 'react';
import { GameObject, GameObjectType, Level, LevelRules } from '../types';
import { collection, addDoc, serverTimestamp, doc, setDoc } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Save, Play, Square, Circle, X, ArrowLeft } from 'lucide-react';

interface LevelEditorProps {
  onBack: () => void;
  onTestLevel: (level: Level) => void;
}

const GRID_SIZE = 15;

export const LevelEditor: React.FC<LevelEditorProps> = ({ onBack, onTestLevel }) => {
  const [levelName, setLevelName] = useState('My Custom Level');
  const [objects, setObjects] = useState<GameObject[]>([]);
  const [selectedTool, setSelectedTool] = useState<GameObjectType>('wall');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCellClick = (x: number, y: number) => {
    setObjects(prev => {
      // Remove existing object at this position
      const filtered = prev.filter(obj => obj.x !== x || obj.y !== y);
      
      if (selectedTool === 'empty') {
        return filtered;
      }

      // If placing a player, remove existing player
      let newObjects = filtered;
      if (selectedTool === 'player') {
        newObjects = newObjects.filter(obj => obj.type !== 'player');
      }

      return [...newObjects, { id: `${x}-${y}`, x, y, type: selectedTool }];
    });
  };

  const handleSave = async () => {
    if (!auth.currentUser) {
      setError("You must be logged in to save a level.");
      return;
    }

    const hasPlayer = objects.some(obj => obj.type === 'player');
    const hasGoal = objects.some(obj => obj.type === 'goal');

    if (!hasPlayer || !hasGoal) {
      setError("Level must have a Player and a Goal.");
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const levelData: Level = {
        authorId: auth.currentUser.uid,
        authorName: auth.currentUser.displayName || 'Anonymous',
        name: levelName,
        gridWidth: GRID_SIZE,
        gridHeight: GRID_SIZE,
        objects,
        rules: {
          winCondition: 'reach_goal',
          loseCondition: 'touch_enemy'
        },
        createdAt: new Date().toISOString(),
        isPublic: true
      };

      await addDoc(collection(db, 'levels'), levelData);
      alert("Level saved successfully!");
      onBack();
    } catch (err: any) {
      console.error("Error saving level", err);
      setError(err.message || "Failed to save level.");
    } finally {
      setIsSaving(false);
    }
  };

  const renderCell = (x: number, y: number) => {
    const obj = objects.find(o => o.x === x && o.y === y);
    let bgColor = 'bg-slate-800 hover:bg-slate-700';
    let content = null;

    if (obj) {
      switch (obj.type) {
        case 'player':
          bgColor = 'bg-blue-500';
          content = <Circle size={16} className="text-white" />;
          break;
        case 'wall':
          bgColor = 'bg-slate-500';
          break;
        case 'box':
          bgColor = 'bg-amber-600';
          content = <Square size={16} className="text-amber-200" />;
          break;
        case 'goal':
          bgColor = 'bg-emerald-500';
          content = <div className="w-3 h-3 rounded-full bg-emerald-200 animate-pulse" />;
          break;
        case 'enemy':
          bgColor = 'bg-red-500';
          content = <X size={16} className="text-white" />;
          break;
      }
    }

    return (
      <div
        key={`${x}-${y}`}
        className={`w-8 h-8 border border-slate-700/50 flex items-center justify-center cursor-pointer transition-colors ${bgColor}`}
        onClick={() => handleCellClick(x, y)}
        onDragEnter={() => handleCellClick(x, y)}
      />
    );
  };

  const grid = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    const row = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      row.push(renderCell(x, y));
    }
    grid.push(<div key={y} className="flex">{row}</div>);
  }

  const tools: { type: GameObjectType; label: string; color: string }[] = [
    { type: 'player', label: 'Player', color: 'bg-blue-500' },
    { type: 'wall', label: 'Wall', color: 'bg-slate-500' },
    { type: 'box', label: 'Box', color: 'bg-amber-600' },
    { type: 'goal', label: 'Goal', color: 'bg-emerald-500' },
    { type: 'enemy', label: 'Enemy', color: 'bg-red-500' },
    { type: 'empty', label: 'Eraser', color: 'bg-slate-800' },
  ];

  return (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200 p-6 rounded-xl border border-slate-700">
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="p-2 hover:bg-slate-800 rounded-lg transition-colors">
            <ArrowLeft size={20} />
          </button>
          <input
            type="text"
            value={levelName}
            onChange={(e) => setLevelName(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded px-3 py-1 text-lg font-bold focus:outline-none focus:border-indigo-500"
            placeholder="Level Name"
          />
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => onTestLevel({
              authorId: 'test',
              authorName: 'Test',
              name: levelName,
              gridWidth: GRID_SIZE,
              gridHeight: GRID_SIZE,
              objects,
              rules: { winCondition: 'reach_goal', loseCondition: 'touch_enemy' },
              createdAt: new Date().toISOString(),
              isPublic: false
            })}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg font-medium transition-colors"
          >
            <Play size={16} /> Test Level
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-medium transition-colors disabled:opacity-50"
          >
            <Save size={16} /> {isSaving ? 'Saving...' : 'Save Level'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-500/20 border border-red-500/50 text-red-200 rounded-lg">
          {error}
        </div>
      )}

      <div className="flex gap-8 flex-1">
        {/* Toolbar */}
        <div className="w-48 flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Tools</h3>
          {tools.map(tool => (
            <button
              key={tool.type}
              onClick={() => setSelectedTool(tool.type)}
              className={`flex items-center gap-3 p-3 rounded-lg border transition-all ${
                selectedTool === tool.type 
                  ? 'bg-slate-800 border-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.2)]' 
                  : 'bg-slate-800/50 border-slate-700 hover:bg-slate-800'
              }`}
            >
              <div className={`w-4 h-4 rounded-sm ${tool.color}`} />
              <span className="font-medium capitalize">{tool.label}</span>
            </button>
          ))}
          
          <div className="mt-auto p-4 bg-slate-800/50 rounded-lg border border-slate-700 text-sm text-slate-400">
            <p className="mb-2"><strong>Rules:</strong></p>
            <ul className="list-disc pl-4 space-y-1">
              <li>Place 1 Player</li>
              <li>Place at least 1 Goal</li>
              <li>Boxes can be pushed</li>
              <li>Enemies reset the level</li>
            </ul>
          </div>
        </div>

        {/* Grid Container */}
        <div className="flex-1 flex items-center justify-center bg-slate-950 rounded-xl border border-slate-800 overflow-hidden">
          <div 
            className="inline-block border-2 border-slate-700 bg-slate-900 shadow-2xl"
            onDragStart={(e) => e.preventDefault()} // Prevent default drag behavior to allow painting
          >
            {grid}
          </div>
        </div>
      </div>
    </div>
  );
};
