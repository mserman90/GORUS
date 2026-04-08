import React, { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap, Polyline, Circle } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { AlertTriangle, ShieldAlert, Activity, Search, X } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";

// Fix for default marker icon
const DefaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

const ANKARA_COORDS = { lat: 39.9334, lon: 32.8597 };
const ALERT_RADIUS_KM = 50;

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

interface Aircraft {
  id: string;
  callsign: string;
  lat: number;
  lon: number;
  alt: number;
  vel: number;
  hdg: number;
  sqk: string;
  status: string;
  origin: string;
}

interface CustomZone {
  id: string;
  lat: number;
  lon: number;
  radius: number;
  label: string;
}

interface MapViewProps {
  aircraft: Aircraft[];
  onSelect: (ac: Aircraft) => void;
  selectedAircraft?: Aircraft | null;
  newThreatIds: string[];
  predictedPaths?: Record<string, { lat: number; lon: number; timestamp: string }[]>;
  customZones: CustomZone[];
  onMapClick: (lat: number, lon: number) => void;
  isZoneMode: boolean;
  onRemoveZone: (id: string) => void;
  tacticalHistory: any[];
  theme: 'dark' | 'light';
}

// Sub-component to handle map movements and clicks
const MapController = ({ selectedAircraft, onMapClick, isZoneMode }: { selectedAircraft?: Aircraft | null, onMapClick: (lat: number, lon: number) => void, isZoneMode: boolean }) => {
  const map = useMap();

  useEffect(() => {
    if (selectedAircraft) {
      map.setView([selectedAircraft.lat, selectedAircraft.lon], 9, {
        animate: true,
        duration: 1,
      });
    }
  }, [selectedAircraft, map]);

  useEffect(() => {
    if (!isZoneMode) return;
    
    const handleClick = (e: L.LeafletMouseEvent) => {
      onMapClick(e.latlng.lat, e.latlng.lng);
    };

    map.on("click", handleClick);
    return () => {
      map.off("click", handleClick);
    };
  }, [isZoneMode, map, onMapClick]);

  return null;
};

