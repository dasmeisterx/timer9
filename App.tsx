import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Play, 
  Pause, 
  Square, 
  Maximize2, 
  Minimize2, 
  Moon, 
  Sun, 
  CheckCircle2,
  Timer as TimerIcon,
  Volume2,
  VolumeX,
  Settings,
  ArrowLeft,
  RotateCcw
} from 'lucide-react';
import { AppState, TimerMode } from './types';

// --- Default Configuration ---
const DEFAULT_CONFIG = {
  workMinutes: 50,
  breakMinutes: 10,
  defaultSessions: 9
};

// --- Helper Components ---

const IconButton: React.FC<{ 
  onClick: () => void; 
  icon: React.ReactNode; 
  label?: string; 
  className?: string 
}> = ({ onClick, icon, label, className = "" }) => (
  <button 
    onClick={onClick}
    className={`p-3 rounded-full transition-all duration-200 active:scale-95 flex items-center justify-center gap-2 ${className}`}
    aria-label={label}
  >
    {icon}
    {label && <span className="font-medium">{label}</span>}
  </button>
);

const NumberInput: React.FC<{
  label: string;
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
}> = ({ label, value, onChange, min = 1, max = 99 }) => {
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value === '' ? 0 : parseInt(e.target.value, 10);
    onChange(isNaN(newValue) ? 0 : newValue);
  };

  const handleBlur = () => {
    let finalValue = value;
    if (value < min) finalValue = min;
    if (value > max) finalValue = max;
    if (finalValue !== value) onChange(finalValue);
  };

  return (
    <div className="flex flex-col gap-2 w-full">
      <label className="text-xs uppercase tracking-wider font-bold text-gray-400 dark:text-zinc-500">
        {label}
      </label>
      <div className="flex items-center gap-4 bg-gray-50 dark:bg-zinc-800/50 rounded-xl p-2 border border-gray-200 dark:border-zinc-700 focus-within:ring-2 focus-within:ring-gray-900 dark:focus-within:ring-white transition-all">
        <button 
          onClick={() => onChange(Math.max(min, value - 1))}
          className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-white dark:hover:bg-zinc-700 text-gray-500 dark:text-gray-400 transition-colors flex-shrink-0"
          tabIndex={-1}
        >
          -
        </button>
        <div className="flex-1 flex justify-center">
          <input
            type="number"
            value={value === 0 ? '' : value}
            onChange={handleInputChange}
            onBlur={handleBlur}
            className="w-full text-center bg-transparent border-none outline-none text-2xl font-medium text-gray-900 dark:text-white tabular-nums p-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
        </div>
        <button 
          onClick={() => onChange(Math.min(max, value + 1))}
          className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-white dark:hover:bg-zinc-700 text-gray-500 dark:text-gray-400 transition-colors flex-shrink-0"
          tabIndex={-1}
        >
          +
        </button>
      </div>
    </div>
  );
};

// --- Main App Component ---

