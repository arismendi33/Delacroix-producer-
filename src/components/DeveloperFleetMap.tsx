import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Navigation,
  PackageCheck,
  Phone,
  Battery,
  MapPin,
  Radio,
  Crosshair,
  Bike,
  Car,
  Footprints,
  Truck,
  Clock,
  X,
  CheckCircle2,
  PauseCircle
} from 'lucide-react';
import { DriverPresenceItem } from '../services/driverPresenceSync';

if (typeof window !== 'undefined' && (L as any)?.DomUtil) {
  const origGetPos = L.DomUtil.getPosition;
  (L.DomUtil as any).getPosition = function (el: HTMLElement) {
    if (!el) return new L.Point(0, 0);
    try {
      return origGetPos(el) || new L.Point(0, 0);
    } catch {
      return new L.Point(0, 0);
    }
  };
  const origSetPos = L.DomUtil.setPosition;
  (L.DomUtil as any).setPosition = function (el: HTMLElement, point: L.Point) {
    if (!el) return;
    try {
      origSetPos(el, point);
    } catch {
      // ignore
    }
  };
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getPhaseLabel(phase: number): string {
  if (phase === 1) return 'Fase 1 · En camino al establecimiento';
  if (phase === 2) return 'Fase 2 · Retirando / verificando paquete';
  if (phase === 3) return 'Fase 3 · En ruta hacia la casa del cliente';
  if (phase === 4) return 'Fase 4 · En puerta solicitando PIN';
  return 'Entrega en curso';
}

function getStatusBadge(driver: DriverPresenceItem) {
  if (driver.hasActiveOrder || driver.status === 'in_delivery') {
    return {
      label: 'En Entrega Activa',
      short: 'En Entrega',
      bgClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40'
    };
  }
  if (driver.isOnline || driver.status === 'online_available') {
    return {
      label: 'Conectado · Disponible',
      short: 'Disponible',
      bgClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
    };
  }
  return {
    label: 'Conectado · En Pausa',
    short: 'En Pausa',
    bgClass: 'bg-slate-500/20 text-slate-300 border-slate-500/40'
  };
}

function formatAgeSeconds(updatedAtMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.round((nowMs - updatedAtMs) / 1000));
  if (diffSec < 5) return 'En vivo ahora';
  if (diffSec < 60) return `Hace ${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  return `Hace ${mins}m`;
}

function createDriverMarkerIcon(driver: DriverPresenceItem, isSelected: boolean): L.DivIcon {
  const inDelivery = driver.hasActiveOrder || driver.status === 'in_delivery';
  const online = driver.isOnline || driver.status === 'online_available';

  const ringColor = inDelivery ? '#ff6e00' : online ? '#10b981' : '#64748b';
  const badgeBg = inDelivery ? '#7c2d12' : online ? '#064e3b' : '#1e293b';
  const pulseHtml =
    inDelivery || online
      ? `<span style="position:absolute;inset:-6px;border-radius:9999px;background:${ringColor};opacity:0.28;animation:ping 1.6s cubic-bezier(0,0,0.2,1) infinite;"></span>`
      : '';

  const emoji =
    driver.vehicleType === 'caminando'
      ? '🚶'
      : driver.vehicleType === 'bici'
      ? '🚲'
      : driver.vehicleType === 'auto'
      ? '🚗'
      : driver.vehicleType === 'furgon'
      ? '🚐'
      : '🏍️';

  const firstName = escapeHtml((driver.name || 'Socio').trim().split(' ')[0].slice(0, 12));
  const orderTag = inDelivery && driver.activeOrderId ? ` · #${escapeHtml(driver.activeOrderId.slice(0, 8))}` : '';
  const borderWidth = isSelected ? '3px' : '2px';

  return L.divIcon({
    className: 'gd-fleet-marker',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;user-select:none;transform:translate3d(0,0,0);">
        <div style="background:${badgeBg};color:#ffffff;font-size:10px;font-weight:800;padding:2px 7px;border-radius:9999px;border:1.5px solid ${ringColor};box-shadow:0 4px 12px rgba(0,0,0,0.45);white-space:nowrap;margin-bottom:4px;">
          ${firstName}${orderTag}
        </div>
        <div style="position:relative;width:36px;height:36px;display:flex;align-items:center;justify-content:center;">
          ${pulseHtml}
          <div style="position:relative;width:36px;height:36px;border-radius:9999px;background:#0b0f19;border:${borderWidth} solid ${ringColor};box-shadow:0 6px 16px rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;font-size:16px;">
            ${emoji}
          </div>
        </div>
      </div>
    `,
    iconSize: [110, 62],
    iconAnchor: [55, 42]
  });
}

interface DeveloperFleetMapProps {
  drivers: DriverPresenceItem[];
}

export const DeveloperFleetMap: React.FC<DeveloperFleetMapProps> = ({ drivers }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const hasAutoFittedRef = useRef(false);

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'in_delivery' | 'online'>('all');
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 3000);
    return () => clearInterval(t);
  }, []);

  const filteredDrivers = useMemo(() => {
    return drivers.filter((d) => {
      if (filterMode === 'in_delivery') return d.hasActiveOrder || d.status === 'in_delivery';
      if (filterMode === 'online') return (d.isOnline || d.status === 'online_available') && !d.hasActiveOrder;
      return true;
    });
  }, [drivers, filterMode]);

  const counts = useMemo(() => {
    let inDelivery = 0;
    let available = 0;
    let paused = 0;
    drivers.forEach((d) => {
      if (d.hasActiveOrder || d.status === 'in_delivery') inDelivery += 1;
      else if (d.isOnline || d.status === 'online_available') available += 1;
      else paused += 1;
    });
    return { total: drivers.length, inDelivery, available, paused };
  }, [drivers]);

  const selectedDriver = useMemo(
    () => drivers.find((d) => d.uid === selectedUid) || null,
    [drivers, selectedUid]
  );

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    delete (containerRef.current as any)._leaflet_id;

    const map = L.map(containerRef.current, {
      center: [8.293, -62.728],
      zoom: 13,
      zoomControl: true,
      attributionControl: false,
      fadeAnimation: false
    });
    mapRef.current = map;

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      crossOrigin: true
    }).addTo(map);

    const resizeObserver = new ResizeObserver(() => {
      const m = mapRef.current;
      if (m && (m as any)._mapPane) {
        try {
          m.invalidateSize({ animate: false, pan: false });
        } catch {
          // ignore
        }
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current.clear();
      if (mapRef.current) {
        try {
          mapRef.current.stop();
          mapRef.current.remove();
        } catch {
          // ignore
        }
        mapRef.current = null;
      }
      if (containerRef.current) {
        delete (containerRef.current as any)._leaflet_id;
      }
    };
  }, []);

  // Sync driver markers smoothly in-place via .setLatLng()
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !(map as any)._mapPane) return;

    const activeIds = new Set<string>();
    filteredDrivers.forEach((d) => {
      activeIds.add(d.uid);
      const isSelected = d.uid === selectedUid;
      const icon = createDriverMarkerIcon(d, isSelected);
      const existing = markersRef.current.get(d.uid);

      if (existing) {
        existing.setLatLng([d.lat, d.lng]);
        existing.setIcon(icon);
        existing.setZIndexOffset(isSelected ? 1200 : d.hasActiveOrder ? 800 : 400);
      } else {
        const marker = L.marker([d.lat, d.lng], {
          icon,
          zIndexOffset: isSelected ? 1200 : 500
        }).addTo(map);
        marker.on('click', () => {
          setSelectedUid(d.uid);
          try {
            map.flyTo([d.lat, d.lng], Math.max(map.getZoom(), 15), {
              animate: true,
              duration: 0.45
            });
          } catch {
            // ignore
          }
        });
        markersRef.current.set(d.uid, marker);
      }
    });

    for (const [uid, marker] of markersRef.current.entries()) {
      if (!activeIds.has(uid)) {
        marker.remove();
        markersRef.current.delete(uid);
      }
    }

    if (!hasAutoFittedRef.current && filteredDrivers.length > 0) {
      hasAutoFittedRef.current = true;
      try {
        if (filteredDrivers.length === 1) {
          map.setView([filteredDrivers[0].lat, filteredDrivers[0].lng], 15);
        } else {
          const bounds = L.latLngBounds(filteredDrivers.map((d) => [d.lat, d.lng]));
          map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
        }
      } catch {
        // ignore
      }
    }
  }, [filteredDrivers, selectedUid]);

  const handleFocusDriver = (d: DriverPresenceItem) => {
    setSelectedUid(d.uid);
    const map = mapRef.current;
    if (map && (map as any)._mapPane) {
      try {
        map.flyTo([d.lat, d.lng], 16, { animate: true, duration: 0.5 });
      } catch {
        // ignore
      }
    }
  };

  const handleCenterAll = () => {
    const map = mapRef.current;
    if (!map || !(map as any)._mapPane || filteredDrivers.length === 0) return;
    try {
      if (filteredDrivers.length === 1) {
        map.flyTo([filteredDrivers[0].lat, filteredDrivers[0].lng], 15, { animate: true, duration: 0.45 });
      } else {
        map.flyToBounds(
          L.latLngBounds(filteredDrivers.map((d) => [d.lat, d.lng])),
          { animate: true, duration: 0.45, padding: [50, 50], maxZoom: 15 }
        );
      }
    } catch {
      // ignore
    }
  };

  const renderVehicleIcon = (type: DriverPresenceItem['vehicleType']) => {
    if (type === 'caminando') return <Footprints className="w-4 h-4 text-emerald-400" />;
    if (type === 'auto') return <Car className="w-4 h-4 text-sky-400" />;
    if (type === 'furgon') return <Truck className="w-4 h-4 text-amber-400" />;
    return <Bike className="w-4 h-4 text-orange-400" />;
  };

  return (
    <div className="space-y-4">
      {/* Top Fleet Telemetry Summary & Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 rounded-3xl bg-[#0e1320] border border-white/10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-black px-3 py-1.5 rounded-xl bg-white/10 text-white">
            <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            <span>{counts.total} Conectados</span>
          </span>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`h-8 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
              filterMode === 'all' ? 'bg-white text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            Todos ({counts.total})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('in_delivery')}
            className={`h-8 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
              filterMode === 'in_delivery'
                ? 'bg-orange-500 text-white'
                : 'bg-orange-500/15 text-orange-300 border border-orange-500/30'
            }`}
          >
            En Entrega ({counts.inDelivery})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('online')}
            className={`h-8 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
              filterMode === 'online'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
            }`}
          >
            Disponibles ({counts.available})
          </button>
        </div>

        <button
          type="button"
          onClick={handleCenterAll}
          className="h-8 px-3 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-cyan-500/25 transition"
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>Encuadrar Flota</span>
        </button>
      </div>

      {/* Map + Live Driver List & Clicked Driver Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Interactive Map */}
        <div className="lg:col-span-8 relative h-[430px] sm:h-[520px] rounded-3xl overflow-hidden border border-white/15 bg-slate-950 shadow-2xl">
          <div ref={containerRef} className="w-full h-full z-0" />

          {filteredDrivers.length === 0 && (
            <div className="absolute inset-x-4 top-4 z-10 p-3.5 rounded-2xl bg-[#0b0f19]/90 backdrop-blur-md border border-white/15 text-xs text-slate-200 flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-orange-400 shrink-0" />
              <span>
                Esperando señales GPS de entregadores conectados. Abre el Modo Entregador para ver su movimiento en tiempo real aquí.
              </span>
            </div>
          )}

          {/* Selected Driver Floating Inspector Card */}
          {selectedDriver && (
            <div className="absolute inset-x-3 bottom-3 sm:left-auto sm:right-3 sm:w-96 z-20 rounded-2xl bg-[#0b0f19]/95 backdrop-blur-xl border border-white/20 p-4 shadow-2xl text-white space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                    {renderVehicleIcon(selectedDriver.vehicleType)}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-black truncate">{selectedDriver.name}</h4>
                    <p className="text-[11px] text-slate-400 truncate">
                      {selectedDriver.vehicleModel || 'Moto'} · {selectedDriver.vehiclePlate || 'Sin placa'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUid(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 cursor-pointer shrink-0"
                  aria-label="Cerrar detalle"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center flex-wrap gap-2">
                <span
                  className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-lg border ${
                    getStatusBadge(selectedDriver).bgClass
                  }`}
                >
                  {getStatusBadge(selectedDriver).label}
                </span>
                <span className="text-[10px] font-mono px-2 py-1 rounded-lg bg-white/10 text-slate-200 inline-flex items-center gap-1">
                  <Battery className="w-3 h-3 text-emerald-400" />
                  {selectedDriver.batteryLevel}%
                </span>
                <span className="text-[10px] font-mono px-2 py-1 rounded-lg bg-white/10 text-slate-300 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-cyan-400" />
                  {formatAgeSeconds(selectedDriver.updatedAtMs, nowTick)}
                </span>
              </div>

              {selectedDriver.hasActiveOrder ? (
                <div className="p-3 rounded-xl bg-orange-500/15 border border-orange-500/35 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-black text-orange-300">
                    <span className="inline-flex items-center gap-1.5">
                      <PackageCheck className="w-3.5 h-3.5" />
                      Pedido #{selectedDriver.activeOrderId}
                    </span>
                    <span className="font-mono text-emerald-300">
                      ${selectedDriver.activeOrderPayoutUsd.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-[11px] font-bold text-white">
                    {getPhaseLabel(selectedDriver.activeOrderPhase)}
                  </p>
                  <p className="text-[11px] text-slate-300 truncate">
                    <strong>Recogida:</strong> {selectedDriver.activeOrderPickup || 'Comercio'}
                  </p>
                  <p className="text-[11px] text-slate-300 truncate">
                    <strong>Entrega:</strong> {selectedDriver.activeOrderDropoff || 'Cliente'}
                  </p>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-slate-300 flex items-center gap-2">
                  {selectedDriver.isOnline ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Sin entrega activa. Listo para recibir pedidos en {selectedDriver.cityArea}.</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Turno en pausa en {selectedDriver.cityArea}.</span>
                    </>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
                <span>
                  GPS: {selectedDriver.lat.toFixed(5)}, {selectedDriver.lng.toFixed(5)}
                </span>
                {selectedDriver.phone && (
                  <a
                    href={`tel:${selectedDriver.phone}`}
                    className="inline-flex items-center gap-1 text-cyan-300 hover:underline font-sans font-bold"
                  >
                    <Phone className="w-3 h-3" />
                    {selectedDriver.phone}
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Side: Clickable Live Fleet List */}
        <div className="lg:col-span-4 rounded-3xl bg-[#0e1320] border border-white/10 p-4 flex flex-col max-h-[520px]">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div>
              <h3 className="text-sm font-black text-white">Flota en Tiempo Real</h3>
              <p className="text-[11px] text-slate-400">
                Haz clic en un entregador para ubicarlo y ver su entrega
              </p>
            </div>
            <Navigation className="w-4 h-4 text-cyan-400 shrink-0" />
          </div>

          <div className="mt-3 space-y-2.5 overflow-y-auto pr-1 flex-1">
            {filteredDrivers.map((d) => {
              const badge = getStatusBadge(d);
              const isSelected = d.uid === selectedUid;
              return (
                <button
                  key={d.uid}
                  type="button"
                  onClick={() => handleFocusDriver(d)}
                  className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-cyan-500/15 border-cyan-400 ring-1 ring-cyan-400/50'
                      : 'bg-black/35 border-white/10 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                        {renderVehicleIcon(d.vehicleType)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-white truncate">{d.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {d.cityArea} · {formatAgeSeconds(d.updatedAtMs, nowTick)}
                        </p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${badge.bgClass}`}>
                      {badge.short}
                    </span>
                  </div>

                  {d.hasActiveOrder && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-orange-500/10 border border-orange-500/25 text-[10.5px] text-orange-200 flex items-center justify-between gap-2">
                      <span className="truncate font-bold">
                        #{d.activeOrderId} · {getPhaseLabel(d.activeOrderPhase)}
                      </span>
                      <span className="font-mono font-black text-emerald-300 shrink-0">
                        ${d.activeOrderPayoutUsd.toFixed(2)}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}

            {filteredDrivers.length === 0 && (
              <div className="py-12 text-center space-y-1.5">
                <Radio className="w-6 h-6 text-slate-600 mx-auto" />
                <p className="text-xs font-bold text-slate-400">Sin entregadores en este filtro</p>
                <p className="text-[11px] text-slate-500">
                  Los entregadores conectados aparecen aquí automáticamente.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
