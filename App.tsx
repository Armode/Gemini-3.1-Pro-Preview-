
import React, { useState, useEffect, useRef } from 'react';
import LZString from 'lz-string';
import { Message, Role, Mood, Level } from './types';
import { geminiService } from './services/gemini';
import ChatMessage from './components/ChatMessage';
import ChatInput from './components/ChatInput';
import { TerminalSimulator } from './components/TerminalSimulator';
import { WarpAnalysis } from './components/WarpAnalysis';
import { LevelBrowser } from './components/LevelBrowser';
import { LevelEditor } from './components/LevelEditor';
import { GamePlayer } from './components/GamePlayer';
import { UserProfile } from './components/UserProfile';
import { auth, loginWithGoogle, logout, db } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { LogIn, LogOut, Gamepad2, MessageSquare, User as UserIcon } from 'lucide-react';

export interface ViewConfig {
  density: 'comfortable' | 'compact';
  width: 'standard' | 'wide' | 'full';
}

type AppView = 'chat' | 'level-browser' | 'level-editor' | 'level-player' | 'profile';

const App: React.FC = () => {
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [currentView, setCurrentView] = useState<AppView>('chat');
  const [playingLevel, setPlayingLevel] = useState<Level | null>(null);

  const [messages, setMessages] = useState<Message[]>(() => {
    // 1. Check URL for shared chat
    const hash = window.location.hash;
    if (hash.startsWith('#shared=')) {
      try {
        const compressed = hash.replace('#shared=', '');
        const decompressed = LZString.decompressFromEncodedURIComponent(compressed);
        if (decompressed) {
          const parsed = JSON.parse(decompressed);
          // Clean up the URL so refreshing doesn't reset to shared state
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
          return parsed.map((msg: any) => ({
            ...msg,
            timestamp: new Date(msg.timestamp)
          }));
        }
      } catch (e) {
        console.error("Failed to load shared chat", e);
      }
    }

    // 2. Check localStorage
    const saved = localStorage.getItem('chat_history');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Rehydrate dates
        return parsed.map((msg: any) => ({
          ...msg,
          timestamp: new Date(msg.timestamp)
        }));
      } catch (e) {
        console.error("Failed to load chat history", e);
      }
    }
    return [
      {
        id: 'welcome',
        role: Role.MODEL,
        content: "Hello! I'm Gemini 3 Pro. How can I help you today?",
        timestamp: new Date(),
      }
    ];
  });
  const [isTyping, setIsTyping] = useState(false);
  const [viewConfig, setViewConfig] = useState<ViewConfig>({
    density: 'comfortable',
    width: 'standard'
  });
  const [showSettings, setShowSettings] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const [showWarpAnalysis, setShowWarpAnalysis] = useState(false);
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [mood, setMood] = useState<Mood>('dark');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        // Create user profile if it doesn't exist
        const userRef = doc(db, 'users', currentUser.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          await setDoc(userRef, {
            uid: currentUser.uid,
            displayName: currentUser.displayName || 'Anonymous User',
            email: currentUser.email || '',
            createdAt: new Date().toISOString()
          });
        }
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    localStorage.setItem('chat_history', JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    const checkKey = async () => {
      const aistudio = (window as any).aistudio;
      if (aistudio) {
        try {
          const selected = await aistudio.hasSelectedApiKey();
          setHasKey(selected);
        } catch (err) {
          console.error("Error checking API key status:", err);
          setHasKey(true);
        }
      } else {
        setHasKey(true);
      }
    };
    checkKey();
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping, viewConfig]);

  const handleOpenKeyDialog = async () => {
    const aistudio = (window as any).aistudio;
    if (aistudio) {
      try {
        await aistudio.openSelectKey();
        setHasKey(true);
      } catch (err) {
        console.error("Error opening key dialog:", err);
      }
    }
  };

  const handleMoodChange = (newMood: Mood) => {
    console.log("Agent setting mood to:", newMood);
    setMood(newMood);
  };

  const handleClearChat = () => {
    setMessages([messages[0]]);
    setShowClearConfirm(false);
  };

  const handleShare = () => {
    const json = JSON.stringify(messages);
    const compressed = LZString.compressToEncodedURIComponent(json);
    const url = `${window.location.origin}${window.location.pathname}#shared=${compressed}`;
    setShareLink(url);
  };

  const copyShareLink = () => {
    if (shareLink) {
      navigator.clipboard.writeText(shareLink).then(() => {
        alert("Link copied to clipboard!");
      }).catch(err => {
        console.error("Failed to copy link", err);
      });
    }
  };

  const handleExportChat = () => {
    const json = JSON.stringify(messages, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chat_history_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSendMessage = async (content: string) => {
    const userMessage: Message = {
      id: Date.now().toString(),
      role: Role.USER,
      content,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setIsTyping(true);

    const botMessageId = (Date.now() + 1).toString();
    const botMessage: Message = {
      id: botMessageId,
      role: Role.MODEL,
      content: '',
      timestamp: new Date(),
      isStreaming: true,
    };

    setMessages(prev => [...prev, botMessage]);

    try {
      let accumulatedResponse = '';
      // Pass the mood change callback to the service
      const stream = geminiService.sendMessageStream(messages, content, handleMoodChange);

      for await (const chunk of stream) {
        accumulatedResponse += chunk;
        setMessages(prev => 
          prev.map(msg => 
            msg.id === botMessageId 
              ? { ...msg, content: accumulatedResponse } 
              : msg
          )
        );
      }
      
      setMessages(prev => 
        prev.map(msg => 
          msg.id === botMessageId 
            ? { ...msg, isStreaming: false } 
            : msg
        )
      );
    } catch (error: any) {
      console.error("Chat Error:", error);

      let rawErrorMessage = "";
      let errorCode = 0;
      let errorStatus = "";

      if (error && typeof error === 'object') {
        if (error.error) {
           rawErrorMessage = error.error.message || "";
           errorCode = error.error.code;
           errorStatus = error.error.status;
        } else if (error.message) {
           rawErrorMessage = error.message;
        } else {
           rawErrorMessage = JSON.stringify(error);
        }
      } else {
        rawErrorMessage = String(error);
      }

      try {
        const parsed = JSON.parse(rawErrorMessage);
        if (parsed && parsed.error) {
          rawErrorMessage = parsed.error.message || rawErrorMessage;
          errorCode = parsed.error.code || errorCode;
          errorStatus = parsed.error.status || errorStatus;
        }
      } catch (e) {
        // Not a JSON string, ignore
      }

      const isEntityNotFoundError = rawErrorMessage.includes("Requested entity was not found");
      const isQuotaError = 
        errorCode === 429 || 
        errorStatus === 'RESOURCE_EXHAUSTED' || 
        rawErrorMessage.toLowerCase().includes('quota') || 
        rawErrorMessage.includes('429');
      const isAuthError = errorCode === 401 || errorCode === 403 || rawErrorMessage.toLowerCase().includes('unauthorized') || rawErrorMessage.toLowerCase().includes('forbidden') || rawErrorMessage.toLowerCase().includes('api_key_invalid');
      const isNetworkError = rawErrorMessage.toLowerCase().includes('network') || rawErrorMessage.toLowerCase().includes('fetch') || rawErrorMessage.toLowerCase().includes('failed to fetch');
      const isServerError = errorCode >= 500 || rawErrorMessage.toLowerCase().includes('internal server error') || rawErrorMessage.toLowerCase().includes('service unavailable');
      const isBadRequest = errorCode === 400 || rawErrorMessage.toLowerCase().includes('bad request');

      let userDisplayMessage = "Sorry, I encountered an error. Please try again.";
      
      if (isQuotaError) {
        userDisplayMessage = "⚠️ **Quota Exceeded**\n\nThe API key has exceeded its rate limit or quota. This often happens with shared keys.\n\nPlease click **Update API Key** in the top right (or use the popup) to use your own Google Cloud Project key with billing enabled.";
      } else if (isEntityNotFoundError) {
        userDisplayMessage = "API Key error. Please re-select your key.";
      } else if (isAuthError) {
        userDisplayMessage = "⚠️ **Authentication Error**\n\nYour API key is invalid or lacks the necessary permissions. Please click **Update API Key** to provide a valid key.";
      } else if (isNetworkError) {
        userDisplayMessage = "⚠️ **Network Error**\n\nUnable to connect to the server. Please check your internet connection and try again.";
      } else if (isServerError) {
        userDisplayMessage = "⚠️ **Server Error**\n\nThe Gemini API is currently experiencing issues. Please try again later.";
      } else if (isBadRequest) {
        userDisplayMessage = "⚠️ **Bad Request**\n\nThe request was invalid. This might be due to an unsupported parameter, too much context, or an invalid prompt.";
      } else if (rawErrorMessage) {
        userDisplayMessage = `⚠️ **Error**\n\n${rawErrorMessage}`;
      }

      // Automatically trigger key selection for auth/quota issues
      if (isEntityNotFoundError || isQuotaError || isAuthError) {
        setHasKey(false);
        const aistudio = (window as any).aistudio;
        if (aistudio) {
          try {
            await aistudio.openSelectKey();
            setHasKey(true);
          } catch (err) {
            console.error("Error opening key dialog:", err);
            // If the user cancels the dialog, hasKey remains false (showing landing page)
            // or we could optimistically set it true to show chat.
            // Leaving false ensures they deal with the key issue.
          }
        }
      }

      setMessages(prev => 
        prev.map(msg => 
          msg.id === botMessageId 
            ? { ...msg, content: userDisplayMessage, isStreaming: false } 
            : msg
        )
      );
    } finally {
      setIsTyping(false);
    }
  };

  const getContainerMaxWidth = () => {
    switch(viewConfig.width) {
      case 'wide': return 'max-w-6xl';
      case 'full': return 'max-w-none mx-4';
      default: return 'max-w-4xl';
    }
  };

  // Theme Classes Logic
  const isLight = mood === 'light';
  const bgClass = isLight ? 'bg-slate-50' : 'bg-slate-950';
  const headerClass = isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800';
  const textClass = isLight ? 'text-slate-800' : 'text-slate-200';
  const subTextClass = isLight ? 'text-slate-500' : 'text-slate-400';
  const buttonHoverClass = isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800';
  const inputContainerClass = isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800';
  const settingsBgClass = isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-700';

  if (hasKey === false) {
    return (
      <div className={`flex flex-col items-center justify-center h-[100dvh] p-6 text-center ${bgClass}`}>
        <div className="w-20 h-20 bg-indigo-600 rounded-2xl flex items-center justify-center mb-8 shadow-2xl shadow-indigo-500/20">
          <i className="fas fa-robot text-white text-4xl"></i>
        </div>
        <h1 className={`text-3xl font-bold mb-4 ${isLight ? 'text-slate-900' : 'text-white'}`}>Gemini Pro Workspace</h1>
        <p className={`${subTextClass} max-w-md mb-8 leading-relaxed`}>
          To provide the best experience and avoid shared quota limits, please connect your own Google Cloud API key with a paid project.
        </p>
        <button 
          onClick={handleOpenKeyDialog}
          className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-4 px-8 rounded-xl transition-all duration-200 shadow-lg shadow-indigo-600/30 flex items-center space-x-3"
        >
          <i className="fas fa-key"></i>
          <span>Select API Key</span>
        </button>
        <a 
          href="https://ai.google.dev/gemini-api/docs/billing" 
          target="_blank" 
          rel="noopener noreferrer"
          className={`mt-6 ${subTextClass} hover:text-indigo-500 text-sm transition-colors flex items-center`}
        >
          Learn about billing and API keys <i className="fas fa-external-link-alt ml-2 text-xs"></i>
        </a>
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-[100dvh] transition-colors duration-500 ${bgClass}`}>
      {/* Header */}
      <header className={`flex items-center justify-between px-4 sm:px-6 py-3 border-b shrink-0 relative z-50 transition-colors duration-500 ${headerClass}`}>
        <div className="flex items-center space-x-3 overflow-hidden">
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-indigo-600 rounded-lg flex items-center justify-center shrink-0">
            <i className="fas fa-robot text-white text-lg sm:text-xl"></i>
          </div>
          <div className="min-w-0">
            <h1 className={`text-base sm:text-lg font-bold leading-tight truncate ${textClass}`}>Gemini 3 Pro</h1>
            <div className="flex items-center">
              <span className={`w-2 h-2 ${hasKey ? 'bg-green-500' : 'bg-yellow-500'} rounded-full mr-2 shrink-0`}></span>
              <span className={`text-xs ${subTextClass} truncate`}>{hasKey ? 'System Ready' : 'Key Needed'}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center space-x-2 sm:space-x-4">
          {/* Navigation */}
          <button
            onClick={() => setCurrentView('chat')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-medium transition-colors ${currentView === 'chat' ? 'bg-indigo-600 text-white' : `${subTextClass} ${buttonHoverClass}`}`}
          >
            <MessageSquare size={16} /> Chat
          </button>
          <button
            onClick={() => setCurrentView('level-browser')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-medium transition-colors ${currentView === 'level-browser' ? 'bg-indigo-600 text-white' : `${subTextClass} ${buttonHoverClass}`}`}
          >
            <Gamepad2 size={16} /> Levels
          </button>

          {/* Auth */}
          {user ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentView('profile')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-medium transition-colors ${currentView === 'profile' ? 'bg-indigo-600 text-white' : `${subTextClass} ${buttonHoverClass}`}`}
                title="Profile"
              >
                <UserIcon size={16} /> Profile
              </button>
              <button
                onClick={logout}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-medium transition-colors ${subTextClass} ${buttonHoverClass}`}
                title={`Logged in as ${user.displayName || user.email}`}
              >
                <LogOut size={16} /> Logout
              </button>
            </div>
          ) : (
            <button
              onClick={loginWithGoogle}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg font-medium transition-colors ${subTextClass} ${buttonHoverClass}`}
            >
              <LogIn size={16} /> Login
            </button>
          )}

           {/* Display Settings Toggle */}
           <div className="relative">
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={`${subTextClass} hover:text-indigo-500 transition-colors p-2 rounded-lg ${buttonHoverClass}`}
              title="Display Settings"
            >
              <i className="fas fa-sliders-h"></i>
            </button>
            
            {showSettings && (
              <div className={`absolute right-0 top-full mt-2 w-64 border rounded-xl shadow-2xl p-4 space-y-4 ${settingsBgClass}`}>
                <div>
                  <label className={`text-xs ${subTextClass} uppercase font-semibold tracking-wider mb-2 block`}>Density</label>
                  <div className={`flex p-1 rounded-lg border ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'}`}>
                    <button 
                      onClick={() => setViewConfig(c => ({...c, density: 'comfortable'}))}
                      className={`flex-1 text-xs py-1.5 rounded-md transition-all ${viewConfig.density === 'comfortable' ? 'bg-indigo-600 text-white shadow-md' : `${subTextClass} hover:${textClass}`}`}
                    >
                      Comfortable
                    </button>
                    <button 
                      onClick={() => setViewConfig(c => ({...c, density: 'compact'}))}
                      className={`flex-1 text-xs py-1.5 rounded-md transition-all ${viewConfig.density === 'compact' ? 'bg-indigo-600 text-white shadow-md' : `${subTextClass} hover:${textClass}`}`}
                    >
                      Compact
                    </button>
                  </div>
                </div>
                <div>
                  <label className={`text-xs ${subTextClass} uppercase font-semibold tracking-wider mb-2 block`}>Width</label>
                  <div className={`grid grid-cols-3 gap-1 p-1 rounded-lg border ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'}`}>
                    <button 
                      onClick={() => setViewConfig(c => ({...c, width: 'standard'}))}
                      className={`text-xs py-1.5 rounded-md transition-all ${viewConfig.width === 'standard' ? 'bg-indigo-600 text-white shadow-md' : `${subTextClass} hover:${textClass}`}`}
                    >
                      Std
                    </button>
                    <button 
                      onClick={() => setViewConfig(c => ({...c, width: 'wide'}))}
                      className={`text-xs py-1.5 rounded-md transition-all ${viewConfig.width === 'wide' ? 'bg-indigo-600 text-white shadow-md' : `${subTextClass} hover:${textClass}`}`}
                    >
                      Wide
                    </button>
                    <button 
                      onClick={() => setViewConfig(c => ({...c, width: 'full'}))}
                      className={`text-xs py-1.5 rounded-md transition-all ${viewConfig.width === 'full' ? 'bg-indigo-600 text-white shadow-md' : `${subTextClass} hover:${textClass}`}`}
                    >
                      Full
                    </button>
                  </div>
                </div>
              </div>
            )}
            
            {/* Backdrop for settings */}
            {showSettings && (
              <div className="fixed inset-0 z-[-1]" onClick={() => setShowSettings(false)}></div>
            )}
           </div>

          <button 
            onClick={handleOpenKeyDialog}
            className={`${subTextClass} hover:text-indigo-500 transition-colors text-sm font-medium border ${isLight ? 'border-slate-300' : 'border-slate-700'} px-3 py-1.5 rounded-lg hover:border-indigo-500/50 hidden sm:block`}
          >
            <i className="fas fa-key mr-2"></i> Update API Key
          </button>
          <button 
            onClick={() => setShowWarpAnalysis(true)}
            className={`${subTextClass} hover:text-blue-500 transition-colors text-sm font-medium p-2 sm:p-0`}
            title="Warp Theory Analysis"
          >
            <i className="fas fa-space-shuttle sm:mr-2"></i> <span className="hidden sm:inline">Analysis</span>
          </button>
          <button 
            id="run-simulator-btn"
            onClick={() => setShowTerminal(true)}
            className={`${subTextClass} hover:text-green-500 transition-colors text-sm font-medium p-2 sm:p-0`}
            title="Run ARM Simulator"
          >
            <i className="fas fa-terminal sm:mr-2"></i> <span className="hidden sm:inline">Run</span>
          </button>
          <button 
            onClick={() => setShowClearConfirm(true)}
            className={`${subTextClass} hover:${textClass} transition-colors text-sm font-medium p-2 sm:p-0`}
            title="Clear Chat"
          >
            <i className="fas fa-trash-alt sm:mr-2"></i> <span className="hidden sm:inline">Clear</span>
          </button>
          <button 
            onClick={handleShare}
            className={`${subTextClass} hover:text-indigo-500 transition-colors text-sm font-medium p-2 sm:p-0`}
            title="Share Chat"
          >
            <i className="fas fa-share-alt sm:mr-2"></i> <span className="hidden sm:inline">Share</span>
          </button>
          <button 
            onClick={handleExportChat}
            className={`${subTextClass} hover:text-indigo-500 transition-colors text-sm font-medium p-2 sm:p-0`}
            title="Export Chat"
          >
            <i className="fas fa-download sm:mr-2"></i> <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {currentView === 'chat' && (
        <>
          <main 
            ref={scrollRef}
            className={`flex-1 overflow-y-auto custom-scrollbar p-2 sm:p-4 md:p-8 space-y-4 sm:space-y-6 ${viewConfig.density === 'compact' ? 'text-sm' : ''}`}
            onClick={() => setShowSettings(false)}
          >
            <div className={`${getContainerMaxWidth()} mx-auto space-y-4 sm:space-y-8 transition-all duration-300`}>
              {messages.map((message) => (
                <ChatMessage key={message.id} message={message} density={viewConfig.density} mood={mood} />
              ))}
              
              {/* Typing Indicator */}
              {isTyping && messages.length > 0 && messages[messages.length - 1].role === Role.MODEL && !messages[messages.length - 1].content && (
                 <div className="flex items-start space-x-3 sm:space-x-4">
                    <div className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-800 border-slate-700'}`}>
                       <i className={`fas fa-robot text-xs ${isLight ? 'text-indigo-600' : 'text-white'}`}></i>
                    </div>
                    <div className={`border px-4 py-3 rounded-2xl rounded-tl-none text-sm flex items-center space-x-1.5 h-[46px] ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'}`}>
                       <div className={`w-1.5 h-1.5 rounded-full animate-bounce ${isLight ? 'bg-slate-400' : 'bg-slate-500'}`} style={{ animationDelay: '0ms' }}></div>
                       <div className={`w-1.5 h-1.5 rounded-full animate-bounce ${isLight ? 'bg-slate-400' : 'bg-slate-500'}`} style={{ animationDelay: '150ms' }}></div>
                       <div className={`w-1.5 h-1.5 rounded-full animate-bounce ${isLight ? 'bg-slate-400' : 'bg-slate-500'}`} style={{ animationDelay: '300ms' }}></div>
                    </div>
                 </div>
              )}
            </div>
          </main>

          {/* Input Area */}
          <div className={`p-2 sm:p-4 md:p-6 border-t shrink-0 transition-colors duration-500 ${inputContainerClass}`}>
            <div className={`${getContainerMaxWidth()} mx-auto transition-all duration-300`}>
              <ChatInput onSend={handleSendMessage} disabled={isTyping} density={viewConfig.density} mood={mood} />
              <p className={`text-center text-[10px] sm:text-xs mt-3 sm:mt-4 px-2 ${subTextClass}`}>
                Gemini may display inaccurate info, including about people, so double-check its responses.
              </p>
            </div>
          </div>
        </>
      )}

      {currentView === 'level-browser' && (
        <main className="flex-1 overflow-hidden p-4 md:p-8">
          <div className={`${getContainerMaxWidth()} mx-auto h-full`}>
            <LevelBrowser 
              onCreateNew={() => setCurrentView('level-editor')}
              onPlayLevel={(level) => {
                setPlayingLevel(level);
                setCurrentView('level-player');
              }}
            />
          </div>
        </main>
      )}

      {currentView === 'level-editor' && (
        <main className="flex-1 overflow-hidden p-4 md:p-8">
          <div className={`${getContainerMaxWidth()} mx-auto h-full`}>
            <LevelEditor 
              onBack={() => setCurrentView('level-browser')}
              onTestLevel={(level) => {
                setPlayingLevel(level);
                setCurrentView('level-player');
              }}
            />
          </div>
        </main>
      )}

      {currentView === 'level-player' && playingLevel && (
        <main className="flex-1 overflow-hidden p-4 md:p-8">
          <div className={`${getContainerMaxWidth()} mx-auto h-full`}>
            <GamePlayer 
              level={playingLevel}
              onBack={() => setCurrentView('level-browser')}
            />
          </div>
        </main>
      )}

      {currentView === 'profile' && (
        <main className="flex-1 overflow-hidden p-4 md:p-8">
          <div className={`${getContainerMaxWidth()} mx-auto h-full`}>
            <UserProfile 
              onPlayLevel={(level) => {
                setPlayingLevel(level);
                setCurrentView('level-player');
              }}
            />
          </div>
        </main>
      )}

      {/* Clear Chat Confirmation Dialog */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className={`w-full max-w-sm p-6 rounded-2xl shadow-2xl border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-700'}`}>
            <h3 className={`text-lg font-bold mb-2 ${textClass}`}>Clear Chat?</h3>
            <p className={`text-sm mb-6 ${subTextClass}`}>
              Are you sure you want to clear the current conversation? This action cannot be undone.
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setShowClearConfirm(false)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${isLight ? 'text-slate-600 hover:bg-slate-100' : 'text-slate-300 hover:bg-slate-800'}`}
              >
                Cancel
              </button>
              <button
                onClick={handleClearChat}
                className="px-4 py-2 text-sm font-medium text-white bg-red-500 hover:bg-red-600 rounded-lg transition-colors shadow-sm shadow-red-500/20"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Chat Dialog */}
      {shareLink && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className={`w-full max-w-lg p-6 rounded-2xl shadow-2xl border ${isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-700'}`}>
            <div className="flex justify-between items-center mb-4">
              <h3 className={`text-lg font-bold ${textClass}`}>Share Conversation</h3>
              <button onClick={() => setShareLink(null)} className={`${subTextClass} hover:${textClass}`}>
                <i className="fas fa-times"></i>
              </button>
            </div>
            <p className={`text-sm mb-4 ${subTextClass}`}>
              Anyone with this link will be able to view and continue this conversation.
            </p>
            <div className={`flex items-center space-x-2 p-2 rounded-lg border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'}`}>
              <input 
                type="text" 
                readOnly 
                value={shareLink} 
                className={`flex-1 bg-transparent border-none outline-none text-sm ${textClass}`}
              />
              <button
                onClick={copyShareLink}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-600 rounded-lg transition-colors shadow-sm"
              >
                Copy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ARM Terminal Simulator */}
      {showTerminal && (
        <TerminalSimulator onClose={() => setShowTerminal(false)} />
      )}

      {/* Warp Theory Analysis */}
      {showWarpAnalysis && (
        <WarpAnalysis onClose={() => setShowWarpAnalysis(false)} />
      )}
    </div>
  );
};

export default App;
