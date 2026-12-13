"use client";

import React, { useCallback, useEffect, useState } from "react";

export interface LiveRoomItem {
  id: number | string;
  host_id: number | string;
  host_name?: string | null;
  host_email?: string | null;
  title: string;
  room_name: string;
  status: string;
  created_at: string;
  ended_at?: string | null;
}

interface LiveChatMessage {
  id: number | string;
  room_id: number | string;
  user_id: number | string;
  user_name?: string | null;
  user_email?: string | null;
  message: string;
  created_at: string;
}

interface LiveEventItem {
  id: number | string;
  room_id: number | string;
  user_id: number | string;
  user_name?: string | null;
  user_email?: string | null;
  event_type: string;
  gift_code?: string | null;
  gift_label?: string | null;
  points: number;
  creator_points: number;
  platform_points: number;
  created_at: string;
}

interface LiveStageProps {
  currentUserId?: number | string | null;
  onClose?: () => void;
}

const QUICK_GIFTS = [
  { code: "rose", label: "Mawar", points: 10 },
  { code: "spark", label: "Spark", points: 50 },
  { code: "crown", label: "Mahkota", points: 200 },
];

export default function LiveStage({ currentUserId, onClose }: LiveStageProps) {
  const [rooms, setRooms] = useState<LiveRoomItem[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<number | string | null>(
    null
  );
  const [newRoomTitle, setNewRoomTitle] = useState("");
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [endingRoom, setEndingRoom] = useState(false);

  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [events, setEvents] = useState<LiveEventItem[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [sendingGiftCode, setSendingGiftCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeRoom =
    rooms.find((r) => String(r.id) === String(selectedRoomId)) || null;

  const loadRooms = useCallback(async () => {
    try {
      const res = await fetch("/api/live/rooms?status=live", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal memuat room live.");
      }
      const list: LiveRoomItem[] = Array.isArray(data.rooms) ? data.rooms : [];
      setRooms(list);
      setSelectedRoomId((prev) => {
        if (prev && list.some((r) => String(r.id) === String(prev))) {
          return prev;
        }
        return list[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat room live.");
    }
  }, []);

  const loadRoomActivity = useCallback(async (roomId: number | string) => {
    try {
      const [chatRes, eventsRes] = await Promise.all([
        fetch(`/api/live/rooms/${roomId}/chat?limit=50`, { cache: "no-store" }),
        fetch(`/api/live/rooms/${roomId}/events?limit=30`, { cache: "no-store" }),
      ]);

      const chatData = await chatRes.json();
      const eventsData = await eventsRes.json();

      if (chatRes.ok && chatData.success && Array.isArray(chatData.messages)) {
        setMessages(chatData.messages);
      }
      if (
        eventsRes.ok &&
        eventsData.success &&
        Array.isArray(eventsData.events)
      ) {
        setEvents(eventsData.events);
      }
    } catch {
      // Abaikan error polling sesaat
    }
  }, []);

  useEffect(() => {
    loadRooms();
    const timer = setInterval(loadRooms, 6000);
    return () => clearInterval(timer);
  }, [loadRooms]);

  useEffect(() => {
    if (!selectedRoomId) {
      setMessages([]);
      setEvents([]);
      return;
    }
    loadRoomActivity(selectedRoomId);
    const timer = setInterval(() => {
      loadRoomActivity(selectedRoomId);
    }, 3000);
    return () => clearInterval(timer);
  }, [selectedRoomId, loadRoomActivity]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingRoom) return;

    setCreatingRoom(true);
    setError(null);
    try {
      const res = await fetch("/api/live/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newRoomTitle.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.room) {
        throw new Error(data.error || "Gagal memulai live room.");
      }

      setNewRoomTitle("");
      setRooms((prev) => [data.room, ...prev]);
      setSelectedRoomId(data.room.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memulai live room."
      );
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId || !chatInput.trim() || sendingChat) return;

    setSendingChat(true);
    setError(null);
    try {
      const res = await fetch(`/api/live/rooms/${selectedRoomId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: chatInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.message) {
        throw new Error(data.error || "Gagal mengirim chat.");
      }

      setMessages((prev) => [...prev, data.message]);
      setChatInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim chat.");
    } finally {
      setSendingChat(false);
    }
  };

  const handleSendGift = async (gift: {
    code: string;
    label: string;
    points: number;
  }) => {
    if (!selectedRoomId || sendingGiftCode) return;

    setSendingGiftCode(gift.code);
    setError(null);
    try {
      const creatorPoints = Math.round(gift.points * 0.8);
      const platformPoints = gift.points - creatorPoints;

      const res = await fetch(`/api/live/rooms/${selectedRoomId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventType: "gift",
          giftCode: gift.code,
          giftLabel: gift.label,
          points: gift.points,
          creatorPoints,
          platformPoints,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.event) {
        throw new Error(data.error || "Gagal mengirim gift.");
      }

      setEvents((prev) => [data.event, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim gift.");
    } finally {
      setSendingGiftCode(null);
    }
  };

  const handleEndRoom = async () => {
    if (!selectedRoomId || endingRoom) return;

    setEndingRoom(true);
    setError(null);
    try {
      const res = await fetch(`/api/live/rooms/${selectedRoomId}/end`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal mengakhiri live room.");
      }

      await loadRooms();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengakhiri live room."
      );
    } finally {
      setEndingRoom(false);
    }
  };

  const isHost =
    activeRoom &&
    currentUserId !== undefined &&
    currentUserId !== null &&
    String(activeRoom.host_id) === String(currentUserId);

  return (
    <div className="mx-auto flex h-[calc(100dvh-4rem)] w-full max-w-md flex-col overflow-hidden bg-neutral-950 text-white sm:rounded-2xl sm:border sm:border-neutral-800">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-neutral-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-500" />
          <h2 className="text-sm font-bold">BLIN9 Live</h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-xs text-neutral-400 hover:bg-neutral-800 hover:text-white"
          >
            Kembali ke Feed
          </button>
        )}
      </div>

      {/* Start New Room Form */}
      <form
        onSubmit={handleCreateRoom}
        className="flex items-center gap-2 border-b border-neutral-800 bg-neutral-900/60 px-4 py-2.5"
      >
        <input
          type="text"
          value={newRoomTitle}
          onChange={(e) => setNewRoomTitle(e.target.value)}
          placeholder="Judul live room baru..."
          className="flex-1 rounded-full bg-neutral-800 px-3.5 py-1.5 text-xs text-white placeholder-neutral-400 outline-none focus:ring-1 focus:ring-rose-500"
        />
        <button
          type="submit"
          disabled={creatingRoom}
          className="rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
        >
          {creatingRoom ? "Mulai..." : "Go Live"}
        </button>
      </form>

      {/* Active Rooms Selector */}
      <div className="flex gap-2 overflow-x-auto border-b border-neutral-800 px-4 py-2">
        {rooms.length === 0 ? (
          <span className="text-xs text-neutral-400">
            Belum ada room yang sedang live.
          </span>
        ) : (
          rooms.map((room) => {
            const active = String(room.id) === String(selectedRoomId);
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => setSelectedRoomId(room.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                  active
                    ? "bg-white text-neutral-950"
                    : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
                }`}
              >
                {room.title}
              </button>
            );
          })
        )}
      </div>

      {error && (
        <p className="bg-rose-950/70 px-4 py-2 text-xs text-rose-300">{error}</p>
      )}

      {/* Selected Room Stage */}
      {activeRoom ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-neutral-800/80 bg-gradient-to-r from-rose-950/50 via-neutral-900 to-neutral-900 px-4 py-3">
            <div>
              <p className="text-sm font-bold">{activeRoom.title}</p>
              <p className="text-[11px] text-neutral-400">
                Host:{" "}
                {activeRoom.host_name ||
                  activeRoom.host_email ||
                  `User #${activeRoom.host_id}`}{" "}
                • Room: {activeRoom.room_name}
              </p>
            </div>
            {isHost && activeRoom.status === "live" && (
              <button
                type="button"
                onClick={handleEndRoom}
                disabled={endingRoom}
                className="rounded-full bg-neutral-800 px-3 py-1 text-xs font-semibold text-rose-300 hover:bg-neutral-700 disabled:opacity-40"
              >
                {endingRoom ? "Menutup..." : "End Live"}
              </button>
            )}
          </div>

          {/* Events / Gifts Strip */}
          {events.length > 0 && (
            <div className="flex gap-2 overflow-x-auto border-b border-neutral-800/80 bg-neutral-900/40 px-4 py-2">
              {events.slice(0, 6).map((ev) => (
                <div
                  key={ev.id}
                  className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] text-amber-200"
                >
                  <span className="font-semibold">
                    {ev.user_name || ev.user_email || `User #${ev.user_id}`}
                  </span>{" "}
                  mengirim {ev.gift_label || ev.event_type} (+{ev.points} pts)
                </div>
              ))}
            </div>
          )}

          {/* Chat Feed */}
          <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
            {messages.length === 0 ? (
              <p className="py-8 text-center text-xs text-neutral-500">
                Belum ada pesan di room ini. Sapa host terlebih dahulu!
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-xl bg-neutral-900/90 px-3 py-2 text-xs"
                >
                  <span className="mr-1.5 font-semibold text-rose-300">
                    {msg.user_name || msg.user_email || `User #${msg.user_id}`}:
                  </span>
                  <span className="text-neutral-200">{msg.message}</span>
                </div>
              ))
            )}
          </div>

          {/* Quick Gifts */}
          <div className="flex items-center gap-2 border-t border-neutral-800/80 bg-neutral-900/60 px-4 py-2">
            {QUICK_GIFTS.map((gift) => (
              <button
                key={gift.code}
                type="button"
                disabled={sendingGiftCode !== null}
                onClick={() => handleSendGift(gift)}
                className="rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
              >
                {sendingGiftCode === gift.code
                  ? "Mengirim..."
                  : `${gift.label} (${gift.points})`}
              </button>
            ))}
          </div>

          {/* Chat Input */}
          <form
            onSubmit={handleSendChat}
            className="flex items-center gap-2 border-t border-neutral-800 p-3"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ketik pesan live chat..."
              className="flex-1 rounded-full bg-neutral-800 px-4 py-2 text-xs text-white placeholder-neutral-400 outline-none focus:ring-1 focus:ring-white/40"
            />
            <button
              type="submit"
              disabled={sendingChat || !chatInput.trim()}
              className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-neutral-950 disabled:opacity-40"
            >
              {sendingChat ? "..." : "Kirim"}
            </button>
          </form>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-neutral-400">
          Pilih room live di atas atau klik &ldquo;Go Live&rdquo; untuk memulai siaran.
        </div>
      )}
    </div>
  );
}
