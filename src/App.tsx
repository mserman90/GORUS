/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { 
  Radar, 
  ShieldAlert, 
  Plane, 
  Activity, 
  Map as MapIcon, 
  Cpu, 
  Volume2, 
  Camera, 
  Search, 
  ChevronRight, 
  AlertTriangle, 
  Info,
  ExternalLink,
  RefreshCw,
  Terminal,
  Layers,
  Play,
  Pause,
  RotateCcw,
  Moon,
  Sun
} from "lucide-react";
import { 
  ScatterChart, 
  Scatter, 
  XAxis, 
  YAxis, 
  ZAxis, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  ReferenceArea,
  LineChart,
  Line,
  AreaChart,
  Area
} from "recharts";
import { motion, AnimatePresence } from "motion/react";
import ReactMarkdown from "react-markdown";
import { cn } from "@/src/lib/utils";
import * as gemini from "@/src/lib/gemini";
import MapView from "@/src/components/MapView";

// ═══════════════════════════════════════════════════════════════
//  CONSTANTS
// ═══════════════════════════════════════════════════════════════

const THREAT_LEVELS = {
  CRITICAL: { color: "var(--accent-threat)", bg: "rgba(var(--accent-threat-rgb), 0.1)", label: "CRITICAL" },
  HIGH:     { color: "var(--accent-warning)", bg: "rgba(var(--accent-warning-rgb), 0.1)", label: "HIGH" },
  MEDIUM:   { color: "var(--accent-info)", bg: "rgba(var(--accent-info-rgb), 0.1)", label: "MEDIUM" },
  LOW:      { color: "var(--accent-success)", bg: "rgba(var(--accent-success-rgb), 0.1)", label: "LOW" },
};

// ═══════════════════════════════════════════════════════════════
//  COMPONENTS
// ═══════════════════════════════════════════════════════════════

