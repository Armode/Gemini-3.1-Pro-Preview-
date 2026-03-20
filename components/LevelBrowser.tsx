import React, { useState, useEffect } from 'react';
import { collection, query, getDocs, orderBy, where } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Level } from '../types';
import { Play, Plus, User, Globe, Search } from 'lucide-react';

interface LevelBrowserProps {
  onCreateNew: () => void;
  onPlayLevel: (level: Level) => void;
}

export const LevelBrowser: React.FC<LevelBrowserProps> = ({ onCreateNew, onPlayLevel }) => {
  const [levels, setLevels] = useState<Level[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'mine'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const fetchLevels = async () => {
      setLoading(true);
      try {
        let q = query(collection(db, 'levels'), orderBy('createdAt', 'desc'));
        
        if (filter === 'mine' && auth.currentUser) {
          q = query(collection(db, 'levels'), where('authorId', '==', auth.currentUser.uid), orderBy('createdAt', 'desc'));
        }

        const querySnapshot = await getDocs(q);
        const fetchedLevels: Level[] = [];
        querySnapshot.forEach((doc) => {
          fetchedLevels.push({ id: doc.id, ...doc.data() } as Level);
        });
        
        setLevels(fetchedLevels);
      } catch (error) {
        console.error("Error fetching levels:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchLevels();
  }, [filter]);

  const filteredLevels = levels.filter(level => 
    level.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    level.authorName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200 p-6 rounded-xl border border-slate-700">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-3xl font-bold text-white mb-2">Level Browser</h2>
          <p className="text-slate-400">Play community creations or build your own.</p>
        </div>
        <button
          onClick={onCreateNew}
          className="flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold shadow-lg transition-transform hover:scale-105"
        >
          <Plus size={20} /> Create Level
        </button>
      </div>

      <div className="flex gap-4 mb-6">
        <div className="flex bg-slate-800 rounded-lg p-1">
          <button
            onClick={() => setFilter('all')}
            className={`flex items-center gap-2 px-4 py-2 rounded-md font-medium transition-colors ${filter === 'all' ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
          >
            <Globe size={16} /> Community
          </button>
          <button
            onClick={() => setFilter('mine')}
            disabled={!auth.currentUser}
            className={`flex items-center gap-2 px-4 py-2 rounded-md font-medium transition-colors disabled:opacity-50 ${filter === 'mine' ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
          >
            <User size={16} /> My Levels
          </button>
        </div>
        
        <div className="relative flex-1 max-w-md ml-auto">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="text"
            placeholder="Search levels..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-10 pr-4 py-2 text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-500"></div>
          </div>
        ) : filteredLevels.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-slate-500">
            <Globe size={48} className="mb-4 opacity-20" />
            <p className="text-lg">No levels found.</p>
            {filter === 'mine' && <p className="text-sm mt-2">Create one to get started!</p>}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredLevels.map(level => (
              <div key={level.id} className="bg-slate-800 border border-slate-700 rounded-xl p-5 hover:border-indigo-500/50 transition-colors group">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-xl font-bold text-white mb-1 truncate" title={level.name}>{level.name}</h3>
                    <p className="text-sm text-slate-400">by {level.authorName}</p>
                  </div>
                  <div className="px-2 py-1 bg-slate-900 rounded text-xs font-mono text-slate-500">
                    {level.gridWidth}x{level.gridHeight}
                  </div>
                </div>
                
                <div className="flex justify-between items-end mt-6">
                  <span className="text-xs text-slate-500">
                    {new Date(level.createdAt).toLocaleDateString()}
                  </span>
                  <button
                    onClick={() => onPlayLevel(level)}
                    className="flex items-center gap-2 px-4 py-2 bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white rounded-lg font-medium transition-colors"
                  >
                    <Play size={16} /> Play
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