const MapView: React.FC<MapViewProps> = ({ 
  aircraft, 
  onSelect, 
  selectedAircraft, 
  newThreatIds, 
  predictedPaths = {},
  customZones,
  onMapClick,
  isZoneMode,
  onRemoveZone,
  tacticalHistory,
  theme
}) => {
  const center: [number, number] = [39.0, 35.0]; // Center of Turkey
  const [scrubIndex, setScrubIndex] = React.useState<number | null>(null);
  const [searchQuery, setSearchQuery] = React.useState("");

  // Reset scrub index when selection changes
  useEffect(() => {
    setScrubIndex(null);
  }, [selectedAircraft?.id]);

  const selectedHistory = useMemo(() => {
    if (!selectedAircraft || !tacticalHistory.length) return [];
    
    return tacticalHistory
      .map(snap => {
        const ac = snap.aircraft.find((a: any) => a.id === selectedAircraft.id);
        if (!ac) return null;
        const threat = snap.threats.find((t: any) => t.id === selectedAircraft.id);
        return {
          ...ac,
          timestamp: snap.timestamp,
          threatLevel: threat?.level || "NORMAL",
          threatScore: threat?.score || 0,
          timeLabel: new Date(snap.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        };
      })
      .filter(Boolean) as any[];
  }, [selectedAircraft?.id, tacticalHistory]);

  const activeHistoryPoint = scrubIndex !== null ? selectedHistory[scrubIndex] : null;

  const aircraftNearAnkara = useMemo(() => {
    return aircraft.filter(ac => {
      const dist = calculateDistance(ac.lat, ac.lon, ANKARA_COORDS.lat, ANKARA_COORDS.lon);
      return dist <= ALERT_RADIUS_KM;
    });
  }, [aircraft]);

  // Custom aircraft icon
  const createAircraftIcon = (hdg: number, status: string, isSelected: boolean, isNewThreat: boolean, isNearAnkara: boolean, isHighlighted: boolean = false) => {
    let color = status === "EMRG" || isNewThreat || isNearAnkara ? "var(--accent-threat)" : isSelected ? "var(--text-main)" : "var(--accent-main)";
    if (isHighlighted && !isSelected && !isNewThreat && !isNearAnkara) {
      color = "var(--accent-info)"; // Highlight search results in amber/info
    }
    
    const size = isSelected || isHighlighted ? 32 : 24;
    const shadow = isSelected || isHighlighted ? `filter: drop-shadow(0 0 8px ${color});` : "";
    const animation = (isNewThreat || isNearAnkara) ? "animation: pulse-red 1.5s infinite;" : isHighlighted ? "animation: pulse-amber 2s infinite;" : "";
    const border = isNearAnkara ? "border: 2px solid var(--accent-threat); border-radius: 50%; padding: 4px; box-shadow: 0 0 15px rgba(var(--accent-threat-rgb), 0.5);" : 
                   isHighlighted ? "border: 1px solid var(--accent-info); border-radius: 50%; padding: 2px;" : "";
    
    return L.divIcon({
      className: "custom-div-icon",
      html: `
        <div style="transform: rotate(${hdg}deg); display: flex; align-items: center; justify-content: center; ${shadow} ${animation} ${border}">
          <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.2c.3.4.8.5 1.3.3l.5-.3c.4-.2.6-.6.5-1.1z"/>
          </svg>
        </div>
      `,
      iconSize: [size + (isNearAnkara ? 16 : isHighlighted ? 8 : 0), size + (isNearAnkara ? 16 : isHighlighted ? 8 : 0)],
      iconAnchor: [(size + (isNearAnkara ? 16 : isHighlighted ? 8 : 0)) / 2, (size + (isNearAnkara ? 16 : isHighlighted ? 8 : 0)) / 2],
    });
  };

  return (
    <div className="w-full h-full relative">
      <MapContainer
        center={center}
        zoom={6}
        scrollWheelZoom={true}
        className={cn("w-full h-full", isZoneMode && "cursor-crosshair")}
        style={{ background: "var(--bg-main)" }}
      >
        <MapController selectedAircraft={selectedAircraft} onMapClick={onMapClick} isZoneMode={isZoneMode} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url={theme === 'dark' 
            ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
            : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          }
        />
        
        {/* Ankara Alert Zone */}
        <Circle 
          center={[ANKARA_COORDS.lat, ANKARA_COORDS.lon]}
          radius={ALERT_RADIUS_KM * 1000}
          pathOptions={{
            color: aircraftNearAnkara.length > 0 ? "var(--accent-threat)" : "var(--accent-main)",
            fillColor: aircraftNearAnkara.length > 0 ? "var(--accent-threat)" : "var(--accent-main)",
            fillOpacity: 0.05,
            weight: 1,
            dashArray: "5, 5"
          }}
        />

        {/* Custom Alert Zones */}
        {customZones.map(zone => {
          const activeContacts = aircraft.filter(ac => calculateDistance(ac.lat, ac.lon, zone.lat, zone.lon) <= zone.radius);
          return (
            <Circle 
              key={zone.id}
              center={[zone.lat, zone.lon]}
              radius={zone.radius * 1000}
              pathOptions={{
                color: activeContacts.length > 0 ? "var(--accent-info)" : "var(--accent-main)",
                fillColor: activeContacts.length > 0 ? "var(--accent-info)" : "var(--accent-main)",
                fillOpacity: 0.05,
                weight: 1,
                dashArray: "5, 5"
              }}
            >
              <Popup className="tactical-popup">
                <div className="bg-[var(--bg-card)] text-[var(--text-main)] p-2 font-mono text-[10px] border border-[var(--accent-info)] border-opacity-20 glass">
                  <div className="text-[var(--accent-info)] font-bold mb-1 border-b border-[var(--border-main)] pb-1 flex justify-between">
                    <span>{zone.label}</span>
                    <button onClick={() => onRemoveZone(zone.id)} className="text-[var(--accent-threat)] hover:underline">DELETE</button>
                  </div>
                  <div className="text-[9px] text-[var(--text-muted)]">
                    RADIUS: {zone.radius}KM | CONTACTS: {activeContacts.length}
                  </div>
                </div>
              </Popup>
            </Circle>
          );
        })}

        {/* Selected Aircraft History Path */}
        {selectedHistory.length > 1 && (
          <Polyline 
            positions={selectedHistory.map(h => [h.lat, h.lon] as [number, number])}
            color="var(--accent-main)"
            weight={1}
            opacity={0.4}
            dashArray="5, 5"
          />
        )}

        {/* Ghost Marker for History Scrubbing */}
        {activeHistoryPoint && (
          <Marker
            position={[activeHistoryPoint.lat, activeHistoryPoint.lon]}
            icon={createAircraftIcon(activeHistoryPoint.hdg, activeHistoryPoint.status, true, false, false)}
            opacity={0.6}
            zIndexOffset={2000}
          >
              <Popup className="tactical-popup" autoPan={false}>
                <div className="bg-[var(--bg-card)] text-[var(--text-main)] p-2 font-mono text-[10px] border border-[var(--border-main)] glass">
                  <div className="text-[var(--accent-threat)] font-bold mb-1 border-b border-[var(--border-main)] pb-1 flex justify-between">
                    <span>HISTORICAL_POS</span>
                    <span>{new Date(activeHistoryPoint.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <span className="text-[var(--text-muted)]">THREAT:</span> 
                    <span className={cn(
                      "font-bold",
                      activeHistoryPoint.threatLevel === "CRITICAL" ? "text-[var(--accent-threat)]" :
                      activeHistoryPoint.threatLevel === "HIGH" ? "text-[var(--accent-warning)]" :
                      "text-[var(--accent-success)]"
                    )}>
                      {activeHistoryPoint.threatLevel} ({activeHistoryPoint.threatScore})
                    </span>
                    <span className="text-[var(--text-muted)]">ALT:</span> <span className="text-[var(--text-main)]">{activeHistoryPoint.alt}m</span>
                    <span className="text-[var(--text-muted)]">SPD:</span> <span className="text-[var(--text-main)]">{activeHistoryPoint.vel}kt</span>
                  </div>
                </div>
              </Popup>
          </Marker>
        )}

        {Object.entries(predictedPaths).map(([id, path]) => {
          const ac = aircraft.find(a => a.id === id);
          if (!ac || path.length === 0) return null;
          
          const positions: [number, number][] = [
            [ac.lat, ac.lon],
            ...path.map(p => [p.lat, p.lon] as [number, number])
          ];

          const lastPoint = path[path.length - 1];

          return (
            <React.Fragment key={`prediction-group-${id}`}>
              <Polyline 
                positions={positions}
                color="var(--accent-warning)"
                dashArray="10, 10"
                weight={3}
                opacity={0.8}
              />
              <Marker 
                position={[lastPoint.lat, lastPoint.lon]}
                icon={L.divIcon({
                  className: "prediction-end-icon",
                  html: `<div style="width: 8px; height: 8px; background: var(--accent-warning); border-radius: 50%; box-shadow: 0 0 10px var(--accent-warning); border: 1px solid var(--text-main);"></div>`,
                  iconSize: [8, 8],
                  iconAnchor: [4, 4],
                })}
              />
            </React.Fragment>
          );
        })}
        {aircraft.map((ac) => {
          const isSelected = selectedAircraft?.id === ac.id;
          const isNewThreat = newThreatIds.includes(ac.id);
          const isNearAnkara = aircraftNearAnkara.some(a => a.id === ac.id);
          const isHighlighted = searchQuery.length >= 2 && (
            ac.callsign.toLowerCase().includes(searchQuery.toLowerCase()) ||
            ac.id.toLowerCase().includes(searchQuery.toLowerCase())
          );
          
          return (
            <Marker
              key={ac.id}
              position={[ac.lat, ac.lon]}
              icon={createAircraftIcon(ac.hdg, ac.status, isSelected, isNewThreat, isNearAnkara, isHighlighted)}
              eventHandlers={{
                click: () => onSelect(ac),
              }}
              zIndexOffset={isSelected || isNewThreat || isNearAnkara || isHighlighted ? 1000 : 0}
            >
              <Popup className="tactical-popup">
                <div className="bg-[var(--bg-card)] text-[var(--text-main)] p-2 font-mono text-[10px] border border-[var(--border-main)] glass">
                  <div className="text-[var(--accent-main)] font-bold mb-1 border-b border-[var(--border-main)] pb-1 flex justify-between">
                    <span>{ac.callsign}</span>
                    <span className="text-[8px] opacity-50">{ac.id}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <span className="text-[var(--text-muted)]">ALT:</span> <span className="text-[var(--text-main)]">{ac.alt}m</span>
                    <span className="text-[var(--text-muted)]">SPD:</span> <span className="text-[var(--text-main)]">{ac.vel}kt</span>
                    <span className="text-[var(--text-muted)]">HDG:</span> <span className="text-[var(--text-main)]">{ac.hdg}°</span>
                    <span className="text-[var(--text-muted)]">SQK:</span> <span className={ac.status === 'EMRG' ? 'text-[var(--accent-threat)]' : 'text-[var(--text-main)]'}>{ac.sqk}</span>
                    <span className="text-[var(--text-muted)]">ORIGIN:</span> <span className="text-[var(--text-main)] truncate">{ac.origin}</span>
                  </div>
                  {isNearAnkara && (
                    <div className="mt-2 pt-1 border-t border-[var(--accent-threat)] border-opacity-20 text-[var(--accent-threat)] font-bold animate-pulse flex items-center gap-1">
                      <AlertTriangle size={10} />
                      PROXIMITY ALERT: ANKARA
                    </div>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {/* Map Overlay HUD */}
      <div className="absolute top-4 right-4 z-[1000] pointer-events-none flex flex-col gap-2 items-end">
        {/* Search Bar */}
        <div className="bg-[var(--glass-bg)] border border-[var(--border-main)] p-1 backdrop-blur-sm pointer-events-auto flex items-center gap-2 w-64 shadow-lg glass">
          <div className="pl-2 text-[var(--accent-main)]">
            <Search size={14} />
          </div>
          <input 
            type="text"
            placeholder="SEARCH CALLSIGN / ICAO..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent border-none outline-none text-[10px] font-mono text-[var(--text-main)] placeholder:text-[var(--text-muted)] w-full py-1"
          />
          {searchQuery && (
            <button 
              onClick={() => setSearchQuery("")}
              className="pr-2 text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {aircraftNearAnkara.length > 0 && (
          <div className="bg-[var(--accent-threat)] bg-opacity-10 border border-[var(--accent-threat)] p-3 backdrop-blur-md animate-pulse flex items-center gap-3 shadow-[0_0_20px_rgba(var(--accent-threat-rgb),0.3)] glass">
            <div className="bg-[var(--accent-threat)] p-1">
              <ShieldAlert size={16} className="text-white" />
            </div>
            <div>
              <div className="text-[10px] font-mono font-bold text-[var(--accent-threat)] tracking-widest uppercase">Airspace_Violation</div>
              <div className="text-[8px] font-mono text-[var(--text-main)] opacity-80 uppercase">
                {aircraftNearAnkara.length} CONTACT(S) WITHIN 50KM OF CAPITAL
              </div>
            </div>
          </div>
        )}

        {selectedAircraft && selectedHistory.length > 0 && (
          <div className="bg-[var(--glass-bg)] border border-[var(--border-main)] p-3 backdrop-blur-sm pointer-events-auto min-w-[200px] glass">
            <div className="flex items-center justify-between mb-2">
              <div className="text-[10px] font-mono font-bold text-[var(--accent-threat)] tracking-widest uppercase">Track_History</div>
              <div className="text-[8px] font-mono text-[var(--text-muted)]">{selectedHistory.length} POINTS</div>
            </div>
            
            <div className="flex flex-col gap-2">
              <input 
                type="range" 
                min="0" 
                max={selectedHistory.length - 1} 
                value={scrubIndex === null ? selectedHistory.length - 1 : scrubIndex}
                onChange={(e) => setScrubIndex(parseInt(e.target.value))}
                className="w-full h-1 bg-[var(--border-main)] rounded-lg appearance-none cursor-pointer accent-[var(--accent-threat)]"
              />
              <div className="flex justify-between text-[8px] font-mono text-[var(--text-muted)]">
                <span>{new Date(selectedHistory[0].timestamp).toLocaleTimeString()}</span>
                <span className="text-[var(--text-main)]">
                  {scrubIndex !== null ? new Date(selectedHistory[scrubIndex].timestamp).toLocaleTimeString() : "LIVE"}
                </span>
                <span>{new Date(selectedHistory[selectedHistory.length - 1].timestamp).toLocaleTimeString()}</span>
              </div>
              {scrubIndex !== null && (
                <button 
                  onClick={() => setScrubIndex(null)}
                  className="mt-1 text-[8px] font-mono text-[var(--accent-main)] hover:underline self-end"
                >
                  RETURN_TO_LIVE
                </button>
              )}
            </div>
          </div>
        )}

        <div className="bg-[var(--glass-bg)] border border-[var(--border-main)] p-2 backdrop-blur-sm glass">
          <div className="text-[8px] font-mono text-[var(--accent-main)] tracking-widest uppercase">Map_Source: ADSB.LOL</div>
          <div className="text-[8px] font-mono text-[var(--text-muted)] tracking-widest uppercase">Layer: CARTO_DARK</div>
          {selectedAircraft && (
            <div className="mt-1 pt-1 border-t border-[var(--border-main)] text-[8px] font-mono text-[var(--text-main)]">
              TRACKING: {selectedAircraft.callsign}
            </div>
          )}
        </div>
      </div>

      {/* Tactical Timeline HUD */}
      {selectedAircraft && selectedHistory.length > 0 && (
        <div className="absolute bottom-4 left-4 z-[1000] pointer-events-auto bg-[var(--glass-bg)] border border-[var(--border-main)] p-3 backdrop-blur-sm w-[380px] h-[220px] flex flex-col glass">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[10px] font-mono font-bold text-[var(--accent-main)] tracking-widest uppercase flex items-center gap-2">
              <Activity size={12} />
              Tactical_Timeline_History
            </div>
            <div className="flex items-center gap-3">
              <div className="flex flex-col items-end">
                <span className="text-[7px] text-[var(--text-muted)] uppercase">Altitude</span>
                <span className="text-[10px] font-mono text-[var(--text-main)] font-bold">
                  {activeHistoryPoint ? activeHistoryPoint.alt : selectedAircraft.alt}m
                </span>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-[7px] text-[var(--text-muted)] uppercase">Threat_Score</span>
                <span className={cn(
                  "text-[10px] font-mono font-bold",
                  (activeHistoryPoint?.threatLevel || selectedAircraft.status) === "CRITICAL" ? "text-[var(--accent-threat)]" :
                  (activeHistoryPoint?.threatLevel || selectedAircraft.status) === "HIGH" ? "text-[var(--accent-warning)]" :
                  "text-[var(--accent-success)]"
                )}>
                  {activeHistoryPoint ? activeHistoryPoint.threatScore : 0}
                </span>
              </div>
            </div>
          </div>
          
          {/* Altitude Chart */}
          <div className="flex-1 min-h-0 flex flex-col gap-2">
            <div className="h-[60px] relative">
              <div className="absolute top-0 left-0 text-[7px] text-[var(--text-muted)] uppercase font-mono">Alt_Profile</div>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart 
                  data={selectedHistory}
                  onMouseMove={(e) => {
                    if (typeof e.activeTooltipIndex === 'number') {
                      setScrubIndex(e.activeTooltipIndex);
                    }
                  }}
                >
                  <defs>
                    <linearGradient id="colorAlt" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent-main)" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="var(--accent-main)" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="timeLabel" hide />
                  <YAxis hide domain={['auto', 'auto']} />
                  <Area 
                    type="monotone" 
                    dataKey="alt" 
                    stroke="var(--accent-main)" 
                    fillOpacity={1} 
                    fill="url(#colorAlt)" 
                    isAnimationActive={false}
                  />
                  {scrubIndex !== null && (
                    <ReferenceLine x={selectedHistory[scrubIndex].timeLabel} stroke="var(--accent-threat)" strokeWidth={1} />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Threat Score Chart */}
            <div className="h-[60px] relative">
              <div className="absolute top-0 left-0 text-[7px] text-[var(--text-muted)] uppercase font-mono">Threat_Trend</div>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart 
                  data={selectedHistory}
                  onMouseMove={(e) => {
                    if (typeof e.activeTooltipIndex === 'number') {
                      setScrubIndex(e.activeTooltipIndex);
                    }
                  }}
                >
                  <defs>
                    <linearGradient id="colorThreat" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent-threat)" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="var(--accent-threat)" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="timeLabel" hide />
                  <YAxis hide domain={[0, 100]} />
                  <Area 
                    type="stepAfter" 
                    dataKey="threatScore" 
                    stroke="var(--accent-threat)" 
                    fillOpacity={1} 
                    fill="url(#colorThreat)" 
                    isAnimationActive={false}
                  />
                  {scrubIndex !== null && (
                    <ReferenceLine x={selectedHistory[scrubIndex].timeLabel} stroke="var(--accent-main)" strokeWidth={1} />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-2 flex flex-col gap-1">
            <input 
              type="range" 
              min="0" 
              max={selectedHistory.length - 1} 
              value={scrubIndex === null ? selectedHistory.length - 1 : scrubIndex}
              onChange={(e) => setScrubIndex(parseInt(e.target.value))}
              className="w-full h-1 bg-[var(--border-main)] rounded-lg appearance-none cursor-pointer accent-[var(--accent-main)]"
            />
            <div className="flex justify-between text-[7px] font-mono text-[var(--text-muted)] uppercase tracking-tighter">
              <span>T-20M: {selectedHistory[0].timeLabel}</span>
              <span className="text-[var(--accent-main)]">
                {scrubIndex !== null ? `REPLAY_MODE: ${selectedHistory[scrubIndex].timeLabel}` : "LIVE_TELEMETRY"}
              </span>
              <span>NOW: {selectedHistory[selectedHistory.length - 1].timeLabel}</span>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes pulse-red {
          0% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.1); opacity: 0.7; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes pulse-amber {
          0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(var(--accent-info-rgb), 0.4); }
          70% { transform: scale(1.1); box-shadow: 0 0 0 10px rgba(var(--accent-info-rgb), 0); }
          100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(var(--accent-info-rgb), 0); }
        }
        .custom-div-icon {
          background: transparent !important;
          border: none !important;
        }
        .tactical-popup .leaflet-popup-content-wrapper {
          background: var(--glass-bg) !important;
          color: var(--text-main) !important;
          border-radius: 0 !important;
          border: 1px solid var(--border-main) !important;
          padding: 0 !important;
          backdrop-filter: blur(8px);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
        }
        .tactical-popup .leaflet-popup-tip {
          background: var(--glass-bg) !important;
          backdrop-filter: blur(8px);
        }
      `}</style>
    </div>
  );
};

export default MapView;
