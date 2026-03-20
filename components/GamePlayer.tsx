import React, { useState, useEffect, useCallback } from 'react';
import { GameObject, Level } from '../types';
import { ArrowLeft, RefreshCw, Trophy, Skull, Save } from 'lucide-react';
import { collection, addDoc, doc, setDoc, getDoc } from 'firebase/firestore';
import { db, auth } from '../firebase';

interface GamePlayerProps {
  level: Level;
  onBack: () => void;
}

export const GamePlayer: React.FC<GamePlayerProps> = ({ level, onBack }) => {
  const [objects, setObjects] = useState<GameObject[]>(level.objects);
  const [gameState, setGameState] = useState<'playing' | 'won' | 'lost'>('playing');
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const loadProgress = async () => {
      if (!level.id || !auth.currentUser) return;
      
      setIsLoading(true);
      try {
        const savedGameRef = doc(db, 'savedGames', `${auth.currentUser.uid}_${level.id}`);
        const savedGameSnap = await getDoc(savedGameRef);
        
        if (savedGameSnap.exists()) {
          const data = savedGameSnap.data();
          if (data.state && data.state.objects) {
            setObjects(data.state.objects);
          }
        }
      } catch (error) {
        console.error("Error loading progress:", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadProgress();
  }, [level.id]);

  const resetLevel = () => {
    setObjects(level.objects);
    setGameState('playing');
  };

  const saveProgress = async () => {
    if (!auth.currentUser) {
      alert("You must be logged in to save progress.");
      return;
    }

    setIsSaving(true);
    try {
      const savedGameRef = doc(db, 'savedGames', `${auth.currentUser.uid}_${level.id}`);
      await setDoc(savedGameRef, {
        userId: auth.currentUser.uid,
        levelId: level.id,
        state: { objects },
        savedAt: new Date().toISOString()
      });
      alert("Progress saved successfully!");
    } catch (error) {
      console.error("Error saving progress:", error);
      alert("Failed to save progress.");
    } finally {
      setIsSaving(false);
    }
  };

  const movePlayer = useCallback((dx: number, dy: number) => {
    if (gameState !== 'playing') return;

    setObjects(prev => {
      const player = prev.find(o => o.type === 'player');
      if (!player) return prev;

      const newX = player.x + dx;
      const newY = player.y + dy;

      // Check boundaries
      if (newX < 0 || newX >= level.gridWidth || newY < 0 || newY >= level.gridHeight) {
        return prev;
      }

      const targetObj = prev.find(o => o.x === newX && o.y === newY);

      if (targetObj) {
        if (targetObj.type === 'wall') {
          return prev; // Can't move into wall
        }
        if (targetObj.type === 'enemy') {
          setGameState('lost');
          return prev.map(o => o.id === player.id ? { ...o, x: newX, y: newY } : o);
        }
        if (targetObj.type === 'goal') {
          setGameState('won');
          return prev.map(o => o.id === player.id ? { ...o, x: newX, y: newY } : o);
        }
        if (targetObj.type === 'box') {
          // Check if box can be pushed
          const boxNewX = newX + dx;
          const boxNewY = newY + dy;
          
          if (boxNewX < 0 || boxNewX >= level.gridWidth || boxNewY < 0 || boxNewY >= level.gridHeight) {
            return prev; // Box hit boundary
          }

          const objBehindBox = prev.find(o => o.x === boxNewX && o.y === boxNewY);
          if (objBehindBox && (objBehindBox.type === 'wall' || objBehindBox.type === 'box' || objBehindBox.type === 'enemy')) {
            return prev; // Box blocked
          }

          // Move box and player
          return prev.map(o => {
            if (o.id === player.id) return { ...o, x: newX, y: newY };
            if (o.id === targetObj.id) return { ...o, x: boxNewX, y: boxNewY };
            return o;
          });
        }
      }

      // Move player
      return prev.map(o => o.id === player.id ? { ...o, x: newX, y: newY } : o);
    });
  }, [gameState, level.gridWidth, level.gridHeight]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowUp':
        case 'w':
          movePlayer(0, -1);
          break;
        case 'ArrowDown':
        case 's':
          movePlayer(0, 1);
          break;
        case 'ArrowLeft':
        case 'a':
          movePlayer(-1, 0);
          break;
        case 'ArrowRight':
        case 'd':
          movePlayer(1, 0);
          break;
        case 'r':
          resetLevel();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [movePlayer]);

  const renderCell = (x: number, y: number) => {
    const obj = objects.find(o => o.x === x && o.y === y);
    let bgColor = 'bg-slate-800';
    let content = null;

    if (obj) {
      switch (obj.type) {
        case 'player':
          bgColor = 'bg-blue-500 z-10';
          content = <div className="w-4 h-4 rounded-full bg-white shadow-lg" />;
          break;
        case 'wall':
          bgColor = 'bg-slate-500';
          content = <div className="w-full h-full border-2 border-slate-600 rounded-sm" />;
          break;
        case 'box':
          bgColor = 'bg-amber-600';
          content = <div className="w-5 h-5 border-2 border-amber-800 bg-amber-500 rounded-sm shadow-md" />;
          break;
        case 'goal':
          bgColor = 'bg-emerald-500/20';
          content = <div className="w-4 h-4 rounded-full bg-emerald-400 animate-ping" />;
          break;
        case 'enemy':
          bgColor = 'bg-red-500/20';
          content = <div className="w-5 h-5 bg-red-500 rotate-45 rounded-sm shadow-[0_0_10px_rgba(239,68,68,0.5)]" />;
          break;
      }
    }

    return (
      <div
        key={`${x}-${y}`}
        className={`w-10 h-10 border border-slate-700/30 flex items-center justify-center transition-all duration-150 ${bgColor}`}
      >
        {content}
      </div>
    );
  };

  const grid = [];
  for (let y = 0; y < level.gridHeight; y++) {
    const row = [];
    for (let x = 0; x < level.gridWidth; x++) {
      row.push(renderCell(x, y));
    }
    grid.push(<div key={y} className="flex">{row}</div>);
  }

  return (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200 p-6 rounded-xl border border-slate-700 relative overflow-hidden">
      <div className="flex justify-between items-center mb-6 z-20">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="p-2 hover:bg-slate-800 rounded-lg transition-colors">
            <ArrowLeft size={20} />
          </button>
          <div>
            <h2 className="text-2xl font-bold">{level.name}</h2>
            <p className="text-sm text-slate-400">by {level.authorName}</p>
          </div>
        </div>
        <div className="flex gap-3">
          {level.id && auth.currentUser && (
            <button
              onClick={saveProgress}
              disabled={isSaving || gameState !== 'playing'}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600 hover:text-white rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              <Save size={16} /> {isSaving ? 'Saving...' : 'Save Progress'}
            </button>
          )}
          <button
            onClick={resetLevel}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg font-medium transition-colors"
          >
            <RefreshCw size={16} /> Restart (R)
          </button>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center bg-slate-950 rounded-xl border border-slate-800 relative">
        <div className="inline-block border-4 border-slate-800 bg-slate-900 shadow-2xl rounded-lg overflow-hidden">
          {grid}
        </div>

        {gameState !== 'playing' && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center z-30 animate-in fade-in duration-300">
            {gameState === 'won' ? (
              <>
                <Trophy size={64} className="text-yellow-400 mb-4 animate-bounce" />
                <h2 className="text-4xl font-bold text-white mb-2">Level Complete!</h2>
                <p className="text-emerald-400 text-lg mb-8">You reached the goal.</p>
              </>
            ) : (
              <>
                <Skull size={64} className="text-red-500 mb-4 animate-pulse" />
                <h2 className="text-4xl font-bold text-white mb-2">Game Over</h2>
                <p className="text-red-400 text-lg mb-8">You touched an enemy.</p>
              </>
            )}
            <div className="flex gap-4">
              <button
                onClick={resetLevel}
                className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold shadow-lg transition-transform hover:scale-105"
              >
                Try Again
              </button>
              <button
                onClick={onBack}
                className="px-6 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl font-bold shadow-lg transition-transform hover:scale-105"
              >
                Exit Level
              </button>
            </div>
          </div>
        )}
      </div>
      
      <div className="mt-4 text-center text-slate-500 text-sm">
        Use Arrow Keys or W A S D to move. Press R to restart.
      </div>
    </div>
  );
};
