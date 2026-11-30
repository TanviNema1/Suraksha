import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, clearToken, createWebSocket, getToken } from './api/client';
import { startAlarm, stopAlarm } from './utils/alarm';
import { sendPushNotification } from './utils/notifications';
import LoginPage from './components/LoginPage';
import Navbar from './components/Navbar';
import LiveStatus from './components/LiveStatus';
import AlertModal from './components/AlertModal';
import HistoryLogs from './components/HistoryLogs';
import AnalyticsView from './components/AnalyticsView';
import SettingsView from './components/SettingsView';

const CRITICAL_TYPES = new Set(['MALE_ENTRY', 'TAMPER']);

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('suraksha_theme');
    return saved ? saved === 'dark' : true;
  });

  const [owner, setOwner] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [activeTab, setActiveTab] = useState('live');
  const [wsStatus, setWsStatus] = useState('disconnected');
  const [loading, setLoading] = useState(true);

  const [devices, setDevices] = useState([]);
  const [stats, setStats] = useState(null);
  const [liveEvents, setLiveEvents] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [settings, setSettings] = useState(null);

  const [activeAlert, setActiveAlert] = useState(null);
  const [muted, setMuted] = useState(false);
  const repeatTimerRef = useRef(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('suraksha_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('suraksha_theme', 'light');
    }
  }, [darkMode]);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    try {
      const [devs, st, evRes, cts, stgs] = await Promise.all([
        api.getDevices(),
        api.getStats(),
        api.getEvents({ page: 1, page_size: 25 }),
        api.getContacts(),
        api.getSettings(),
      ]);
      setDevices(devs);
      setStats(st);
      const events = evRes.items || [];
      setLiveEvents(events);
      setContacts(cts);
      setSettings(stgs);

      const unacked = events.find(
        (e) => !e.acknowledged && CRITICAL_TYPES.has(e.event_type)
      );
      if (unacked) {
        setActiveAlert(unacked);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setAuthChecked(true);
      return;
    }
    api
      .me()
      .then((u) => {
        setOwner(u);
        return loadDashboardData();
      })
      .catch(() => clearToken())
      .finally(() => setAuthChecked(true));
  }, [loadDashboardData]);

  // Trigger alarm + 60s repeat whenever activeAlert is set
  useEffect(() => {
    if (repeatTimerRef.current) {
      clearInterval(repeatTimerRef.current);
      repeatTimerRef.current = null;
    }

    if (!activeAlert) {
      stopAlarm();
      return;
    }

    const soundOn = !muted && (settingsRef.current?.sound_enabled ?? true);
    startAlarm({ soundEnabled: soundOn });

    repeatTimerRef.current = setInterval(() => {
      const stillSound = !muted && (settingsRef.current?.sound_enabled ?? true);
      startAlarm({ soundEnabled: stillSound });
    }, 60_000);

    return () => {
      if (repeatTimerRef.current) clearInterval(repeatTimerRef.current);
      stopAlarm();
    };
  }, [activeAlert, muted]);

  // WebSocket live connection with auto-reconnect
  useEffect(() => {
    if (!owner) return;

    let ws = null;
    let reconnectTimer = null;
    let closedByUser = false;

    const connect = () => {
      ws = createWebSocket(
        (msg) => {
          if (msg.type === 'NEW_EVENT') {
            const ev = msg.event;
            setLiveEvents((prev) => [ev, ...prev.filter((p) => p.id !== ev.id)].slice(0, 50));
            if (msg.device) {
              setDevices((prev) => {
                const idx = prev.findIndex((d) => d.device_id === msg.device.device_id);
                if (idx === -1) return [...prev, msg.device];
                const copy = [...prev];
                copy[idx] = { ...copy[idx], ...msg.device };
                return copy;
              });
            }
            api.getStats().then(setStats).catch(() => {});

            if (CRITICAL_TYPES.has(ev.event_type) && !ev.acknowledged) {
              setMuted(false);
              setActiveAlert(ev);

              if (settingsRef.current?.push_enabled ?? true) {
                const title =
                  ev.event_type === 'TAMPER'
                    ? 'SURAKSHA: DEVICE TAMPER!'
                    : 'SURAKSHA: UNAUTHORIZED MALE ENTRY!';
                sendPushNotification(
                  title,
                  `${ev.location_name} (${Math.round((ev.confidence ?? 1) * 100)}% confidence)`
                );
              }
            }
          } else if (msg.type === 'HEARTBEAT' && msg.device) {
            setDevices((prev) =>
              prev.map((d) =>
                d.device_id === msg.device.device_id ? { ...d, ...msg.device } : d
              )
            );
          } else if (msg.type === 'EVENT_ACKNOWLEDGED' && msg.event) {
            const updated = msg.event;
            setLiveEvents((prev) =>
              prev.map((e) => (e.id === updated.id ? updated : e))
            );
            setActiveAlert((curr) => (curr && curr.id === updated.id ? null : curr));
            api.getStats().then(setStats).catch(() => {});
          }
        },
        (status) => {
          setWsStatus(status);
          if (!closedByUser && (status === 'disconnected' || status === 'error')) {
            clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(connect, 3000);
          }
        }
      );
    };

    connect();
    return () => {
      closedByUser = true;
      clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [owner]);

  const handleAcknowledge = async (eventId, note, falseAlarm) => {
    const res = await api.acknowledgeEvent(eventId, note, falseAlarm);
    const updated = res.event;
    setLiveEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
    setActiveAlert(null);
    stopAlarm();
    api.getStats().then(setStats).catch(() => {});
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Loading Suraksha...
      </div>
    );
  }

  if (!owner) {
    return (
      <LoginPage
        onSuccess={(u) => {
          setOwner(u);
          loadDashboardData();
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-8 bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        wsStatus={wsStatus}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        owner={owner}
        onLogout={() => {
          clearToken();
          setOwner(null);
        }}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-5">
        {activeTab === 'live' && (
          <LiveStatus
            devices={devices}
            stats={stats}
            liveEvents={liveEvents}
            activeAlert={activeAlert}
            onOpenAlert={(ev) => setActiveAlert(ev)}
            loading={loading}
          />
        )}
        {activeTab === 'history' && <HistoryLogs />}
        {activeTab === 'analytics' && <AnalyticsView stats={stats} loading={loading} />}
        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onSettingsChange={setSettings}
            contacts={contacts}
            onRefreshContacts={() => api.getContacts().then(setContacts)}
            devices={devices}
            onRefreshDevices={() => api.getDevices().then(setDevices)}
          />
        )}
      </main>

      <AlertModal
        alertEvent={activeAlert}
        contacts={contacts}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        onAcknowledge={handleAcknowledge}
      />
    </div>
  );
}