const Header = ({ time, isReplayMode, setIsReplayMode, tacticalHistory, replayIndex, setReplayIndex, isReplayPaused, setIsReplayPaused, theme, toggleTheme }: any) => (
  <header className="sticky top-0 z-50 bg-[var(--bg-panel)] border-b border-[var(--border-main)] px-4 py-2 flex items-center justify-between backdrop-blur-md bg-opacity-80">
    <div className="flex items-center gap-3">
      <div className="w-3 h-3 bg-[var(--accent-main)] shadow-[0_0_12px_var(--accent-main)] rotate-45" />
      <h1 className="text-[var(--accent-main)] font-bold text-sm tracking-[0.2em] font-mono">TURKSKY INTEL DASHBOARD</h1>
      <span className="text-[var(--text-muted)] text-[10px] font-mono">v3.0.1-STABLE</span>
    </div>

    <div className="flex items-center gap-4">
      {/* Theme Toggle */}
      <button 
        onClick={toggleTheme}
        className="p-2 rounded-full hover:bg-[var(--border-main)] text-[var(--text-main)] transition-colors border border-[var(--border-main)] glass"
        title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      >
        {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
      </button>

      {/* Replay Controls */}
      <div className="flex items-center gap-4 bg-[var(--bg-card)] border border-[var(--border-main)] px-3 py-1 rounded glass">
        <button 
          onClick={() => {
            if (!isReplayMode && tacticalHistory.length === 0) return;
            setIsReplayMode(!isReplayMode);
            if (!isReplayMode) {
              setReplayIndex(tacticalHistory.length - 1);
              setIsReplayPaused(true);
            }
          }}
          disabled={!isReplayMode && tacticalHistory.length === 0}
          className={cn(
            "text-[10px] font-mono px-2 py-0.5 rounded transition-all",
            isReplayMode ? "bg-[var(--accent-warning)] text-white" : "text-[var(--text-muted)] hover:text-[var(--accent-warning)] disabled:opacity-30"
          )}
        >
          {isReplayMode ? "EXIT REPLAY" : "REPLAY MODE"}
        </button>
        
        {isReplayMode && (
          <div className="flex items-center gap-3 border-l border-[var(--border-main)] pl-3">
            <button onClick={() => setIsReplayPaused(!isReplayPaused)} className="text-[var(--accent-main)] hover:text-white">
              {isReplayPaused ? <Play size={14} /> : <Pause size={14} />}
            </button>
            
            <div className="relative flex items-center">
              <input 
                type="range" 
                min="0" 
                max={Math.max(0, tacticalHistory.length - 1)} 
                value={replayIndex} 
                onChange={(e) => {
                  setReplayIndex(parseInt(e.target.value));
                  setIsReplayPaused(true);
                }}
                className="w-48 h-1 bg-[var(--border-main)] rounded-lg appearance-none cursor-pointer accent-[var(--accent-warning)] relative z-10"
              />
              {/* High Priority Markers */}
              <div className="absolute left-0 right-0 h-1 flex items-center pointer-events-none px-[2px]">
                {tacticalHistory.map((snap: any, idx: number) => (
                  snap.isHighPriority && (
                    <div 
                      key={idx}
                      className="absolute w-1 h-2 bg-[var(--accent-threat)] rounded-full opacity-60"
                      style={{ left: `${(idx / (tacticalHistory.length - 1)) * 100}%` }}
                    />
                  )
                ))}
              </div>
            </div>

            <button 
              onClick={() => {
                const nextThreatIdx = tacticalHistory.findIndex((snap: any, idx: number) => idx > replayIndex && snap.isHighPriority);
                if (nextThreatIdx !== -1) {
                  setReplayIndex(nextThreatIdx);
                  setIsReplayPaused(true);
                } else {
                  // Wrap around to the first threat
                  const firstThreatIdx = tacticalHistory.findIndex((snap: any) => snap.isHighPriority);
                  if (firstThreatIdx !== -1) {
                    setReplayIndex(firstThreatIdx);
                    setIsReplayPaused(true);
                  }
                }
              }}
              className="text-[var(--accent-threat)] hover:text-white flex items-center gap-1 text-[9px] font-mono"
              title="Jump to Next Threat"
            >
              <ChevronRight size={12} />
              NEXT_THREAT
            </button>

            <div className="flex flex-col">
              <span className="text-[10px] font-mono text-[var(--text-main)] w-16">
                {tacticalHistory[replayIndex] ? new Date(tacticalHistory[replayIndex].timestamp).toLocaleTimeString() : "--:--:--"}
              </span>
              <span className="text-[8px] font-mono text-[var(--text-muted)]">
                {tacticalHistory[replayIndex] ? `-${Math.round((Date.now() - tacticalHistory[replayIndex].timestamp) / 1000)}s` : ""}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-4 font-mono">
        <div className="flex items-center gap-2">
          <span className="text-[var(--text-muted)] text-[10px]">UTC</span>
          <span className="text-[var(--text-main)] text-xs">{time.toISOString().replace("T", " ").substring(0, 19)}Z</span>
        </div>
        <div className={cn("w-2 h-2 rounded-full shadow-[0_0_8px]", isReplayMode ? "bg-[var(--accent-warning)] shadow-[var(--accent-warning)]" : "bg-[var(--accent-success)] animate-pulse shadow-[var(--accent-success)]")} />
      </div>
    </div>
  </header>
);

const StatCard = ({ label, value, color, icon: Icon }: any) => (
  <div className="bg-[var(--bg-card)] border border-[var(--border-main)] p-3 flex flex-col gap-1 min-w-[140px] glass transition-all duration-300">
    <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] font-mono uppercase tracking-wider">
      <span>{label}</span>
      <Icon size={12} className="opacity-50" />
    </div>
    <div className="text-xl font-bold font-mono" style={{ color }}>
      {value}
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════════
//  MAIN APP
// ═══════════════════════════════════════════════════════════════

export default function App() {
  const [time, setTime] = useState(new Date());
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [activeTab, setActiveTab] = useState("radar");
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraAnalysis, setCameraAnalysis] = useState<any>(null);
  const [isAnalyzingCamera, setIsAnalyzingCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [aircraft, setAircraft] = useState<any[]>([]);

  // Theme effect
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = () => setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  const [newThreats, setNewThreats] = useState<Record<string, number>>({});
  const [selectedAircraft, setSelectedAircraft] = useState<any>(null);
  const [flightDetails, setFlightDetails] = useState<any>(null);
  const [isFetchingFlightDetails, setIsFetchingFlightDetails] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<string>("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [satelliteImg, setSatelliteImg] = useState<string | null>(null);
  const [isGeneratingImg, setIsGeneratingImg] = useState(false);
  const [isBriefing, setIsBriefing] = useState(false);
  const [osintIntel, setOsintIntel] = useState<any>(null);
  const [isFetchingOsint, setIsFetchingOsint] = useState(false);
  const [historyIntel, setHistoryIntel] = useState<any>(null);
  const [isFetchingHistory, setIsFetchingHistory] = useState(false);
  const [predictedPaths, setPredictedPaths] = useState<Record<string, { lat: number; lon: number; timestamp: string }[]>>({});
  const [isPredicting, setIsPredicting] = useState<Record<string, boolean>>({});
  const [groundingLinks, setGroundingLinks] = useState<any[]>([]);
  const [tacticalHistory, setTacticalHistory] = useState<any[]>([]);
  const [isReplayMode, setIsReplayMode] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const [isReplayPaused, setIsReplayPaused] = useState(true);
  const [dataMeta, setDataMeta] = useState<any>({ source: "CONNECTING...", status: "PENDING" });
  const [customZones, setCustomZones] = useState<any[]>([]);
  const [isZoneMode, setIsZoneMode] = useState(false);
  const [zoneAlerts, setZoneAlerts] = useState<Record<string, string[]>>({}); // zoneId -> [acId, ...]
  const socketRef = useRef<WebSocket | null>(null);

  // Constants for prioritization
  const ANKARA_COORDS = { lat: 39.9334, lon: 32.8597 };

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  // Audio Context for alerts
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playAlertSound = (type: "ENTRY" | "EXIT") => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioCtxRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = type === "ENTRY" ? "square" : "sine";
    osc.frequency.setValueAtTime(type === "ENTRY" ? 440 : 220, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(type === "ENTRY" ? 880 : 110, ctx.currentTime + 0.1);
    
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  };

  // Zone Entry/Exit Detection
  useEffect(() => {
    if (aircraft.length === 0 || customZones.length === 0) return;

    const newAlerts: Record<string, string[]> = {};
    
    customZones.forEach(zone => {
      const currentContacts = aircraft
        .filter(ac => calculateDistance(ac.lat, ac.lon, zone.lat, zone.lon) <= zone.radius)
        .map(ac => ac.id);
      
      const previousContacts = zoneAlerts[zone.id] || [];
      
      // Check for entries
      currentContacts.forEach(acId => {
        if (!previousContacts.includes(acId)) {
          console.log(`ZONE_ENTRY: ${acId} entered ${zone.label}`);
          playAlertSound("ENTRY");
        }
      });
      
      // Check for exits
      previousContacts.forEach(acId => {
        if (!currentContacts.includes(acId)) {
          console.log(`ZONE_EXIT: ${acId} left ${zone.label}`);
          playAlertSound("EXIT");
        }
      });

      newAlerts[zone.id] = currentContacts;
    });

    setZoneAlerts(newAlerts);
  }, [aircraft, customZones]);

  const handleMapClick = (lat: number, lon: number) => {
    if (!isZoneMode) return;
    const newZone = {
      id: `zone-${Date.now()}`,
      lat,
      lon,
      radius: 25, // Default 25km
      label: `ZONE_${customZones.length + 1}`
    };
    setCustomZones(prev => [...prev, newZone]);
    setIsZoneMode(false);
  };

  const handleRemoveZone = (id: string) => {
    setCustomZones(prev => prev.filter(z => z.id !== id));
  };

  const prioritizedThreats = useMemo(() => {
    return aircraft
      .map(a => {
        let score = 0;
        const dist = calculateDistance(a.lat, a.lon, ANKARA_COORDS.lat, ANKARA_COORDS.lon);
        
        if (a.sqk === "7700") score += 100;
        if (a.alt < 1000) score += 30;
        if (a.callsign === "UNKN") score += 20;
        if (a.vel > 450) score += 15;
        
        // Proximity score (inverse distance)
        score += Math.max(0, 50 - (dist / 10));

        let level = "LOW";
        if (score > 120) level = "CRITICAL";
        else if (score > 70) level = "HIGH";
        else if (score > 40) level = "MEDIUM";

        return { ...a, score, dist, level };
      })
      .sort((a, b) => b.score - a.score)
      .filter(a => a.score > 20 || a.status === "EMRG");
  }, [aircraft]);

  const activeData = useMemo(() => {
    if (isReplayMode && tacticalHistory[replayIndex]) {
      return {
        ...tacticalHistory[replayIndex],
        isHistorical: true
      };
    }
    return {
      aircraft,
      threats: prioritizedThreats,
      newThreats,
      aiAnalysis,
      groundingLinks,
      isHistorical: false
    };
  }, [isReplayMode, tacticalHistory, replayIndex, aircraft, prioritizedThreats, newThreats, aiAnalysis, groundingLinks]);

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    
    // WebSocket Connection
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${protocol}//${window.location.host}`);
    socketRef.current = socket;

    socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === "AIRCRAFT_UPDATE") {
        const now = Date.now();
        const newAircraftData = message.data;
        
        setNewThreats(prev => {
          const updated = { ...prev };
          // Cleanup old threats (> 30s)
          Object.keys(updated).forEach(id => {
            if (now - updated[id] > 30000) {
              delete updated[id];
            }
          });

          // Identify new threats
          newAircraftData.forEach((ac: any) => {
            const isThreat = ac.sqk === "7700" || ac.alt < 1000;
            if (isThreat && !updated[ac.id]) {
              updated[ac.id] = now;
            }
          });
          return updated;
        });

        setAircraft(newAircraftData);
        if (message.meta) {
          setDataMeta(message.meta);
        }
      }
    };

    socket.onclose = () => console.log("WebSocket disconnected. Retrying...");
    socket.onerror = (err) => console.error("WebSocket error:", err);

    return () => {
      clearInterval(timer);
      socket.close();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    const cleanupTimer = setInterval(() => {
      const now = Date.now();
      setNewThreats(prev => {
        const updated = { ...prev };
        let changed = false;
        Object.keys(updated).forEach(id => {
          if (now - updated[id] > 30000) {
            delete updated[id];
            changed = true;
          }
        });
        return changed ? updated : prev;
      });
    }, 5000);
    return () => clearInterval(cleanupTimer);
  }, []);

  useEffect(() => {
    if (isReplayMode) return;
    const recordInterval = setInterval(() => {
      setTacticalHistory(prev => {
        const hasHighPriority = prioritizedThreats.some(t => t.level === "CRITICAL" || t.level === "HIGH");
        const newSnapshot = {
          timestamp: Date.now(),
          aircraft: [...aircraft],
          threats: [...prioritizedThreats],
          newThreats: { ...newThreats },
          aiAnalysis,
          groundingLinks,
          isHighPriority: hasHighPriority
        };
        const updated = [...prev, newSnapshot];
        return updated.slice(-240); // Keep last 20 minutes (5s intervals)
      });
    }, 5000);
    return () => clearInterval(recordInterval);
  }, [aircraft, prioritizedThreats, newThreats, isReplayMode]);

  useEffect(() => {
    let playbackInterval: any;
    if (isReplayMode && !isReplayPaused) {
      playbackInterval = setInterval(() => {
        setReplayIndex(prev => (prev < tacticalHistory.length - 1 ? prev + 1 : prev));
      }, 1000);
    }
    return () => clearInterval(playbackInterval);
  }, [isReplayMode, isReplayPaused, tacticalHistory.length]);

  useEffect(() => {
    let analysisInterval: any;

    if (activeTab === "live" && isCameraActive) {
      analysisInterval = setInterval(async () => {
        if (videoRef.current && canvasRef.current && !isAnalyzingCamera) {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          const context = canvas.getContext("2d");

          if (context && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            
            const base64 = canvas.toDataURL("image/jpeg", 0.7).split(",")[1];
            
            setIsAnalyzingCamera(true);
            try {
              const result = await gemini.analyzeIntelImage(base64);
              setCameraAnalysis(result);
            } catch (error) {
              console.error("Camera analysis failed", error);
            } finally {
              setIsAnalyzingCamera(false);
            }
          }
        }
      }, 5000); // Analyze every 5 seconds
    } else {
      setCameraAnalysis(null);
    }

    return () => clearInterval(analysisInterval);
  }, [activeTab, isCameraActive, isAnalyzingCamera]);

  const toggleCamera = async () => {
    if (isCameraActive) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
      setIsCameraActive(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setIsCameraActive(true);
        setActiveTab("live");
      } catch (error) {
        console.error("Camera access denied", error);
        alert("Camera access denied. Please check permissions.");
      }
    }
  };

  useEffect(() => {
    if (activeTab === "live" && isCameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [activeTab, isCameraActive]);

  useEffect(() => {
    if (selectedAircraft?.callsign && selectedAircraft.callsign !== "UNKN") {
      const fetchDetails = async () => {
        setIsFetchingFlightDetails(true);
        setFlightDetails(null);
        setOsintIntel(null); // Reset OSINT on new selection
        setHistoryIntel(null); // Reset History on new selection
        try {
          const details = await gemini.fetchFlightDetails(selectedAircraft.callsign);
          setFlightDetails(details);
        } catch (error) {
          console.error("Failed to fetch flight details", error);
        } finally {
          setIsFetchingFlightDetails(false);
        }
      };
      fetchDetails();
    } else {
      setFlightDetails(null);
      setOsintIntel(null);
      setHistoryIntel(null);
    }
  }, [selectedAircraft]);

  const handlePathPrediction = async (ac: any) => {
    if (!ac) return;
    setIsPredicting(prev => ({ ...prev, [ac.id]: true }));
    try {
      const result = await gemini.predictFlightPath(ac);
      setPredictedPaths(prev => ({ ...prev, [ac.id]: result.path }));
    } catch (error) {
      console.error("Path Prediction Error:", error);
    } finally {
      setIsPredicting(prev => ({ ...prev, [ac.id]: false }));
    }
  };

  const handleOsintIntelligence = async () => {
    if (!selectedAircraft) return;
    setIsFetchingOsint(true);
    try {
      const result = await gemini.fetchOsintIntelligence(selectedAircraft.id, selectedAircraft.callsign);
      setOsintIntel(result);
    } catch (error) {
      console.error("OSINT Fetch Error:", error);
    } finally {
      setIsFetchingOsint(false);
    }
  };

  const handleHistoryAnomalies = async () => {
    if (!selectedAircraft) return;
    setIsFetchingHistory(true);
    try {
      const result = await gemini.fetchHistoricalAnomalies(selectedAircraft.id, selectedAircraft.callsign);
      setHistoryIntel(result);
    } catch (error) {
      console.error("History Fetch Error:", error);
    } finally {
      setIsFetchingHistory(false);
    }
  };

  const handleTacticalAssessment = async () => {
    setIsAnalyzing(true);
    setAiAnalysis("");
    setGroundingLinks([]);
    
    const context = `
      Current Tactical Situation:
      - Total Air Contacts: ${activeData.aircraft.length}
      - Emergency Squawks: ${activeData.aircraft.filter((a: any) => a.sqk === "7700").length}
      - Prioritized Threats Identified: ${activeData.threats.length}
      - Region: LTBB / LTAA (Türkiye FIR)
      
      Top Prioritized Threats (Ranked by Proximity, Squawk, and Altitude):
      ${activeData.threats.slice(0, 5).map((t: any, i: number) => 
        `${i+1}. [${t.level}] ${t.callsign}: Dist ${t.dist.toFixed(1)}km, Alt ${t.alt}m, Spd ${t.vel}kt, Sqk ${t.sqk}. Priority Score: ${t.score.toFixed(0)}`
      ).join("\n")}
      
      Provide a comprehensive tactical assessment, focusing on the highest priority threats. Search for any recent real-world air incidents or military exercises in the region.
    `;

    try {
      const result = await gemini.generateTacticalAssessment(context);
      setAiAnalysis(result.text);
      if (result.grounding) {
        setGroundingLinks(result.grounding);
      }
    } catch (error) {
      setAiAnalysis("Error generating assessment. System offline.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSatelliteGeneration = async (location: string) => {
    setIsGeneratingImg(true);
    try {
      const img = await gemini.generateSatelliteImagery(location, "Military surveillance view, high resolution, top-down, infrared overlay.");
      setSatelliteImg(img);
    } catch (error) {
      console.error("Image generation failed", error);
    } finally {
      setIsGeneratingImg(false);
    }
  };

  const handleVoiceBriefing = async () => {
    if (!aiAnalysis) return;
    setIsBriefing(true);
    try {
      const base64 = await gemini.generateVoiceBriefing(aiAnalysis.substring(0, 500));
      if (base64) {
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        const arrayBuffer = bytes.buffer;
        const float32Array = new Float32Array(arrayBuffer.byteLength / 2);
        const view = new DataView(arrayBuffer);
        
        for (let i = 0; i < float32Array.length; i++) {
          float32Array[i] = view.getInt16(i * 2, true) / 32768;
        }
        
        const audioBuffer = audioCtx.createBuffer(1, float32Array.length, 24000);
        audioBuffer.getChannelData(0).set(float32Array);
        
        const source = audioCtx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioCtx.destination);
        source.start();
      }
    } catch (error) {
      console.error("Voice briefing failed", error);
    } finally {
      setIsBriefing(false);
    }
  };

  const stats = useMemo(() => ({
    total: activeData.aircraft.length,
    threats: activeData.threats.length,
    emergency: activeData.aircraft.filter((a: any) => a.status === "EMRG" || a.sqk === "7700").length,
    turkish: activeData.aircraft.filter((a: any) => a.callsign?.startsWith("THY") || a.callsign?.startsWith("PGT") || a.callsign?.startsWith("SXS")).length,
  }), [activeData.aircraft, activeData.threats]);

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-main)] font-sans selection:bg-[var(--accent-main)] selection:bg-opacity-20 selection:text-[var(--accent-main)]">
      {/* CRT Overlays */}
      <div className="fixed inset-0 pointer-events-none z-[100] bg-[repeating-linear-gradient(0deg,transparent,transparent_2px,rgba(0,0,0,0.05)_2px,rgba(0,0,0,0.05)_4px)]" />
      <div className="fixed inset-0 pointer-events-none z-[101] bg-[radial-gradient(ellipse_at_center,transparent_60%,rgba(0,0,0,0.4)_100%)]" />
      
      <Header 
        time={time} 
        isReplayMode={isReplayMode} 
        setIsReplayMode={setIsReplayMode}
        tacticalHistory={tacticalHistory}
        replayIndex={replayIndex}
        setReplayIndex={setReplayIndex}
        isReplayPaused={isReplayPaused}
        setIsReplayPaused={setIsReplayPaused}
        theme={theme}
        toggleTheme={toggleTheme}
      />

      <main className="flex-1 grid grid-cols-12 gap-4 p-4 overflow-hidden transition-colors duration-300">
        {/* Left Column: Stats & Alerts */}
        <div className="col-span-12 lg:col-span-3 flex flex-col gap-4 overflow-hidden">
          <section className="grid grid-cols-2 gap-2">
            <StatCard label="Active Contacts" value={activeData.aircraft.length} color="var(--accent-main)" icon={Plane} />
            <StatCard label="Threat Level" value={activeData.threats.length > 0 ? "ELEVATED" : "NORMAL"} color={activeData.threats.length > 0 ? "var(--accent-threat)" : "var(--accent-success)"} icon={ShieldAlert} />
            <StatCard label="System Load" value="12%" color="var(--accent-success)" icon={Cpu} />
            <StatCard label="Signal Strength" value="-42dBm" color="var(--accent-success)" icon={Activity} />
          </section>

          <section className="flex-1 bg-[var(--bg-panel)] border border-[var(--border-main)] flex flex-col overflow-hidden glass">
            <div className="p-3 border-b border-[var(--border-main)] flex items-center justify-between bg-[var(--bg-card)]">
              <h2 className="text-[10px] font-mono font-bold text-[var(--accent-main)] tracking-widest uppercase flex items-center gap-2">
                <AlertTriangle size={14} className="text-[var(--accent-threat)]" />
                Tactical_Alerts
              </h2>
              <span className="text-[8px] font-mono text-[var(--text-muted)]">{activeData.threats.length} DETECTED</span>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-2">
              {activeData.threats.length > 0 ? activeData.threats.map((threat: any) => (
                <motion.div 
                  key={threat.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={cn(
                    "p-3 border border-l-4 cursor-pointer transition-colors glass",
                    threat.level === "CRITICAL" ? "border-[var(--accent-threat)] border-opacity-20 border-l-[var(--accent-threat)] bg-[var(--accent-threat)] bg-opacity-5" : 
                    threat.level === "HIGH" ? "border-[var(--accent-warning)] border-opacity-20 border-l-[var(--accent-warning)] bg-[var(--accent-warning)] bg-opacity-5" :
                    "border-[var(--accent-info)] border-opacity-20 border-l-[var(--accent-info)] bg-[var(--accent-info)] bg-opacity-5"
                  )}
                  onClick={() => setSelectedAircraft(threat)}
                >
                  <div className="flex justify-between items-start mb-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-bold font-mono px-1.5 py-0.5 border" style={{ color: THREAT_LEVELS[threat.level as keyof typeof THREAT_LEVELS].color, borderColor: THREAT_LEVELS[threat.level as keyof typeof THREAT_LEVELS].color + '44' }}>
                        {threat.level}
                      </span>
                      <a 
                        href={`https://adsb.lol/?icao=${threat.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="p-1 hover:bg-[var(--border-main)] rounded text-[var(--text-muted)] hover:text-[var(--accent-main)] transition-colors"
                        title="View on adsb.lol"
                      >
                        <ExternalLink size={10} />
                      </a>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="text-[9px] text-[var(--text-muted)] font-mono">{threat.dist.toFixed(1)} KM</span>
                      <span className="text-[8px] text-[var(--text-muted)] font-mono">SCORE: {threat.score.toFixed(0)}</span>
                    </div>
                  </div>
                  <a 
                    href={`https://adsb.lol/?icao=${threat.id}&lat=${threat.lat}&lon=${threat.lon}&zoom=12&iso=${threat.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="block group/callsign"
                  >
                    <h3 className="text-xs font-bold text-[var(--text-main)] mb-1 group-hover/callsign:text-[var(--accent-main)] transition-colors flex items-center gap-1">
                      {threat.callsign}
                      <ExternalLink size={8} className="opacity-0 group-hover/callsign:opacity-100 transition-opacity" />
                    </h3>
                  </a>
                  <p className="text-[10px] text-[var(--text-muted)] leading-relaxed mb-2">
                    ALT: {threat.alt}m | SPD: {threat.vel}kt | SQK: {threat.sqk}
                  </p>
                  <a 
                    href={`https://adsb.lol/?icao=${threat.id}&lat=${threat.lat}&lon=${threat.lon}&zoom=12&iso=${threat.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="w-full py-1 bg-[var(--border-main)] border border-[var(--border-main)] text-[8px] font-mono text-[var(--text-muted)] hover:text-[var(--accent-main)] hover:border-[var(--accent-main)] transition-all flex items-center justify-center gap-1 uppercase glass"
                  >
                    <ExternalLink size={8} /> Track on adsb.lol
                  </a>
                </motion.div>
              )) : (
                <div className="flex flex-col items-center justify-center h-full text-center p-4 opacity-30">
                  <ShieldAlert size={24} className="mb-2" />
                  <span className="text-[10px] font-mono uppercase tracking-widest">No Active Threats Detected</span>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Center Column: Radar & Map */}
        <div className="col-span-12 lg:col-span-6 flex flex-col gap-4">
          <div className="bg-[var(--bg-panel)] border border-[var(--border-main)] h-[500px] relative overflow-hidden group glass">
            {/* Navigation Tabs HUD */}
            <div className="absolute top-3 left-3 z-[3000] flex gap-2 bg-[var(--glass-bg)] p-1 backdrop-blur-md border border-[var(--border-main)] glass shadow-2xl">
              <button 
                onClick={() => setActiveTab("radar")}
                className={cn(
                  "px-3 py-1 text-[10px] font-mono border transition-all flex items-center gap-2", 
                  activeTab === "radar" 
                    ? "bg-[var(--accent-main)] bg-opacity-30 border-[var(--accent-main)] text-[var(--accent-main)] font-bold shadow-[0_0_10px_rgba(var(--accent-main-rgb),0.2)]" 
                    : "bg-transparent border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--accent-main)] hover:border-[var(--accent-main)]"
                )}
              >
                <Radar size={12} className={cn(activeTab === "radar" && "animate-pulse")} />
                RADAR VIEW
              </button>
              <button 
                onClick={() => setActiveTab("map")}
                className={cn(
                  "px-3 py-1 text-[10px] font-mono border transition-all flex items-center gap-2", 
                  activeTab === "map" 
                    ? "bg-[var(--accent-main)] bg-opacity-30 border-[var(--accent-main)] text-[var(--accent-main)] font-bold shadow-[0_0_10px_rgba(var(--accent-main-rgb),0.2)]" 
                    : "bg-transparent border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--accent-main)] hover:border-[var(--accent-main)]"
                )}
              >
                <MapIcon size={12} />
                MAP VIEW
              </button>
              <button 
                onClick={() => setActiveTab("sat")}
                className={cn(
                  "px-3 py-1 text-[10px] font-mono border transition-all flex items-center gap-2", 
                  activeTab === "sat" 
                    ? "bg-[var(--accent-main)] bg-opacity-30 border-[var(--accent-main)] text-[var(--accent-main)] font-bold shadow-[0_0_10px_rgba(var(--accent-main-rgb),0.2)]" 
                    : "bg-transparent border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--accent-main)] hover:border-[var(--accent-main)]"
                )}
              >
                <ChevronRight size={12} className="rotate-[-45deg]" />
                SATELLITE
              </button>
              <button 
                onClick={() => {
                  if (!isCameraActive) toggleCamera();
                  else setActiveTab("live");
                }}
                className={cn("px-3 py-1 text-[10px] font-mono border transition-all flex items-center gap-2", activeTab === "live" ? "bg-[var(--accent-threat)] bg-opacity-30 border-[var(--accent-threat)] text-[var(--accent-threat)] font-bold" : "bg-transparent border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--accent-threat)] hover:border-[var(--accent-threat)]")}
              >
                <div className={cn("w-1.5 h-1.5 rounded-full", isCameraActive ? "bg-[var(--accent-threat)] animate-pulse" : "bg-[var(--text-muted)]")} />
                LIVE FEED
              </button>
              <div className="w-px h-4 bg-[var(--border-main)] self-center mx-1" />
              <button 
                onClick={() => {
                  setIsZoneMode(!isZoneMode);
                  if (!isZoneMode) setActiveTab("map");
                }}
                className={cn(
                  "px-3 py-1 text-[10px] font-mono border transition-all flex items-center gap-2", 
                  isZoneMode 
                    ? "bg-[var(--accent-info)] bg-opacity-30 border-[var(--accent-info)] text-[var(--accent-info)] font-bold shadow-[0_0_15px_rgba(var(--accent-info-rgb),0.3)]" 
                    : "bg-transparent border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--accent-info)] hover:border-[var(--accent-info)]"
                )}
              >
                <Layers size={12} className={cn(isZoneMode && "animate-spin-slow")} />
                {isZoneMode ? "CANCEL_ZONE" : "DEFINE_ZONE"}
              </button>
            </div>

            <AnimatePresence mode="wait">
              {activeTab === "radar" ? (
                <motion.div 
                  key="radar"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-full h-full p-4"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                      <XAxis type="number" dataKey="lon" domain={[25, 45]} hide />
                      <YAxis type="number" dataKey="lat" domain={[35, 43]} hide />
                      <ZAxis type="number" dataKey="alt" range={[50, 400]} />
                      <Tooltip 
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div className="bg-[var(--bg-card)] border border-[var(--border-main)] p-2 font-mono text-[9px] shadow-xl glass">
                                <div className="text-[var(--accent-main)] font-bold mb-1">{data.callsign}</div>
                                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                                  <span className="text-[var(--text-muted)]">ALT:</span> <span className="text-[var(--text-main)]">{data.alt}m</span>
                                  <span className="text-[var(--text-muted)]">SPD:</span> <span className="text-[var(--text-main)]">{data.vel}kt</span>
                                  <span className="text-[var(--text-muted)]">HDG:</span> <span className="text-[var(--text-main)]">{data.hdg}°</span>
                                  <span className="text-[var(--text-muted)]">SQK:</span> <span className={data.status === 'EMRG' ? 'text-[var(--accent-threat)]' : 'text-[var(--text-main)]'}>{data.sqk}</span>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <ReferenceArea x1={25} x2={45} y1={35} y2={43} stroke="var(--border-main)" strokeDasharray="3 3" fill="transparent" />
                      <Scatter 
                        data={activeData.aircraft} 
                        onClick={(data) => setSelectedAircraft(data)}
                      >
                        {activeData.aircraft.map((entry: any, index: number) => {
                          const isNewThreat = !!activeData.newThreats[entry.id];
                          return (
                            <Cell 
                              key={`cell-${index}`} 
                              fill={entry.status === "EMRG" || isNewThreat ? "var(--accent-threat)" : "var(--accent-main)"} 
                              className={cn(
                                entry.status === "EMRG" ? "animate-pulse" : "",
                                isNewThreat ? "animate-pulse-red" : ""
                              )}
                            />
                          );
                        })}
                      </Scatter>
                      {Object.entries(predictedPaths).map(([id, path]) => {
                        const ac = activeData.aircraft.find((a: any) => a.id === id);
                        if (!ac) return null;
                        const pathData = [
                          { lat: ac.lat, lon: ac.lon },
                          ...path
                        ];
                        return (
                          <Scatter 
                            key={`path-${id}`}
                            data={pathData}
                            line={{ stroke: 'var(--accent-warning)', strokeDasharray: '10 10', strokeWidth: 2 }}
                            shape={(props: any) => {
                              const { cx, cy, index, payload } = props;
                              // Only show shape for the last point
                              if (index === pathData.length - 1) {
                                return (
                                  <circle cx={cx} cy={cy} r={4} fill="var(--accent-warning)" stroke="var(--text-main)" strokeWidth={1} />
                                );
                              }
                              return null;
                            }}
                            legendType="none"
                          />
                        );
                      })}
                    </ScatterChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-[800px] h-[800px] border border-[var(--accent-main)] border-opacity-5 rounded-full relative">
                      <div className="absolute inset-0 bg-[conic-gradient(from_0deg,transparent_0deg,var(--accent-main)_360deg)] opacity-5 animate-[spin_4s_linear_infinite]" />
                    </div>
                  </div>
                </motion.div>
              ) : activeTab === "map" ? (
                <motion.div 
                  key="map"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-full h-full"
                >
                  <MapView 
                    aircraft={activeData.aircraft} 
                    onSelect={setSelectedAircraft} 
                    selectedAircraft={selectedAircraft} 
                    newThreatIds={Object.keys(activeData.newThreats)}
                    predictedPaths={predictedPaths}
                    customZones={customZones}
                    onMapClick={handleMapClick}
                    isZoneMode={isZoneMode}
                    onRemoveZone={handleRemoveZone}
                    tacticalHistory={tacticalHistory}
                    theme={theme}
                  />
                </motion.div>
              ) : activeTab === "sat" ? (
                <motion.div 
                  key="sat"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-full h-full relative bg-black flex items-center justify-center"
                >
                  {satelliteImg ? (
                    <img src={satelliteImg} alt="Satellite View" className="w-full h-full object-cover opacity-80" />
                  ) : (
                    <div className="text-center">
                      <Camera size={48} className="mx-auto mb-4 text-[var(--border-main)]" />
                      <p className="text-[10px] font-mono text-[var(--text-muted)] uppercase tracking-widest">
                        {isGeneratingImg ? "ACQUIRING SATELLITE LINK..." : "NO SATELLITE DATA ACQUIRED"}
                      </p>
                      {!isGeneratingImg && (
                        <button 
                          onClick={() => handleSatelliteGeneration("Ankara, Turkey")}
                          className="mt-4 px-4 py-2 border border-[var(--border-main)] text-[var(--accent-main)] text-[10px] font-mono hover:bg-[var(--accent-main)] hover:bg-opacity-10 transition-all glass"
                        >
                          INITIALIZE IMAGERY
                        </button>
                      )}
                    </div>
                  )}
                  {isGeneratingImg && (
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center backdrop-blur-sm">
                      <div className="flex flex-col items-center gap-3">
                        <RefreshCw className="animate-spin text-[var(--accent-main)]" size={24} />
                        <span className="text-[10px] font-mono text-[var(--accent-main)] animate-pulse">GENERATING IMAGERY...</span>
                      </div>
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div 
                  key="live"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-full h-full relative bg-black flex items-center justify-center overflow-hidden"
                >
                  {isCameraActive ? (
                    <div className="w-full h-full relative">
                      <video 
                        ref={videoRef} 
                        autoPlay 
                        playsInline 
                        muted 
                        className="w-full h-full object-cover grayscale brightness-75 contrast-125"
                      />
                      <canvas ref={canvasRef} className="hidden" />
                      
                      {/* Tactical Overlays */}
                      <div className="absolute inset-0 pointer-events-none border-[20px] border-black/40" />
                      
                      {/* AI Analysis Overlay */}
                      <AnimatePresence>
                        {cameraAnalysis && (
                          <>
                            {/* Scanning Line */}
                            <motion.div 
                              initial={{ top: 0 }}
                              animate={{ top: "100%" }}
                              transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                              className="absolute left-0 right-0 h-[1px] bg-[var(--accent-main)] bg-opacity-30 shadow-[0_0_10px_var(--accent-main)] z-10 pointer-events-none"
                            />

                            {/* Detected Objects */}
                            {cameraAnalysis.objects?.map((obj: any, idx: number) => (
                              <motion.div
                                key={`obj-${idx}`}
                                initial={{ opacity: 0, scale: 0.8 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="absolute pointer-events-none"
                                style={{ 
                                  left: `${obj.position?.x || 50}%`, 
                                  top: `${obj.position?.y || 50}%`,
                                  transform: "translate(-50%, -50%)"
                                }}
                              >
                                <div className="w-16 h-16 border border-[var(--accent-main)] relative">
                                  <div className="absolute -top-1 -left-1 w-2 h-2 border-t border-l border-[var(--accent-main)] bg-[var(--accent-main)]" />
                                  <div className="absolute -top-1 -right-1 w-2 h-2 border-t border-r border-[var(--accent-main)] bg-[var(--accent-main)]" />
                                  <div className="absolute -bottom-1 -left-1 w-2 h-2 border-b border-l border-[var(--accent-main)] bg-[var(--accent-main)]" />
                                  <div className="absolute -bottom-1 -right-1 w-2 h-2 border-b border-r border-[var(--accent-main)] bg-[var(--accent-main)]" />
                                  
                                  <div className="absolute -top-6 left-0 whitespace-nowrap">
                                    <span className="bg-[var(--accent-main)] text-black text-[8px] font-mono font-bold px-1 uppercase">
                                      {obj.label} [{(obj.confidence * 100).toFixed(0)}%]
                                    </span>
                                  </div>
                                </div>
                              </motion.div>
                            ))}

                            {/* Tactical Summary Box */}
                            <motion.div 
                              initial={{ opacity: 0, x: 20 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0 }}
                              className="absolute top-12 left-6 max-w-[280px] bg-[var(--glass-bg)] border-l-2 border-[var(--accent-main)] p-4 backdrop-blur-md shadow-2xl glass"
                            >
                              <div className="flex items-center justify-between mb-3 border-b border-[var(--border-main)] pb-2">
                                <div className="flex items-center gap-2">
                                  <Cpu size={14} className="text-[var(--accent-main)] animate-pulse" />
                                  <span className="text-[10px] font-mono font-bold text-[var(--accent-main)] tracking-[0.2em] uppercase">Tactical_AI_Core</span>
                                </div>
                                <div className={cn(
                                  "px-2 py-0.5 text-[8px] font-mono font-bold rounded-sm",
                                  cameraAnalysis.threatLevel === "CRITICAL" ? "bg-[var(--accent-threat)] text-white animate-pulse" :
                                  cameraAnalysis.threatLevel === "HIGH" ? "bg-[var(--accent-warning)] text-white" :
                                  cameraAnalysis.threatLevel === "MEDIUM" ? "bg-[var(--accent-info)] text-black" :
                                  "bg-[var(--accent-success)] text-black"
                                )}>
                                  {cameraAnalysis.threatLevel}
                                </div>
                              </div>
                              
                              <div className="space-y-3">
                                <div>
                                  <div className="text-[8px] font-mono text-[var(--text-muted)] uppercase mb-1">Assessment:</div>
                                  <p className="text-[10px] font-mono text-[var(--text-main)] leading-relaxed italic">
                                    "{cameraAnalysis.summary}"
                                  </p>
                                </div>
                                
                                {cameraAnalysis.objects?.length > 0 && (
                                  <div>
                                    <div className="text-[8px] font-mono text-[var(--text-muted)] uppercase mb-1">Identified_Assets:</div>
                                    <div className="flex flex-wrap gap-1">
                                      {cameraAnalysis.objects.map((obj: any, i: number) => (
                                        <span key={i} className="text-[8px] font-mono text-[var(--accent-main)] bg-[var(--accent-main)] bg-opacity-10 px-1 border border-[var(--accent-main)] border-opacity-30">
                                          {obj.label}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Decorative HUD elements */}
                              <div className="absolute -top-1 -right-1 w-3 h-3 border-t border-r border-[var(--accent-main)] border-opacity-40" />
                              <div className="absolute -bottom-1 -left-1 w-3 h-3 border-b border-l border-[var(--accent-main)] border-opacity-40" />
                            </motion.div>
                          </>
                        )}
                      </AnimatePresence>

                      {isAnalyzingCamera && (
                        <div className="absolute top-12 left-6 flex items-center gap-2 bg-black/60 px-2 py-1 border border-[var(--accent-main)] border-opacity-20 glass">
                          <RefreshCw size={10} className="animate-spin text-[var(--accent-main)]" />
                          <span className="text-[8px] font-mono text-[var(--accent-main)]">PROCESSING_FRAME...</span>
                        </div>
                      )}

                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-32 border border-[var(--accent-threat)] border-opacity-30 rounded-full flex items-center justify-center">
                        <div className="w-1 h-1 bg-[var(--accent-threat)] rounded-full" />
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-0.5 h-4 bg-[var(--accent-threat)]" />
                        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-0.5 h-4 bg-[var(--accent-threat)]" />
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-0.5 bg-[var(--accent-threat)]" />
                        <div className="absolute right-0 top-1/2 -translate-y-1/2 w-4 h-0.5 bg-[var(--accent-threat)]" />
                      </div>
                      
                      <div className="absolute top-12 right-6 text-right font-mono text-[10px] text-[var(--accent-threat)]">
                        <div>REC ●</div>
                        <div>CAM_01_SURV</div>
                        <div>{time.toISOString().substring(11, 19)}</div>
                      </div>

                      <div className="absolute bottom-12 left-6 font-mono text-[10px] text-[var(--accent-main)]">
                        <div>ISO 800</div>
                        <div>F/2.8</div>
                        <div>1/120s</div>
                      </div>

                      <div className="absolute bottom-12 right-6 flex gap-2 pointer-events-auto">
                        <button 
                          onClick={toggleCamera}
                          className="px-3 py-1 bg-[var(--accent-threat)] bg-opacity-10 border border-[var(--accent-threat)] text-[var(--accent-threat)] text-[9px] font-mono hover:bg-[var(--accent-threat)] hover:bg-opacity-20 transition-all glass"
                        >
                          TERMINATE FEED
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center">
                      <Camera size={48} className="mx-auto mb-4 text-[var(--border-main)]" />
                      <p className="text-[10px] font-mono text-[var(--text-muted)] uppercase tracking-widest">
                        LIVE SURVEILLANCE FEED OFFLINE
                      </p>
                      <button 
                        onClick={toggleCamera}
                        className="mt-4 px-4 py-2 border border-[var(--accent-threat)] border-opacity-20 text-[var(--accent-threat)] text-[10px] font-mono hover:bg-[var(--accent-threat)] hover:bg-opacity-10 transition-all glass"
                      >
                        ESTABLISH CONNECTION
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Bottom Overlay */}
            <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent flex items-center justify-between">
              <div className="flex items-center gap-4 text-[9px] font-mono text-[var(--text-muted)]">
                <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-[var(--accent-main)]" /> NOMINAL</div>
                <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-[var(--accent-threat)]" /> EMERGENCY</div>
                <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-[var(--accent-warning)]" /> UNKNOWN</div>
              </div>
              <div className="text-[9px] font-mono text-[var(--text-muted)]">
                LAT: 39.9334° N | LON: 32.8597° E
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="bg-[var(--bg-panel)] border border-[var(--border-main)] p-4 glass">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[10px] font-mono font-bold tracking-widest text-[var(--text-muted)]">TACTICAL LOG</h2>
                <Terminal size={12} className="text-[var(--text-muted)]" />
              </div>
              <div className="space-y-2 font-mono text-[9px]">
                <div className="flex gap-2"><span className="text-[var(--text-muted)]">[10:31:02]</span> <span className="text-[var(--accent-success)]">SYS_INIT:</span> DASHBOARD ONLINE</div>
                <div className="flex gap-2"><span className="text-[var(--text-muted)]">[10:31:15]</span> <span className="text-[var(--accent-main)]">RADAR:</span> {aircraft.length} CONTACTS TRACKED</div>
                <div className="flex gap-2"><span className="text-[var(--text-muted)]">[10:31:44]</span> <span className="text-[var(--accent-threat)]">ALERT:</span> LIVE FEED ACTIVE</div>
                <div className="flex gap-2"><span className="text-[var(--text-muted)]">[10:32:01]</span> <span className="text-[var(--accent-warning)]">INTEL:</span> OPENSKY_DATA_SYNCED</div>
              </div>
            </section>

            <section className="bg-[var(--bg-panel)] border border-[var(--border-main)] p-4 glass">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[10px] font-mono font-bold tracking-widest text-[var(--text-muted)]">ALTITUDE PROFILE</h2>
                <Layers size={12} className="text-[var(--text-muted)]" />
              </div>
              <div className="h-24">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={activeData.aircraft}>
                    <Area type="monotone" dataKey="alt" stroke="var(--accent-main)" fill="var(--accent-main)" fillOpacity={0.1} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        </div>

        {/* Right Column: AI Assessment */}
        <div className="col-span-12 lg:col-span-3 flex flex-col gap-4 overflow-hidden">
          {selectedAircraft && (
            <motion.div 
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="p-4 bg-[var(--bg-card)] border border-[var(--border-main)] max-h-[400px] overflow-y-auto custom-scrollbar glass"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Plane size={14} className="text-[var(--accent-main)]" />
                  <a 
                    href={`https://adsb.lol/?icao=${selectedAircraft.id}&lat=${selectedAircraft.lat}&lon=${selectedAircraft.lon}&zoom=12&iso=${selectedAircraft.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-[var(--text-main)] hover:text-[var(--accent-main)] transition-colors flex items-center gap-1 group"
                  >
                    {selectedAircraft.callsign}
                    <ExternalLink size={10} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                  </a>
                </div>
                <button onClick={() => setSelectedAircraft(null)} className="text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors">×</button>
              </div>
              
              <div className="grid grid-cols-2 gap-2 text-[9px] font-mono mb-4">
                <div className="p-2 bg-[var(--bg-panel)] border border-[var(--border-main)] glass">
                  <div className="text-[var(--text-muted)] mb-1 uppercase">Altitude</div>
                  <div className="text-[var(--text-main)] font-bold">{selectedAircraft.alt}m</div>
                </div>
                <div className="p-2 bg-[var(--bg-panel)] border border-[var(--border-main)] glass">
                  <div className="text-[var(--text-muted)] mb-1 uppercase">Velocity</div>
                  <div className="text-[var(--text-main)] font-bold">{selectedAircraft.vel}kt</div>
                </div>
                <div className="p-2 bg-[var(--bg-panel)] border border-[var(--border-main)] glass">
                  <div className="text-[var(--text-muted)] mb-1 uppercase">Squawk</div>
                  <div className={cn("font-bold", selectedAircraft.status === 'EMRG' ? 'text-[var(--accent-threat)]' : 'text-[var(--text-main)]')}>{selectedAircraft.sqk}</div>
                </div>
                <div className="p-2 bg-[var(--bg-panel)] border border-[var(--border-main)] glass">
                  <div className="text-[var(--text-muted)] mb-1 uppercase">Position</div>
                  <div className="text-[var(--text-main)] font-bold">{selectedAircraft.lat.toFixed(2)}, {selectedAircraft.lon.toFixed(2)}</div>
                </div>
              </div>

              {/* Flight Plan Info */}
              <div className="bg-[var(--bg-card)] border border-[var(--border-main)] p-3 mb-3 glass">
                <div className="flex items-center gap-2 mb-2">
                  <MapIcon size={12} className="text-[var(--accent-main)]" />
                  <span className="text-[10px] font-mono font-bold tracking-widest text-[var(--text-muted)]">FLIGHT PLAN</span>
                </div>
                {isFetchingFlightDetails ? (
                  <div className="flex items-center gap-2 text-[9px] font-mono text-[var(--accent-main)] animate-pulse">
                    <RefreshCw size={10} className="animate-spin" />
                    FETCHING INTEL...
                  </div>
                ) : flightDetails ? (
                  <div className="text-[9px] font-mono text-[var(--text-main)] leading-relaxed">
                    <ReactMarkdown>{flightDetails.text}</ReactMarkdown>
                    {flightDetails.grounding && flightDetails.grounding.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {flightDetails.grounding.map((chunk: any, i: number) => (
                          chunk.web && (
                            <a 
                              key={i} 
                              href={chunk.web.uri} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-[8px] text-[var(--text-muted)] hover:text-[var(--accent-main)] flex items-center gap-0.5"
                            >
                              <ExternalLink size={8} /> Source
                            </a>
                          )
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-[9px] font-mono text-[var(--text-muted)]">NO FLIGHT PLAN DATA ACQUIRED</div>
                )}
              </div>

              {/* OSINT Intelligence */}
              <div className="bg-[var(--bg-card)] border border-[var(--border-main)] p-3 mb-3 glass">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Search size={12} className="text-[var(--accent-main)]" />
                    <span className="text-[10px] font-mono font-bold tracking-widest text-[var(--text-muted)]">OSINT INTELLIGENCE</span>
                  </div>
                  {!osintIntel && !isFetchingOsint && (
                    <button 
                      onClick={handleOsintIntelligence}
                      className="text-[8px] font-mono text-[var(--accent-main)] hover:underline"
                    >
                      RUN OSINT SCAN
                    </button>
                  )}
                </div>
                {isFetchingOsint ? (
                  <div className="flex items-center gap-2 text-[9px] font-mono text-[var(--accent-main)] animate-pulse">
                    <RefreshCw size={10} className="animate-spin" />
                    RESEARCHING OSINT DATA...
                  </div>
                ) : osintIntel ? (
                  <div className="text-[9px] font-mono text-[var(--text-main)] leading-relaxed">
                    <ReactMarkdown>{osintIntel.text}</ReactMarkdown>
                    {osintIntel.grounding && osintIntel.grounding.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {osintIntel.grounding.map((chunk: any, i: number) => (
                          chunk.web && (
                            <a 
                              key={i} 
                              href={chunk.web.uri} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-[8px] text-[var(--text-muted)] hover:text-[var(--accent-main)] flex items-center gap-0.5"
                            >
                              <ExternalLink size={8} /> OSINT Source
                            </a>
                          )
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-[9px] font-mono text-[var(--text-muted)]">AWAITING OSINT RESEARCH COMMAND</div>
                )}
              </div>

              {/* Historical Anomalies */}
              <div className="bg-[var(--bg-card)] border border-[var(--border-main)] p-3 mb-3 glass overflow-hidden relative">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Activity size={14} className="text-[var(--accent-threat)]" />
                    <span className="text-[10px] font-mono font-bold tracking-widest text-[var(--text-muted)]">TACTICAL HISTORY AUDIT</span>
                  </div>
                  {!historyIntel && !isFetchingHistory && (
                    <button 
                      onClick={handleHistoryAnomalies}
                      className="px-2 py-1 bg-[var(--accent-threat)] bg-opacity-10 border border-[var(--accent-threat)] border-opacity-30 text-[var(--accent-threat)] text-[9px] font-mono hover:bg-[var(--accent-threat)] hover:bg-opacity-20 transition-all glass flex items-center gap-1"
                    >
                      <Search size={10} />
                      RUN AUDIT
                    </button>
                  )}
                </div>

                {isFetchingHistory ? (
                  <div className="flex flex-col gap-3 py-4">
                    <div className="flex items-center gap-2 text-[9px] font-mono text-[var(--accent-threat)] animate-pulse">
                      <RefreshCw size={12} className="animate-spin" />
                      SCANNING FOR ANOMALIES...
                    </div>
                    <div className="w-full h-1 bg-[var(--border-main)] overflow-hidden rounded-full">
                      <motion.div 
                        initial={{ x: "-100%" }}
                        animate={{ x: "100%" }}
                        transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                        className="w-1/2 h-full bg-[var(--accent-threat)]"
                      />
                    </div>
                    <div className="text-[8px] font-mono text-[var(--text-muted)] uppercase">
                      Checking Investigative Reports, Dark Flight Patterns, and Registration History...
                    </div>
                  </div>
                ) : historyIntel ? (
                  <div className="space-y-3">
                    <div className="p-2 bg-[var(--bg-panel)] border-l-2 border-[var(--accent-threat)] glass">
                      <div className={cn("prose prose-xs max-w-none font-mono text-[10px] leading-relaxed text-[var(--text-main)]", theme === 'dark' && "prose-invert")}>
                        <ReactMarkdown>{historyIntel.text}</ReactMarkdown>
                      </div>
                    </div>
                    
                    {historyIntel.grounding && historyIntel.grounding.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {historyIntel.grounding.map((chunk: any, i: number) => (
                          chunk.web && (
                            <a 
                              key={i} 
                              href={chunk.web.uri} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-[8px] text-[var(--text-muted)] hover:text-[var(--accent-threat)] flex items-center gap-0.5 bg-[var(--bg-panel)] px-1.5 py-0.5 border border-[var(--border-main)] hover:border-[var(--accent-threat)] transition-all"
                            >
                              <ExternalLink size={8} /> {chunk.web.title || "Intel Source"}
                            </a>
                          )
                        ))}
                      </div>
                    )}
                    
                    <button 
                      onClick={() => setHistoryIntel(null)}
                      className="text-[8px] font-mono text-[var(--text-muted)] hover:text-[var(--accent-threat)] transition-colors uppercase"
                    >
                      [ CLEAR_AUDIT_LOG ]
                    </button>
                  </div>
                ) : (
                  <div className="text-[9px] font-mono text-[var(--text-muted)] border border-dashed border-[var(--border-main)] p-4 text-center">
                    AWAITING HISTORICAL AUDIT COMMAND
                  </div>
                )}
              </div>

              {/* Path Prediction */}
              <div className="bg-[var(--bg-card)] border border-[var(--border-main)] p-3 mb-3 glass">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Radar size={12} className="text-[var(--accent-main)]" />
                    <span className="text-[10px] font-mono font-bold tracking-widest text-[var(--text-muted)]">TRAJECTORY PREDICTION</span>
                  </div>
                  {!predictedPaths[selectedAircraft.id] && !isPredicting[selectedAircraft.id] && (
                    <button 
                      onClick={() => handlePathPrediction(selectedAircraft)}
                      className="text-[8px] font-mono text-[var(--accent-main)] hover:underline"
                    >
                      FORECAST PATH
                    </button>
                  )}
                </div>
                {isPredicting[selectedAircraft.id] ? (
                  <div className="flex items-center gap-2 text-[9px] font-mono text-[var(--accent-main)] animate-pulse">
                    <RefreshCw size={10} className="animate-spin" />
                    CALCULATING PROJECTED TRAJECTORY...
                  </div>
                ) : predictedPaths[selectedAircraft.id] ? (
                  <div className="text-[9px] font-mono text-[var(--text-main)] leading-relaxed">
                    <div className="flex items-center gap-2 mb-2 text-[var(--accent-success)]">
                      <Activity size={10} />
                      <span>30-MINUTE PROJECTION ACQUIRED</span>
                    </div>
                    <div className="space-y-1 opacity-80">
                      {predictedPaths[selectedAircraft.id].map((p, i) => (
                        <div key={i} className="flex justify-between border-b border-[var(--border-main)] pb-1">
                          <span>T+{(i+1)*5}m</span>
                          <span>{p.lat.toFixed(3)}°N, {p.lon.toFixed(3)}°E</span>
                        </div>
                      ))}
                    </div>
                    <button 
                      onClick={() => handlePathPrediction(selectedAircraft)}
                      className="mt-2 text-[8px] font-mono text-[var(--text-muted)] hover:text-[var(--accent-main)] transition-colors"
                    >
                      RE-CALCULATE
                    </button>
                  </div>
                ) : (
                  <div className="text-[9px] font-mono text-[var(--text-muted)]">AWAITING PREDICTION COMMAND</div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2">
                <a 
                  href={`https://adsb.lol/?icao=${selectedAircraft.id}&lat=${selectedAircraft.lat}&lon=${selectedAircraft.lon}&zoom=12&iso=${selectedAircraft.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 bg-[var(--accent-threat)] bg-opacity-10 border border-[var(--accent-threat)] border-opacity-30 text-[var(--accent-threat)] text-[9px] font-mono hover:bg-opacity-20 transition-all flex items-center justify-center gap-2 glass"
                >
                  <ExternalLink size={12} /> OPEN LIVE TRACKER (ADSB.LOL)
                </a>
                
                <button 
                  onClick={() => handleSatelliteGeneration(`${selectedAircraft.lat}, ${selectedAircraft.lon}`)}
                  className="w-full py-2 bg-[var(--accent-main)] bg-opacity-10 border border-[var(--accent-main)] border-opacity-30 text-[var(--accent-main)] text-[10px] font-mono hover:bg-opacity-20 transition-all flex items-center justify-center gap-2 glass"
                >
                  <Camera size={12} /> ACQUIRE SATELLITE VIEW
                </button>
              </div>
            </motion.div>
          )}

          <section className="bg-[var(--bg-panel)] border border-[var(--border-main)] flex-1 flex flex-col overflow-hidden glass">
            <div className="p-3 border-b border-[var(--border-main)] flex items-center justify-between bg-[var(--bg-card)]">
              <div className="flex items-center gap-2">
                <Cpu size={14} className="text-[var(--accent-main)]" />
                <h2 className="text-[10px] font-mono font-bold tracking-widest text-[var(--text-muted)]">AI ASSESSMENT</h2>
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={handleVoiceBriefing}
                  disabled={!aiAnalysis || isBriefing}
                  className="p-1 hover:bg-[var(--border-main)] rounded text-[var(--text-muted)] transition-colors disabled:opacity-30"
                >
                  <Volume2 size={14} />
                </button>
                <button 
                  onClick={handleTacticalAssessment}
                  disabled={isAnalyzing}
                  className="p-1 hover:bg-[var(--border-main)] rounded text-[var(--accent-main)] transition-colors disabled:opacity-30"
                >
                  <RefreshCw size={14} className={isAnalyzing ? "animate-spin" : ""} />
                </button>
              </div>
            </div>

            <div className={cn("flex-1 overflow-y-auto p-4 custom-scrollbar", theme === 'dark' ? "prose-invert" : "")}>
              {isAnalyzing ? (
                <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
                  <div className="w-8 h-8 border-2 border-[var(--accent-main)] border-t-transparent rounded-full animate-spin" />
                  <div className="text-[10px] font-mono text-[var(--accent-main)] animate-pulse">CONSULTING GEMINI INTEL CORE...</div>
                </div>
              ) : activeData.aiAnalysis ? (
                <div className={cn("prose prose-xs max-w-none font-mono text-[10px] leading-relaxed text-[var(--text-main)]", theme === 'dark' && "prose-invert")}>
                  {activeData.isHistorical && (
                    <div className="mb-4 p-2 bg-[var(--accent-warning)] bg-opacity-5 border border-[var(--accent-warning)] border-opacity-20 text-[var(--accent-warning)] text-[9px] flex items-center gap-2">
                      <RotateCcw size={10} />
                      HISTORICAL ASSESSMENT RECORDED AT {new Date(activeData.timestamp).toLocaleTimeString()}
                    </div>
                  )}
                  <ReactMarkdown>{activeData.aiAnalysis}</ReactMarkdown>
                  
                  {activeData.groundingLinks && activeData.groundingLinks.length > 0 && (
                    <div className="mt-6 pt-4 border-t border-[var(--border-main)]">
                      <h4 className="text-[9px] font-bold text-[var(--text-muted)] mb-2 uppercase tracking-widest">Grounding Sources</h4>
                      <div className="space-y-2">
                        {activeData.groundingLinks.map((chunk: any, i: number) => (
                          chunk.web && (
                            <a 
                              key={i} 
                              href={chunk.web.uri} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="flex items-center justify-between p-2 bg-[var(--bg-card)] border border-[var(--border-main)] hover:border-[var(--accent-main)] hover:border-opacity-30 transition-all group glass"
                            >
                              <span className="truncate text-[var(--text-main)] group-hover:text-[var(--accent-main)]">{chunk.web.title}</span>
                              <ExternalLink size={10} className="text-[var(--text-muted)]" />
                            </a>
                          )
                        ))}
                      </div>
                    </div>
                  )}

                  {/* OSINT Resources */}
                  <div className="mt-6 pt-4 border-t border-[var(--border-main)]">
                    <h4 className="text-[9px] font-bold text-[var(--text-muted)] mb-2 uppercase tracking-widest">OSINT Resources</h4>
                    <div className="grid grid-cols-1 gap-1">
                      <a href="https://www.bellingcat.com/resources/2026/03/05/turnstone-flight-tracking-tool/" target="_blank" rel="noopener noreferrer" className="text-[8px] text-[var(--text-muted)] hover:text-[var(--accent-main)] flex items-center gap-1">
                        <ExternalLink size={8} /> Bellingcat: Turnstone Tool
                      </a>
                      <a href="https://www.bellingcat.com/resources/how-tos/2019/10/15/a-beginners-guide-to-flight-tracking/" target="_blank" rel="noopener noreferrer" className="text-[8px] text-[var(--text-muted)] hover:text-[var(--accent-main)] flex items-center gap-1">
                        <ExternalLink size={8} /> Bellingcat: Flight Tracking Guide
                      </a>
                      <a href="https://github.com/bellingcat/adsb-history" target="_blank" rel="noopener noreferrer" className="text-[8px] text-[var(--text-muted)] hover:text-[var(--accent-main)] flex items-center gap-1">
                        <ExternalLink size={8} /> GitHub: adsb-history
                      </a>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center p-6 border border-dashed border-[var(--border-main)]">
                  <Search size={32} className="text-[var(--border-main)] mb-4" />
                  <p className="text-[10px] font-mono text-[var(--text-muted)] uppercase tracking-widest">Awaiting Tactical Analysis</p>
                  <button 
                    onClick={handleTacticalAssessment}
                    className="mt-4 px-4 py-2 bg-[var(--accent-main)] bg-opacity-5 border border-[var(--accent-main)] border-opacity-20 text-[var(--accent-main)] text-[10px] font-mono hover:bg-[var(--accent-main)] hover:bg-opacity-10 transition-all glass"
                  >
                    RUN ASSESSMENT
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="fixed bottom-0 left-0 right-0 bg-[var(--bg-panel)] border-t border-[var(--border-main)] px-4 py-1 flex items-center justify-between text-[9px] font-mono text-[var(--text-muted)] z-50 glass">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className={cn("w-1.5 h-1.5 rounded-full", 
              dataMeta.status === "OPTIMAL" ? "bg-[var(--accent-success)]" : 
              (dataMeta.status === "DEGRADED" || dataMeta.status === "STALE") ? "bg-[var(--accent-warning)]" : "bg-[var(--text-muted)]")} />
            <span>DATA_SOURCE: {dataMeta.source} ({dataMeta.status})</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent-success)]" />
            <span>GEMINI_CORE: CONNECTED</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent-success)]" />
            <span>SAT_LINK: ACTIVE</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-[var(--accent-warning)]" />
            <span>RADAR_SWEEP: 4.2s</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span>LAT: {selectedAircraft?.lat || "39.93"}</span>
          <span>LON: {selectedAircraft?.lon || "32.85"}</span>
          <span className="text-[var(--accent-main)]">SECURE_ENCRYPTION_ENABLED</span>
        </div>
      </footer>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: var(--bg-main);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: var(--border-main);
          border-radius: 2px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: var(--text-muted);
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
