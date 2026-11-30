import React, { useState } from 'react';
import { Bell, KeyRound, Plus, RefreshCw, Shield, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { requestNotificationPermission } from '../utils/notifications';

export default function SettingsView({
  settings,
  onSettingsChange,
  contacts = [],
  onRefreshContacts,
  devices = [],
  onRefreshDevices,
}) {
  const [saving, setSaving] = useState(false);
  const [newContact, setNewContact] = useState({ name: '', role: 'Warden', phone: '' });
  const [newDevice, setNewDevice] = useState({ device_id: '', location_name: '' });
  const [revealedKey, setRevealedKey] = useState(null);
  const [pushStatus, setPushStatus] = useState(
    'Notification' in window ? Notification.permission : 'unsupported'
  );

  const toggleSetting = async (field) => {
    if (!settings) return;
    const updated = { ...settings, [field]: !settings[field] };
    setSaving(true);
    try {
      const res = await api.updateSettings(updated);
      onSettingsChange(res);
    } finally {
      setSaving(false);
    }
  };

  const handleQuietTimeChange = async (field, val) => {
    if (!settings) return;
    const updated = { ...settings, [field]: val };
    const res = await api.updateSettings(updated);
    onSettingsChange(res);
  };

  const handleAddContact = async (e) => {
    e.preventDefault();
    if (!newContact.name || !newContact.phone) return;
    await api.addContact(newContact);
    setNewContact({ name: '', role: 'Warden', phone: '' });
    onRefreshContacts();
  };

  const handleDeleteContact = async (id) => {
    await api.deleteContact(id);
    onRefreshContacts();
  };

  const handleAddDevice = async (e) => {
    e.preventDefault();
    if (!newDevice.device_id || !newDevice.location_name) return;
    const res = await api.addDevice(newDevice.device_id, newDevice.location_name);
    setRevealedKey({ device_id: res.device_id, api_key: res.api_key });
    setNewDevice({ device_id: '', location_name: '' });
    onRefreshDevices();
  };

  const handleRotateKey = async (deviceId) => {
    const res = await api.rotateDeviceKey(deviceId);
    setRevealedKey(res);
    onRefreshDevices();
  };

  const handleEnablePush = async () => {
    const perm = await requestNotificationPermission();
    setPushStatus(perm);
  };

  return (
    <div className="space-y-6">
      {/* Alert & Privacy Preferences */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h2 className="text-base font-bold flex items-center gap-2">
          <Shield className="w-4 h-4 text-rose-500" />
          Alert &amp; Privacy Settings
        </h2>

        {settings && (
          <div className="space-y-3 text-sm">
            {[
              {
                key: 'sound_enabled',
                label: 'Loud Siren Sound on Critical Alerts',
                desc: 'Plays an audible siren when Male Entry or Tamper arrives.',
              },
              {
                key: 'push_enabled',
                label: 'Browser / PWA Push Notifications',
                desc: 'Alerts you even when the browser tab is in the background.',
              },
              {
                key: 'snapshots_enabled',
                label: 'Store Low-Resolution Snapshots (Privacy-First)',
                desc: 'When disabled, incoming snapshots are discarded and never stored.',
              },
              {
                key: 'quiet_hours_enabled',
                label: 'Quiet Hours (Non-Critical Events Only)',
                desc: 'Critical Male Entry & Tamper alerts ALWAYS bypass quiet hours.',
              },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"
              >
                <div>
                  <div className="font-medium">{item.label}</div>
                  <div className="text-xs text-slate-500">{item.desc}</div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => toggleSetting(item.key)}
                  className={`w-12 h-7 rounded-full transition p-1 shrink-0 ${
                    settings[item.key] ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                  aria-pressed={settings[item.key]}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      settings[item.key] ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            ))}

            {settings.quiet_hours_enabled && (
              <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
                <label className="flex items-center gap-2">
                  Start:
                  <input
                    type="time"
                    value={settings.quiet_start}
                    onChange={(e) => handleQuietTimeChange('quiet_start', e.target.value)}
                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="flex items-center gap-2">
                  End:
                  <input
                    type="time"
                    value={settings.quiet_end}
                    onChange={(e) => handleQuietTimeChange('quiet_end', e.target.value)}
                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
              </div>
            )}

            <div className="pt-2">
              <button
                onClick={handleEnablePush}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <Bell className="w-4 h-4" />
                Push Permission: {pushStatus}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Emergency Contacts */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h2 className="text-base font-bold">Emergency Contacts</h2>
        <div className="space-y-2">
          {contacts.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm"
            >
              <div>
                <span className="font-semibold">{c.name}</span>
                <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700">
                  {c.role}
                </span>
                <div className="text-xs text-slate-500 font-mono mt-0.5">{c.phone}</div>
              </div>
              <button
                onClick={() => handleDeleteContact(c.id)}
                className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                aria-label={`Delete ${c.name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2">
          <input
            type="text"
            placeholder="Name"
            value={newContact.name}
            onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <select
            value={newContact.role}
            onChange={(e) => setNewContact({ ...newContact, role: e.target.value })}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="Warden">Warden</option>
            <option value="Security">Security</option>
            <option value="Police">Police</option>
          </select>
          <input
            type="tel"
            placeholder="Phone (+91...)"
            value={newContact.phone}
            onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Add Contact
          </button>
        </form>
      </section>

      {/* Device Management */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h2 className="text-base font-bold flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-indigo-500" />
          Devices &amp; API Keys
        </h2>

        {revealedKey && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-xs">
            <strong>New API Key for {revealedKey.device_id}:</strong>{' '}
            <code className="font-mono select-all">{revealedKey.api_key}</code>
          </div>
        )}

        <div className="space-y-2">
          {devices.map((d) => (
            <div
              key={d.device_id}
              className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs"
            >
              <div>
                <div className="font-semibold">
                  {d.location_name} <span className="font-mono text-slate-400">({d.device_id})</span>
                </div>
                <div className="text-slate-500 font-mono mt-0.5">Key: {d.api_key_masked}</div>
              </div>
              <button
                onClick={() => handleRotateKey(d.device_id)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 font-medium"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Rotate Key
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddDevice} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
          <input
            type="text"
            placeholder="Device ID (e.g. pi-002)"
            value={newDevice.device_id}
            onChange={(e) => setNewDevice({ ...newDevice, device_id: e.target.value })}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="text"
            placeholder="Location (e.g. Block B Back Gate)"
            value={newDevice.location_name}
            onChange={(e) => setNewDevice({ ...newDevice, location_name: e.target.value })}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Add Device
          </button>
        </form>
      </section>
    </div>
  );
}
