"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AdminPageShell from "./AdminPageShell";
import { adminRequest, getAdminErrorMessage } from "../dashboard/adminApi";

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

function shiftMonth(month, offset) {
  const date = new Date(`${month}-01T00:00:00.000Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

function monthLabel(month) {
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(`${month}-01T00:00:00.000Z`));
}

function getMonthDays(month) {
  const start = new Date(`${month}-01T00:00:00.000Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return Math.round((end - start) / 86_400_000);
}

function getRoomDayCounts(bookings, month) {
  const counts = new Map();
  const monthStart = `${month}-01`;
  const monthEnd = shiftMonth(month, 1) + "-01";

  bookings.forEach((booking) => {
    if (!booking.roomId || !booking.checkIn || !booking.checkOut) return;
    const firstDay = booking.checkIn.slice(0, 10) < monthStart
      ? monthStart
      : booking.checkIn.slice(0, 10);
    const lastDay = booking.checkOut.slice(0, 10) > monthEnd
      ? monthEnd
      : booking.checkOut.slice(0, 10);
    const day = new Date(`${firstDay}T00:00:00.000Z`);
    const end = new Date(`${lastDay}T00:00:00.000Z`);

    while (day < end) {
      const key = `${booking.roomId}:${day.toISOString().slice(0, 10)}`;
      counts.set(key, (counts.get(key) || 0) + 1);
      day.setUTCDate(day.getUTCDate() + 1);
    }
  });
  return counts;
}

function formatShortDate(value) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC"
  }).format(new Date(value));
}

export default function AvailabilityDashboard() {
  const [month, setMonth] = useState(currentMonth);
  const [data, setData] = useState({ rooms: [], bookings: [] });
  const [propertyFilter, setPropertyFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAvailability = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await adminRequest(`/availability?month=${encodeURIComponent(month)}`));
    } catch (requestError) {
      setError(getAdminErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => { loadAvailability(); }, [loadAvailability]);

  const properties = useMemo(() => {
    const uniqueProperties = new Map();
    data.rooms.forEach((room) => uniqueProperties.set(room.hotelId, room.hotelName));
    return [...uniqueProperties].map(([id, name]) => ({ id, name }));
  }, [data.rooms]);

  const rooms = useMemo(() => data.rooms.filter((room) =>
    propertyFilter === "all" || room.hotelId === propertyFilter
  ), [data.rooms, propertyFilter]);
  const dayCounts = useMemo(
    () => getRoomDayCounts(data.bookings, month),
    [data.bookings, month]
  );
  const roomIds = useMemo(() => new Set(data.rooms.map((room) => room.roomId)), [data.rooms]);
  const unassignedBookings = useMemo(() => data.bookings.filter((booking) =>
    !booking.roomId || !roomIds.has(booking.roomId)
  ).filter((booking) => propertyFilter === "all" || booking.hotelId === propertyFilter), [
    data.bookings,
    propertyFilter,
    roomIds
  ]);
  const days = getMonthDays(month);

  return (
    <AdminPageShell
      active="availability"
      title="Availability calendar"
      description="See confirmed stays by room type and day. Guest requests do not block availability."
      actions={
        <div className="admin-calendar-controls">
          <button
            className="admin-secondary-button"
            type="button"
            onClick={() => setMonth((current) => shiftMonth(current, -1))}
            aria-label="Previous month"
          >←</button>
          <strong aria-live="polite">{monthLabel(month)}</strong>
          <button
            className="admin-secondary-button"
            type="button"
            onClick={() => setMonth((current) => shiftMonth(current, 1))}
            aria-label="Next month"
          >→</button>
          <button
            className="admin-secondary-button"
            type="button"
            onClick={() => setMonth(currentMonth())}
          >Today</button>
        </div>
      }
    >
      {error && <div className="admin-error" role="alert"><strong>{error}</strong><button type="button" onClick={loadAvailability}>Try again</button></div>}
      <section className="admin-inventory-panel">
        <div className="admin-panel-heading">
          <div><h2>Confirmed room stays</h2><p>Each confirmed request counts as one room unit; check-in is included and check-out is excluded.</p></div>
          <label className="admin-filter">
            <span className="visually-hidden">Filter by property</span>
            <select
              value={propertyFilter}
              onChange={(event) => setPropertyFilter(event.target.value)}
              aria-label="Filter by property"
            >
              <option value="all">All properties</option>
              {properties.map((property) => <option value={property.id} key={property.id}>{property.name}</option>)}
            </select>
          </label>
        </div>
        {loading ? <div className="admin-empty-state" role="status">Loading availability…</div> : error ? null : rooms.length ? (
          <div className="admin-table-wrap admin-calendar-table-wrap">
            <table className="admin-room-table admin-calendar-table">
              <thead>
                <tr>
                  <th className="admin-calendar-room-heading">ROOM TYPE / PROPERTY</th>
                  {Array.from({ length: days }, (_, index) => (
                    <th className="admin-calendar-day-heading" key={index + 1} scope="col">{index + 1}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rooms.map((room) => (
                  <tr key={room.roomId}>
                    <th className="admin-calendar-room" scope="row">
                      <strong>{room.name}</strong>
                      <span>{room.hotelName}</span>
                      <small>{room.roomCount} total units</small>
                    </th>
                    {Array.from({ length: days }, (_, index) => {
                      const day = String(index + 1).padStart(2, "0");
                      const date = `${month}-${day}`;
                      const count = dayCounts.get(`${room.roomId}:${date}`) || 0;
                      const full = count >= room.roomCount;
                      return (
                        <td
                          className={`admin-calendar-cell${count ? " has-booking" : ""}${full ? " is-full" : ""}`}
                          key={date}
                          title={count ? `${count} confirmed stay${count === 1 ? "" : "s"} · ${date}` : `No confirmed stays · ${date}`}
                          aria-label={`${date}: ${count} confirmed stays, ${Math.max(0, room.roomCount - count)} of ${room.roomCount} units unbooked`}
                        >{count || "·"}</td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="admin-empty-state"><span aria-hidden="true">▦</span><h3>No active rooms found</h3><p>Add or reactivate a room type to view its calendar.</p></div>
        )}
        {!loading && !error && (
          <div className="admin-calendar-legend" aria-label="Calendar legend">
            <span><i className="is-available" /> No confirmed stays</span>
            <span><i className="has-booking" /> Some confirmed units</span>
            <span><i className="is-full" /> At or above listed unit count</span>
          </div>
        )}
      </section>

      {!loading && !error && unassignedBookings.length > 0 && (
        <section className="admin-inventory-panel admin-calendar-unassigned">
          <div className="admin-panel-heading">
            <div><h2>Confirmed stays not assigned to an active room type</h2><p>These stay records are not included in room-level availability totals.</p></div>
            <span className="admin-result-count">{unassignedBookings.length} stays</span>
          </div>
          <div className="admin-calendar-unassigned-list">
            {unassignedBookings.map((booking) => (
              <article key={booking._id}>
                <strong>{booking.guestName}</strong>
                <span>{booking.hotelName} · {booking.roomName || booking.roomCategory}</span>
                <span>{formatShortDate(booking.checkIn)} – {formatShortDate(booking.checkOut)}</span>
                <span>Ref. {booking.reference}</span>
              </article>
            ))}
          </div>
        </section>
      )}
    </AdminPageShell>
  );
}
