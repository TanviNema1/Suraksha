import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api/client';

export default function HistoryLogs() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [eventType, setEventType] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getEvents({
        event_type: eventType,
        start_date: startDate,
        end_date: endDate,
        search,
        page,
        page_size: 15,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
      setTotalPages(res.total_pages || 1);
    } catch (err) {
      setError(err.message || 'Failed to load event history');
    } finally {
      setLoading(false);
    }
  }, [eventType, startDate, endDate, search, page]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = () => {
    const headers = [
      'ID',
      'Timestamp',
      'Device',
      'Location',
      'Event Type',
      'Confidence',
      'Acknowledged',
      'False Alarm',
      'Note',
    ];
    const rows = items.map((e) => [
      e.id,
      e.timestamp,
      e.device_id,
      `"${(e.location_name || '').replace(/"/g, '""')}"`,
      e.event_type,
      e.confidence ?? '',
      e.acknowledged ? 'Yes' : 'No',
      e.false_alarm ? 'Yes' : 'No',
      `"${(e.ack_note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suraksha-events-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold">Event History &amp; Logs</h1>
            <p className="text-xs text-slate-500">{total} total matching records</p>
          </div>
          <button
            onClick={exportCsv}
            disabled={items.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search location, note..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          <select
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="ALL">All Event Types</option>
            <option value="MALE_ENTRY">Male Entry</option>
            <option value="FEMALE_ENTRY">Female Entry</option>
            <option value="TAMPER">Tamper</option>
            <option value="MOTION">Motion</option>
            <option value="DEVICE_OFFLINE">Device Offline</option>
            <option value="DEVICE_ONLINE">Device Online</option>
          </select>

          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            aria-label="Start date"
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />

          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            aria-label="End date"
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        {error && <p className="text-xs text-rose-500">{error}</p>}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2.5 px-3">Time</th>
                <th className="py-2.5 px-3">Event</th>
                <th className="py-2.5 px-3">Location</th>
                <th className="py-2.5 px-3">Confidence</th>
                <th className="py-2.5 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Loading events...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No events match your filters.
                  </td>
                </tr>
              ) : (
                items.map((ev) => (
                  <tr
                    key={ev.id}
                    onClick={() => setSelectedEvent(ev)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {new Date(ev.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-semibold">
                      <span
                        className={
                          ev.event_type === 'MALE_ENTRY'
                            ? 'text-red-600 dark:text-red-400'
                            : ev.event_type === 'FEMALE_ENTRY'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : ev.event_type === 'TAMPER'
                            ? 'text-orange-600 dark:text-orange-400'
                            : 'text-slate-500'
                        }
                      >
                        {ev.event_type}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">{ev.location_name}</td>
                    <td className="py-2.5 px-3">
                      {ev.confidence != null ? `${Math.round(ev.confidence * 100)}%` : '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      {ev.acknowledged ? (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {ev.false_alarm ? 'False Alarm' : 'Acknowledged'}
                        </span>
                      ) : (
                        <span className="text-red-600 font-bold">Unacknowledged</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-40 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Event #{selectedEvent.id} Details</h3>
              <button
                onClick={() => setSelectedEvent(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div><strong>Type:</strong> {selectedEvent.event_type}</div>
              <div><strong>Location:</strong> {selectedEvent.location_name} ({selectedEvent.device_id})</div>
              <div><strong>Time:</strong> {new Date(selectedEvent.timestamp).toLocaleString()}</div>
              <div>
                <strong>Sensors:</strong> PIR {selectedEvent.sensor?.pir ? 'ON' : 'OFF'} · Vibration{' '}
                {selectedEvent.sensor?.vibration ? 'ON' : 'OFF'}
              </div>
              {selectedEvent.ack_note && (
                <div><strong>Note:</strong> {selectedEvent.ack_note}</div>
              )}
              {selectedEvent.acknowledged_by && (
                <div><strong>Acknowledged By:</strong> {selectedEvent.acknowledged_by}</div>
              )}
            </div>

            {selectedEvent.snapshot_b64 ? (
              <img
                src={selectedEvent.snapshot_b64}
                alt="Event snapshot"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <p className="text-xs text-slate-400 italic">No snapshot stored for this event.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