const App: React.FC = () => {
  // --- State ---
  const [appState, setAppState] = useState<AppState>(AppState.LANDING);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSoundOn, setIsSoundOn] = useState(true);
  const [currentDate, setCurrentDate] = useState<string>("");

  // Configuration State with LocalStorage Persistence
  const [timerConfig, setTimerConfig] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('timerConfig');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          console.error("Failed to load config", e);
        }
      }
    }
    return DEFAULT_CONFIG;
  });
  
  // Timer State
  const [totalSessions, setTotalSessions] = useState(timerConfig.defaultSessions);
  const [currentSession, setCurrentSession] = useState(1);
  const [mode, setMode] = useState<TimerMode>(TimerMode.WORK);
  const [timeLeft, setTimeLeft] = useState(timerConfig.workMinutes * 60);
  const [isPaused, setIsPaused] = useState(false);
  
  // Refs
  const timerRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  // --- Audio Helper ---
  const playNotification = useCallback((type: 'tick' | 'alarm') => {
    if (!isSoundOn) return;

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;

      // Reuse context if possible, or create new. 
      // Note: Browsers require user interaction to resume context.
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContextClass();
      }
      const ctx = audioContextRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const now = ctx.currentTime;

      if (type === 'tick') {
        // Short high beep (A5 - 880Hz)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now); 
        
        // Envelope: Fast Attack -> Fast Decay
        // Increased volume: 0.05 -> 0.1
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.1, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

        osc.start(now);
        osc.stop(now + 0.1);

      } else if (type === 'alarm') {
        // Pleasant Chord (C Major: C6, E6)
        const notes = [1046.50, 1318.51]; // C6, E6
        
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          
          // Longer Envelope: Bell-like
          // Increased volume: 0.1 -> 0.2
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.2, now + 0.05 + (i * 0.05)); // Staggered attack
          gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);

          osc.start(now);
          osc.stop(now + 1.5);
        });
      }

    } catch (e) {
      console.error("Audio play failed", e);
    }
  }, [isSoundOn]);

  // --- Effects ---

  // Initialize Theme
  useEffect(() => {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setIsDarkMode(true);
    }
    
    // Set formatted date
    setCurrentDate(new Date().toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'long'
    }));
  }, []);

  // Apply Theme
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Handle Fullscreen Events
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
      if (document.fullscreenElement) {
        document.body.classList.add('fullscreen');
      } else {
        document.body.classList.remove('fullscreen');
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Save Config to LocalStorage
  useEffect(() => {
    localStorage.setItem('timerConfig', JSON.stringify(timerConfig));
  }, [timerConfig]);

  // Play Countdown Sound (Watch timeLeft)
  useEffect(() => {
    if (appState === AppState.RUNNING && !isPaused && timeLeft <= 10 && timeLeft > 0) {
      playNotification('tick');
    }
  }, [timeLeft, appState, isPaused, playNotification]);

  // Sync totalSessions with config when config changes (only in Landing/Settings)
  useEffect(() => {
    if (appState === AppState.LANDING || appState === AppState.SETTINGS) {
      setTotalSessions(timerConfig.defaultSessions);
    }
  }, [timerConfig.defaultSessions, appState]);

  // Timer Logic
  const tick = useCallback(() => {
    setTimeLeft((prev) => {
      if (prev <= 1) {
        // Timer Finished
        playNotification('alarm');
        
        if (mode === TimerMode.WORK) {
          // Work finished -> Start Break
          setMode(TimerMode.BREAK);
          return timerConfig.breakMinutes * 60;
        } else {
          // Break finished -> Next Session or Finish
          if (currentSession >= totalSessions) {
            setAppState(AppState.COMPLETED);
            return 0;
          } else {
            setCurrentSession((c) => c + 1);
            setMode(TimerMode.WORK);
            return timerConfig.workMinutes * 60;
          }
        }
      }
      return prev - 1;
    });
  }, [mode, currentSession, totalSessions, playNotification, timerConfig]);

  useEffect(() => {
    if (appState === AppState.RUNNING && !isPaused) {
      timerRef.current = window.setInterval(tick, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [appState, isPaused, tick]);

  // --- Handlers ---

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  };

  const toggleSound = () => {
    const newState = !isSoundOn;
    setIsSoundOn(newState);
    if (newState) {
      // Test sound
      try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          const ctx = new AudioContextClass();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.setValueAtTime(880, ctx.currentTime); 
          // Increased volume test: 0.05 -> 0.1
          gain.gain.setValueAtTime(0.1, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
          osc.start();
          osc.stop(ctx.currentTime + 0.1);
        }
      } catch (e) {}
    }
  };

  const startSession = () => {
    // Initialize audio context
    if (!audioContextRef.current) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        audioContextRef.current = new AudioContextClass();
      }
    }
    if (audioContextRef.current?.state === 'suspended') {
      audioContextRef.current.resume();
    }

    setAppState(AppState.RUNNING);
    setCurrentSession(1);
    setMode(TimerMode.WORK);
    setTimeLeft(timerConfig.workMinutes * 60);
    setIsPaused(false);
  };

  const stopSession = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setAppState(AppState.LANDING);
    setIsPaused(false);
    setTimeLeft(timerConfig.workMinutes * 60);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // --- Render Sections ---

  const renderHeader = () => (
    <>
      <div className="absolute top-0 left-0 p-6 z-50 animate-in fade-in slide-in-from-top-4 duration-700 pointer-events-none">
         <p className="text-sm sm:text-lg font-medium text-gray-500 dark:text-gray-400 font-mono tracking-tight opacity-80">
           {currentDate}
         </p>
      </div>
      <div className="absolute top-0 right-0 p-6 flex gap-4 z-50">
        {appState === AppState.LANDING && (
          <IconButton 
            onClick={() => setAppState(AppState.SETTINGS)} 
            icon={<Settings size={24} />}
            className="bg-white/10 hover:bg-black/5 dark:hover:bg-white/10 backdrop-blur-sm text-gray-800 dark:text-gray-200"
            label=""
          />
        )}
        <IconButton 
          onClick={() => setIsDarkMode(!isDarkMode)} 
          icon={isDarkMode ? <Sun size={24} /> : <Moon size={24} />}
          className="bg-white/10 hover:bg-black/5 dark:hover:bg-white/10 backdrop-blur-sm text-gray-800 dark:text-gray-200"
          label=""
        />
        <IconButton 
          onClick={toggleSound} 
          icon={isSoundOn ? <Volume2 size={24} /> : <VolumeX size={24} />}
          className="bg-white/10 hover:bg-black/5 dark:hover:bg-white/10 backdrop-blur-sm text-gray-800 dark:text-gray-200"
          label=""
        />
        <IconButton 
          onClick={toggleFullscreen} 
          icon={isFullscreen ? <Minimize2 size={24} /> : <Maximize2 size={24} />}
          className="bg-white/10 hover:bg-black/5 dark:hover:bg-white/10 backdrop-blur-sm text-gray-800 dark:text-gray-200"
          label=""
        />
      </div>
    </>
  );

  // --- VIEWS ---

  // SETTINGS VIEW
  if (appState === AppState.SETTINGS) {
    return (
       <div className="min-h-screen w-full flex flex-col items-center justify-center relative bg-gray-50 dark:bg-zinc-950 transition-colors duration-500">
        {renderHeader()}
        
        <div className="w-full max-w-md px-6 animate-in fade-in zoom-in duration-300">
          <div className="bg-white dark:bg-zinc-900/50 rounded-3xl p-8 shadow-xl shadow-gray-200/50 dark:shadow-black/50 border border-gray-100 dark:border-zinc-800 backdrop-blur-xl space-y-8">
            <div className="flex items-center gap-3 text-gray-900 dark:text-white mb-6">
              <Settings className="w-6 h-6" />
              <h2 className="text-2xl font-semibold">Settings</h2>
            </div>

            <div className="space-y-6">
              <NumberInput 
                label="Focus Time (min)"
                value={timerConfig.workMinutes}
                onChange={(val) => setTimerConfig(prev => ({ ...prev, workMinutes: val }))}
              />
              <NumberInput 
                label="Break Time (min)"
                value={timerConfig.breakMinutes}
                onChange={(val) => setTimerConfig(prev => ({ ...prev, breakMinutes: val }))}
              />
              <NumberInput 
                label="Default Sessions"
                value={timerConfig.defaultSessions}
                onChange={(val) => setTimerConfig(prev => ({ ...prev, defaultSessions: val }))}
                max={20}
              />
            </div>

            <div className="pt-4">
              <button
                onClick={() => setAppState(AppState.LANDING)}
                className="w-full py-4 rounded-xl bg-gray-900 hover:bg-black dark:bg-white dark:hover:bg-gray-200 text-white dark:text-black font-semibold text-lg transition-all duration-300 flex items-center justify-center gap-2"
              >
                <ArrowLeft size={20} />
                Save & Back
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // LANDING VIEW
  if (appState === AppState.LANDING) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center relative bg-gray-50 dark:bg-zinc-950 transition-colors duration-500">
        {renderHeader()}

        <div className="w-full max-w-md px-6 text-center space-y-12 animate-in fade-in zoom-in duration-500 mt-10 sm:mt-0">
          <div className="space-y-4">
            <h1 className="text-6xl font-light tracking-tight text-gray-900 dark:text-white">Hello.</h1>
            <p className="text-lg text-gray-500 dark:text-gray-400 font-light">
              Ready to focus? Set your goal for today.
            </p>
          </div>

          <div className="bg-white dark:bg-zinc-900/50 rounded-3xl p-8 shadow-xl shadow-gray-200/50 dark:shadow-black/50 border border-gray-100 dark:border-zinc-800 backdrop-blur-xl">
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-2">
                <label className="text-sm uppercase tracking-wider font-semibold text-gray-400 dark:text-zinc-500">
                  Total Sessions
                </label>
                <div className="flex items-center justify-center gap-4">
                  <button 
                    onClick={() => setTotalSessions(Math.max(1, totalSessions - 1))}
                    className="w-12 h-12 rounded-full border border-gray-200 dark:border-zinc-700 flex items-center justify-center text-xl hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors"
                  >
                    -
                  </button>
                  <span className="text-5xl font-medium w-24 text-center tabular-nums text-gray-900 dark:text-white">
                    {totalSessions}
                  </span>
                  <button 
                    onClick={() => setTotalSessions(totalSessions + 1)}
                    className="w-12 h-12 rounded-full border border-gray-200 dark:border-zinc-700 flex items-center justify-center text-xl hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors"
                  >
                    +
                  </button>
                </div>
                <p className="text-xs text-center text-gray-400 mt-2">
                  Total: {totalSessions * (timerConfig.workMinutes + timerConfig.breakMinutes) / 60 >= 1 
                    ? (totalSessions * (timerConfig.workMinutes + timerConfig.breakMinutes) / 60).toFixed(1) + ' hours' 
                    : (totalSessions * (timerConfig.workMinutes + timerConfig.breakMinutes)) + ' mins'} approx.
                  <br/>
                  ({timerConfig.workMinutes}m Focus + {timerConfig.breakMinutes}m Break)
                </p>
              </div>

              <button
                onClick={startSession}
                className="w-full py-5 rounded-2xl bg-gray-900 hover:bg-black dark:bg-white dark:hover:bg-gray-200 text-white dark:text-black font-semibold text-lg transition-all duration-300 transform hover:scale-[1.02] flex items-center justify-center gap-2"
              >
                <Play size={20} fill="currentColor" />
                Start Focus
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // COMPLETED VIEW
  if (appState === AppState.COMPLETED) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center relative bg-emerald-50 dark:bg-zinc-950 transition-colors duration-500">
        {renderHeader()}
        <div className="text-center space-y-8 animate-in zoom-in duration-700">
          <div className="inline-flex p-6 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 mb-4">
            <CheckCircle2 size={64} strokeWidth={1.5} />
          </div>
          <h1 className="text-5xl md:text-7xl font-semibold tracking-tight text-gray-900 dark:text-white">
            수고하셨습니다.
          </h1>
          <p className="text-xl text-gray-600 dark:text-gray-400">
            You have completed {totalSessions} sessions.
          </p>
          <button
            onClick={() => setAppState(AppState.LANDING)}
            className="mt-8 px-8 py-4 rounded-full border border-gray-300 dark:border-zinc-700 text-gray-900 dark:text-white hover:bg-white dark:hover:bg-zinc-800 transition-colors font-medium flex items-center gap-2 mx-auto"
          >
             <RotateCcw size={20} />
            Start New Cycle
          </button>
        </div>
      </div>
    );
  }

  // RUNNING STATE
  const currentDuration = mode === TimerMode.WORK ? (timerConfig.workMinutes * 60) : (timerConfig.breakMinutes * 60);
  const progressPercent = (currentDuration - timeLeft) / currentDuration * 100;
  const isWork = mode === TimerMode.WORK;

  return (
    <div className={`min-h-screen w-full flex flex-col items-center justify-center relative transition-colors duration-700 overflow-hidden ${
      isWork 
        ? 'bg-orange-50 dark:bg-zinc-950' 
        : 'bg-emerald-50 dark:bg-zinc-950'
    }`}>
      {renderHeader()}

      {/* Main Grid: Single column for portrait, Two columns for mobile landscape, Single column for Desktop (lg+) */}
      <div className="w-full max-w-6xl px-4 grid grid-cols-1 landscape:grid-cols-[1fr_auto] lg:landscape:grid-cols-1 landscape:gap-x-8 lg:landscape:gap-0 items-center justify-items-center">
        
        {/* Status Indicator */}
        <div className="flex flex-col items-center landscape:items-center lg:landscape:items-center gap-3 animate-in fade-in slide-in-from-bottom-4 duration-700 order-1 landscape:col-start-2 landscape:row-start-1 lg:landscape:col-auto lg:landscape:row-auto landscape:self-end lg:landscape:self-center landscape:mb-6 lg:landscape:mb-3">
           <div className={`px-4 py-1.5 rounded-full text-sm font-semibold tracking-wide uppercase border backdrop-blur-md ${
             isWork 
              ? 'bg-orange-100/50 border-orange-200 text-orange-700 dark:bg-orange-900/20 dark:border-orange-900/50 dark:text-orange-400' 
              : 'bg-emerald-100/50 border-emerald-200 text-emerald-700 dark:bg-emerald-900/20 dark:border-emerald-900/50 dark:text-emerald-400'
           }`}>
             {isWork ? 'Focus Time' : 'Break Time'}
           </div>
           <p className="text-gray-400 dark:text-zinc-600 font-medium tracking-wide text-center">
             SESSION {currentSession} / {totalSessions}
           </p>
        </div>

        {/* Timer Display */}
        <div className="relative z-10 order-2 landscape:col-start-1 landscape:row-start-1 landscape:row-span-2 lg:landscape:col-auto lg:landscape:row-auto lg:landscape:row-span-1">
          {/* Increased text size: text-[26vw] default, landscape uses vh to fit vertically, desktop uses large rem */}
          <h1 className={`text-[26vw] sm:text-[18rem] landscape:text-[40vh] lg:landscape:text-[18rem] leading-none font-medium tracking-tighter tabular-nums transition-colors duration-500 select-none ${
             isWork 
               ? 'text-gray-900 dark:text-white' 
               : 'text-emerald-600 dark:text-emerald-400'
          }`}>
            {formatTime(timeLeft)}
          </h1>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-8 z-20 mt-12 landscape:mt-0 lg:landscape:mt-12 order-3 landscape:col-start-2 landscape:row-start-2 lg:landscape:col-auto lg:landscape:row-auto landscape:self-start lg:landscape:self-center landscape:flex-col lg:landscape:flex-row landscape:items-center lg:landscape:items-center landscape:gap-4 lg:landscape:gap-8">
          <IconButton 
            onClick={() => setIsPaused(!isPaused)} 
            icon={isPaused ? <Play size={32} fill="currentColor" /> : <Pause size={32} fill="currentColor" />}
            className={`w-20 h-20 shadow-2xl transition-transform hover:scale-105 ${
              isWork
                ? 'bg-gray-900 text-white dark:bg-white dark:text-black'
                : 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-900'
            }`}
          />
          
          <button 
            onClick={stopSession}
            className="group flex flex-col landscape:flex-row lg:landscape:flex-row items-center gap-2 opacity-50 hover:opacity-100 transition-opacity"
          >
            <div className="p-4 rounded-full border-2 border-gray-300 dark:border-zinc-700 text-gray-400 dark:text-zinc-500 group-hover:border-red-500 group-hover:text-red-500 transition-colors">
              <Square size={20} fill="currentColor" />
            </div>
            <span className="text-xs font-semibold tracking-wider text-gray-400 dark:text-zinc-600 group-hover:text-red-500">STOP</span>
          </button>
        </div>
      </div>

      {/* Background Progress Bar (Bottom) */}
      <div className="absolute bottom-0 left-0 h-1.5 bg-gray-200 dark:bg-zinc-800 w-full">
        <div 
          className={`h-full transition-all duration-1000 ease-linear ${
            isWork ? 'bg-gray-900 dark:bg-white' : 'bg-emerald-500'
          }`}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

    </div>
  );
};

export default App;