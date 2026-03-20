import React, { useState, useEffect } from 'react';
import { collection, query, getDocs, orderBy, where, deleteDoc, doc, getDoc } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { Level } from '../types';
import { Play, Trash2, Settings, User as UserIcon, Save } from 'lucide-react';

interface UserProfileProps {
  onPlayLevel: (level: Level) => void;
}

export const UserProfile: React.FC<UserProfileProps> = ({ onPlayLevel }) => {
  const [myLevels, setMyLevels] = useState<Level[]>([]);
  const [savedGames, setSavedGames] = useState<{ id: string, level: Level, savedAt: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMyData = async () => {
      if (!auth.currentUser) return;
      
      setLoading(true);
      try {
        // Fetch created levels
        const qLevels = query(collection(db, 'levels'), where('authorId', '==', auth.currentUser.uid), orderBy('createdAt', 'desc'));
        const levelsSnapshot = await getDocs(qLevels);
        const fetchedLevels: Level[] = [];
        levelsSnapshot.forEach((doc) => {
          fetchedLevels.push({ id: doc.id, ...doc.data() } as Level);
        });
        setMyLevels(fetchedLevels);

        // Fetch saved games
        const qSaved = query(collection(db, 'savedGames'), where('userId', '==', auth.currentUser.uid), orderBy('savedAt', 'desc'));
        const savedSnapshot = await getDocs(qSaved);
        const fetchedSavedGames: { id: string, level: Level, savedAt: string }[] = [];
        
        for (const savedDoc of savedSnapshot.docs) {
          const savedData = savedDoc.data();
          // Fetch the associated level
          const levelRef = doc(db, 'levels', savedData.levelId);
          const levelSnap = await getDoc(levelRef);
          if (levelSnap.exists()) {
            fetchedSavedGames.push({
              id: savedDoc.id,
              level: { id: levelSnap.id, ...levelSnap.data() } as Level,
              savedAt: savedData.savedAt
            });
          }
        }
        setSavedGames(fetchedSavedGames);

      } catch (error) {
        console.error("Error fetching user data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchMyData();
  }, []);

  const handleDeleteLevel = async (levelId: string) => {
    if (window.confirm("Are you sure you want to delete this level?")) {
      try {
        await deleteDoc(doc(db, 'levels', levelId));
        setMyLevels(prev => prev.filter(l => l.id !== levelId));
      } catch (error) {
        console.error("Error deleting level:", error);
        alert("Failed to delete level.");
      }
    }
  };

  if (!auth.currentUser) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-400">
        <UserIcon size={48} className="mb-4 opacity-50" />
        <p>Please log in to view your profile.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200 p-6 rounded-xl border border-slate-700 overflow-y-auto custom-scrollbar">
      <div className="flex items-center gap-6 mb-10">
        <div className="w-24 h-24 bg-indigo-600 rounded-full flex items-center justify-center text-4xl font-bold text-white shadow-lg">
          {auth.currentUser.displayName ? auth.currentUser.displayName.charAt(0).toUpperCase() : 'U'}
        </div>
        <div>
          <h2 className="text-3xl font-bold text-white mb-1">{auth.currentUser.displayName || 'Anonymous User'}</h2>
          <p className="text-slate-400">{auth.currentUser.email}</p>
        </div>
      </div>

      <div className="mb-8">
        <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
          <Settings size={20} /> Account Settings
        </h3>
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
          <p className="text-slate-400 mb-4">Manage your account preferences and data.</p>
          <button className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors text-sm font-medium">
            Edit Profile (Coming Soon)
          </button>
        </div>
      </div>

      <div className="mb-8">
        <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
          <Save size={20} /> Saved Games ({savedGames.length})
        </h3>
        
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
          </div>
        ) : savedGames.length === 0 ? (
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-8 text-center text-slate-400">
            <p>You don't have any saved games.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedGames.map(saved => (
              <div key={saved.id} className="bg-slate-800 border border-slate-700 rounded-xl p-5 hover:border-indigo-500/50 transition-colors group">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h4 className="text-lg font-bold text-white mb-1 truncate" title={saved.level.name}>{saved.level.name}</h4>
                    <p className="text-xs text-slate-500">Saved: {new Date(saved.savedAt).toLocaleDateString()}</p>
                  </div>
                  <div className="px-2 py-1 bg-slate-900 rounded text-xs font-mono text-slate-500">
                    {saved.level.gridWidth}x{saved.level.gridHeight}
                  </div>
                </div>
                
                <div className="flex justify-end mt-6">
                  <button
                    onClick={() => onPlayLevel(saved.level)}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600 hover:text-white rounded-lg font-medium transition-colors"
                  >
                    <Play size={16} /> Resume
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
          <Gamepad2 size={20} /> My Created Levels ({myLevels.length})
        </h3>
        
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
          </div>
        ) : myLevels.length === 0 ? (
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-8 text-center text-slate-400">
            <p>You haven't created any levels yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {myLevels.map(level => (
              <div key={level.id} className="bg-slate-800 border border-slate-700 rounded-xl p-5 hover:border-indigo-500/50 transition-colors group">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h4 className="text-lg font-bold text-white mb-1 truncate" title={level.name}>{level.name}</h4>
                    <p className="text-xs text-slate-500">{new Date(level.createdAt).toLocaleDateString()}</p>
                  </div>
                  <div className="px-2 py-1 bg-slate-900 rounded text-xs font-mono text-slate-500">
                    {level.gridWidth}x{level.gridHeight}
                  </div>
                </div>
                
                <div className="flex justify-between items-end mt-6">
                  <button
                    onClick={() => handleDeleteLevel(level.id!)}
                    className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                    title="Delete Level"
                  >
                    <Trash2 size={16} />
                  </button>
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
