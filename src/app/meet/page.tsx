"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Person = {
  user_id: number;
  display_name: string;
  is_host: boolean;
};

type Signal = {
  id: number;
  from_user_id: number;
  signal_type: "offer" | "answer" | "ice";
  payload: RTCSessionDescriptionInit | RTCIceCandidateInit;
};

type Room = {
  id: string;
  title: string;
  joinCode?: string;
  hostId: number;
};

type MeetMessage = {
  id: number;
  user_id: number;
  display_name: string;
  message_text: string;
  created_at: string;
};

export default function MeetPage() {
  const [name, setName] = useState("");
  const [title, setTitle] = useState("BLINK Meeting");
  const [code, setCode] = useState("");
  const [room, setRoom] = useState<Room | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [me, setMe] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [turnConfigured, setTurnConfigured] = useState(false);
  const [messages, setMessages] = useState<MeetMessage[]>([]);
  const [messageDraft, setMessageDraft] = useState("");
  const [messageBusy, setMessageBusy] = useState(false);
  const [targetLanguage, setTargetLanguage] = useState("Indonesian");
  const [translations, setTranslations] = useState<Record<number, string>>({});
  const [translatingId, setTranslatingId] = useState<number | null>(null);

  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const screenStream = useRef<MediaStream | null>(null);
  const pcs = useRef(new Map<number, RTCPeerConnection>());
  const els = useRef(new Map<number, HTMLVideoElement>());
  const remoteStreams = useRef(new Map<number, MediaStream>());
  const pendingIce = useRef(new Map<number, RTCIceCandidateInit[]>());
  const after = useRef(0);
  const afterMessageId = useRef(0);
  const polling = useRef(false);
  const iceServers = useRef<RTCIceServer[]>([{ urls: "stun:stun.l.google.com:19302" }]);

  const api = useCallback(async (body: Record<string, unknown>) => {
    const response = await fetch("/api/meet", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Meet request failed.");
    return data;
  }, []);

  const signal = useCallback(async (to: number, type: string, payload: unknown) => {
    if (room) {
      await api({
        action: "signal",
        meetingId: room.id,
        toUserId: to,
        signalType: type,
        payload,
      });
    }
  }, [api, room]);

  const makePeer = useCallback((id: number) => {
    const existing = pcs.current.get(id);
    if (existing || !stream.current) return existing || null;

    const pc = new RTCPeerConnection({
      iceServers: iceServers.current,
    });

    stream.current.getTracks().forEach((track) => {
      pc.addTrack(track, stream.current as MediaStream);
    });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void signal(id, "ice", event.candidate.toJSON()).catch(() => undefined);
      }
    };

    pc.ontrack = (event) => {
      const remote = event.streams[0] || new MediaStream([event.track]);
      remoteStreams.current.set(id, remote);
      const element = els.current.get(id);
      if (element) element.srcObject = remote;
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") {
        setNotice("A participant connection failed. Check network permissions and try rejoining.");
      }
    };

    pcs.current.set(id, pc);
    return pc;
  }, [signal]);

  const stopLocalMedia = useCallback(() => {
    screenStream.current?.getTracks().forEach((track) => track.stop());
    screenStream.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    pcs.current.forEach((pc) => pc.close());
    pcs.current.clear();
    remoteStreams.current.clear();
    pendingIce.current.clear();
    els.current.clear();
    if (video.current) video.current.srcObject = null;
    setSharing(false);
    setMicOn(true);
    setCameraOn(true);
  }, []);

  async function enter(mode: "create" | "join") {
    if (!name.trim()) {
      setNotice("Enter your display name first.");
      return;
    }

    setBusy(true);
    setNotice("");

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera and microphone access requires a secure HTTPS connection and a supported browser.");
      }

      let local: MediaStream;
      let audioOnly = false;
      try {
        local = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { facingMode: "user" },
        });
      } catch (mediaError) {
        // Keep the meeting usable when a camera is unavailable or permission is denied.
        try {
          local = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          audioOnly = true;
        } catch {
          throw mediaError;
        }
      }
      stream.current = local;
      setCameraOn(local.getVideoTracks().length > 0);
      if (video.current) video.current.srcObject = local;

      const data =
        mode === "create"
          ? await api({ action: "create", title, displayName: name.trim() })
          : await api({ action: "join", joinCode: code.trim().toUpperCase(), displayName: name.trim() });

      // Fetch short-lived, participant-scoped ICE credentials before creating peer connections.
      iceServers.current = [{ urls: "stun:stun.l.google.com:19302" }];
      setTurnConfigured(false);
      try {
        const iceResponse = await fetch(
          "/api/meet/ice?meetingId=" + encodeURIComponent(data.meeting.id),
          { credentials: "same-origin", cache: "no-store" },
        );
        if (iceResponse.ok) {
          const iceData = await iceResponse.json();
          if (Array.isArray(iceData.iceServers) && iceData.iceServers.length) {
            iceServers.current = iceData.iceServers;
            setTurnConfigured(Boolean(iceData.turnConfigured));
          }
        }
      } catch {
        // STUN remains available if the optional TURN service is not configured.
      }

      setMessages([]);
      setTranslations({});
      afterMessageId.current = 0;
      setRoom(data.meeting);
      setMe(mode === "create" ? Number(data.meeting.hostId) : Number(data.participant.userId));
      setNotice(audioOnly
        ? "You joined with microphone audio. Camera access was unavailable; you can continue audio-only."
        : "You joined the meeting. Network relay readiness is shown in the meeting room. Share the meeting code with invited participants.");
    } catch (error) {
      stopLocalMedia();
      setNotice(error instanceof Error ? error.message : "Unable to start BLINK Meet.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!room) return;

    const roomId = room.id;
    let active = true;

    async function poll() {
      if (polling.current) return;
      polling.current = true;

      try {
        const response = await fetch(
          `/api/meet?id=${encodeURIComponent(roomId)}&after=${after.current}&afterMessageId=${afterMessageId.current}`,
          { cache: "no-store", credentials: "same-origin" },
        );
        if (response.status === 410) {
          if (active) {
            setNotice("This meeting has ended or your access is no longer active.");
            setRoom(null);
            setPeople([]);
            setMe(0);
            after.current = 0;
            stopLocalMedia();
          }
          return;
        }
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Meet connection interrupted.");
        if (!active) return;

        const participants = (data.participants || []) as Person[];
        setPeople(participants);
        after.current = data.nextAfter || after.current;
        const incomingMessages = (data.messages || []) as MeetMessage[];
        if (incomingMessages.length) {
          setMessages((current) => [...current, ...incomingMessages].slice(-200));
          afterMessageId.current = Number(data.nextMessageAfter) || afterMessageId.current;
        }

        for (const item of (data.signals || []) as Signal[]) {
          const senderId = Number(item.from_user_id);
          const pc = makePeer(senderId);
          if (!pc) continue;

          if (item.signal_type === "offer") {
            await pc.setRemoteDescription(item.payload as RTCSessionDescriptionInit);
            const queued = pendingIce.current.get(senderId) || [];
            for (const candidate of queued) await pc.addIceCandidate(candidate).catch(() => undefined);
            pendingIce.current.delete(senderId);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await signal(senderId, "answer", answer);
          } else if (item.signal_type === "answer" && pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription(item.payload as RTCSessionDescriptionInit);
            const queued = pendingIce.current.get(senderId) || [];
            for (const candidate of queued) await pc.addIceCandidate(candidate).catch(() => undefined);
            pendingIce.current.delete(senderId);
          } else if (item.signal_type === "ice") {
            const candidate = item.payload as RTCIceCandidateInit;
            if (pc.remoteDescription) {
              await pc.addIceCandidate(candidate).catch(() => undefined);
            } else {
              pendingIce.current.set(senderId, [
                ...(pendingIce.current.get(senderId) || []),
                candidate,
              ]);
            }
          }
        }

        for (const person of participants) {
          const participantId = Number(person.user_id);
          if (participantId === me || pcs.current.has(participantId)) continue;
          const pc = makePeer(participantId);
          if (pc && me > 0 && me < participantId) {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await signal(participantId, "offer", offer);
          }
        }
      } catch (error) {
        if (active) setNotice(error instanceof Error ? error.message : "Meet connection interrupted.");
      } finally {
        polling.current = false;
      }
    }

    const timer = window.setInterval(() => void poll(), 1000);
    void poll();

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [room, me, makePeer, signal, stopLocalMedia]);

  useEffect(() => {
    return () => {
      const currentRoom = room;
      if (currentRoom) {
        void fetch("/api/meet", {
          method: "POST",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "leave", meetingId: currentRoom.id }),
        }).catch(() => undefined);
      }
      stopLocalMedia();
    };
  }, [room, stopLocalMedia]);

  function toggleMic() {
    const next = !micOn;
    stream.current?.getAudioTracks().forEach((track) => (track.enabled = next));
    setMicOn(next);
  }

  function toggleCamera() {
    const next = !cameraOn;
    stream.current?.getVideoTracks().forEach((track) => (track.enabled = next));
    setCameraOn(next);
  }

  async function toggleScreenShare() {
    if (sharing) {
      const cameraTrack = stream.current?.getVideoTracks()[0];
      if (cameraTrack) {
        for (const pc of pcs.current.values()) {
          const sender = pc.getSenders().find((item) => item.track?.kind === "video");
          if (sender) await sender.replaceTrack(cameraTrack);
        }
        if (video.current) video.current.srcObject = stream.current;
      }
      screenStream.current?.getTracks().forEach((track) => track.stop());
      screenStream.current = null;
      setSharing(false);
      return;
    }

    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw new Error("Screen sharing is not supported by this browser.");
      }
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = display.getVideoTracks()[0];
      if (!track) throw new Error("No screen was selected.");
      screenStream.current = display;
      if (video.current) video.current.srcObject = display;

      for (const pc of pcs.current.values()) {
        const sender = pc.getSenders().find((item) => item.track?.kind === "video");
        if (sender) await sender.replaceTrack(track);
      }

      track.onended = () => {
        void toggleScreenShare();
      };
      setSharing(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to share your screen.");
    }
  }

  async function exit(end: boolean) {
    const currentRoom = room;
    if (currentRoom) {
      try {
        await api({ action: end ? "end" : "leave", meetingId: currentRoom.id });
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Unable to leave meeting.");
      }
    }
    stopLocalMedia();
    setRoom(null);
    setPeople([]);
    setMessages([]);
    setTranslations({});
    setMe(0);
    after.current = 0;
    afterMessageId.current = 0;
  }

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room || !messageDraft.trim() || messageBusy) return;
    setMessageBusy(true);
    try {
      const data = await api({ action: "sendMessage", meetingId: room.id, message: messageDraft.trim() });
      const sent = data.message as MeetMessage;
      setMessages((current) => [...current, sent].slice(-200));
      afterMessageId.current = Math.max(afterMessageId.current, Number(sent.id) || 0);
      setMessageDraft("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to send meeting message.");
    } finally {
      setMessageBusy(false);
    }
  }

  async function translateMessage(message: MeetMessage) {
    setTranslatingId(message.id);
    try {
      const response = await fetch("/api/ai/translate", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: message.message_text,
          sourceLanguage: "Auto-detect",
          targetLanguage,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Translation failed.");
      setTranslations((current) => ({ ...current, [message.id]: data.translation || "" }));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Translation is temporarily unavailable.");
    } finally {
      setTranslatingId(null);
    }
  }

  async function copyCode() {
    if (!room?.joinCode) {
      setNotice("Only the host can currently see the meeting code. Ask the host to share it.");
      return;
    }
    try {
      await navigator.clipboard.writeText(room.joinCode);
      setNotice("Meeting code copied.");
    } catch {
      setNotice("Clipboard access is unavailable. Copy the code manually.");
    }
  }

  return (
    <main className="module-page">
      <header className="module-page-header">
        <a href="/dashboard">← Workspace</a>
        <span>REAL-TIME VIDEO MEETINGS</span>
        <h1>BLINK Meet<span>.</span></h1>
        <p>Private browser-based meetings for up to 10 participants, including the host.</p>
      </header>

      {!room ? (
        <section className="module-panel meet-entry">
          <h2>Create a meeting</h2>
          <p>Start a room and invite participants with its meeting code.</p>
          <form onSubmit={(event) => { event.preventDefault(); void enter("create"); }}>
            <input required maxLength={80} placeholder="Your display name" value={name} onChange={(event) => setName(event.target.value)} />
            <input maxLength={120} placeholder="Meeting title" value={title} onChange={(event) => setTitle(event.target.value)} />
            <button disabled={busy}>{busy ? "Connecting…" : "Create & join"}</button>
          </form>

          <div className="meet-divider"><span>OR JOIN AN EXISTING ROOM</span></div>
          <form onSubmit={(event) => { event.preventDefault(); void enter("join"); }}>
            <input required maxLength={80} placeholder="Your display name" value={name} onChange={(event) => setName(event.target.value)} />
            <input required maxLength={10} placeholder="10-character meeting code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
            <button disabled={busy}>{busy ? "Connecting…" : "Join meeting"}</button>
          </form>
          <p className="meet-privacy-note">Your browser will ask for camera and microphone permission before you enter.</p>
        </section>
      ) : (
        <section className="module-panel meet-room">
          <div className="meet-toolbar">
            <div>
              <p className="meet-live-label"><span /> LIVE ROOM</p>
              <h2>{room.title}</h2>
              <p>{people.length}/10 participants</p>
              <p className="text-xs text-slate-500">Network relay: {turnConfigured ? "TURN configured" : "STUN fallback only"}</p>
            </div>
            <div className="meet-code">
              <span>MEETING CODE</span>
              <strong>{room.joinCode || "HOST INVITE CODE"}</strong>
              <button type="button" onClick={() => void copyCode()}>Copy code</button>
            </div>
          </div>

          <div className="meet-grid">
            <div className="meet-tile">
              <video ref={video} autoPlay muted playsInline />
              <span>You{sharing ? " · Sharing screen" : ""}</span>
            </div>
            {people.filter((person) => Number(person.user_id) !== me).map((person) => (
              <div className="meet-tile" key={person.user_id}>
                <video
                  autoPlay
                  playsInline
                  ref={(element) => {
                    if (element) {
                      els.current.set(Number(person.user_id), element);
                      const remote = remoteStreams.current.get(Number(person.user_id));
                      if (remote) element.srcObject = remote;
                    } else {
                      els.current.delete(Number(person.user_id));
                    }
                  }}
                />
                <span>{person.display_name}{person.is_host ? " · Host" : ""}</span>
              </div>
            ))}
          </div>

          <div className="meet-controls">
            <button type="button" className={!micOn ? "is-off" : ""} onClick={toggleMic}>{micOn ? "Microphone on" : "Microphone off"}</button>
            <button type="button" disabled={!stream.current?.getVideoTracks().length} title={!stream.current?.getVideoTracks().length ? "No camera track is available in this session." : undefined} className={!cameraOn ? "is-off" : ""} onClick={toggleCamera}>{cameraOn ? "Camera on" : "Camera off"}</button>
            <button type="button" className={sharing ? "is-active" : ""} onClick={() => void toggleScreenShare()}>{sharing ? "Stop sharing" : "Share screen"}</button>
            <button type="button" className="meet-leave" onClick={() => void exit(me === room.hostId)}>{me === room.hostId ? "End meeting" : "Leave meeting"}</button>
          </div>

          <section className="meet-chat" aria-label="Meeting text chat">
            <div className="meet-chat-heading">
              <div>
                <h3>Meeting messages</h3>
                <p>Text messages are shared with everyone in this room.</p>
              </div>
              <label>
                <span>Translate to</span>
                <select value={targetLanguage} onChange={(event) => setTargetLanguage(event.target.value)}>
                  {["Indonesian", "English", "Chinese (Simplified)", "Japanese", "Korean", "Spanish", "French", "Arabic"].map((language) => (
                    <option key={language} value={language}>{language}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="meet-chat-list" aria-live="polite">
              {messages.length === 0 ? (
                <p className="meet-chat-empty">No messages yet. Send the first message to the room.</p>
              ) : messages.map((message) => (
                <article className="meet-chat-message" key={message.id}>
                  <div className="meet-chat-message-top">
                    <strong>{message.display_name}{Number(message.user_id) === me ? " · You" : ""}</strong>
                    <time>{new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
                  </div>
                  <p>{message.message_text}</p>
                  {translations[message.id] ? (
                    <p className="meet-chat-translation"><span>Translation · {targetLanguage}:</span> {translations[message.id]}</p>
                  ) : (
                    <button type="button" className="meet-translate-button" disabled={translatingId === message.id} onClick={() => void translateMessage(message)}>
                      {translatingId === message.id ? "Translating…" : "Translate message"}
                    </button>
                  )}
                </article>
              ))}
            </div>
            <form className="meet-chat-form" onSubmit={(event) => void sendMessage(event)}>
              <input value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} maxLength={2000} placeholder="Write a message to everyone…" aria-label="Meeting message" />
              <button type="submit" disabled={messageBusy || !messageDraft.trim()}>{messageBusy ? "Sending…" : "Send"}</button>
            </form>
            <p className="meet-chat-footnote">Translations are generated on request and shown only to you. Your original message remains unchanged.</p>
          </section>
        </section>
      )}

      {notice && <p className="meet-notice" role="status">{notice}</p>}

      <style jsx>{`
        .meet-entry { max-width: 620px; margin: 0 auto; }
        .meet-entry > p { color: #8fa0b7; font-size: 13px; margin: 8px 0 18px; }
        .meet-entry form { display: grid; gap: 12px; }
        .meet-entry input { width: 100%; min-width: 0; border: 1px solid rgba(255,255,255,.12); border-radius: 12px; background: #091525; color: white; padding: 13px 14px; outline: none; }
        .meet-entry input:focus { border-color: #4f8cff; }
        .meet-entry form button, .meet-controls button, .meet-code button { border: 1px solid rgba(79,140,255,.3); border-radius: 12px; background: rgba(79,140,255,.13); color: #dceaff; padding: 12px 15px; font-size: 13px; font-weight: 700; }
        .meet-entry form button:disabled { opacity: .55; }
        .meet-divider { display: flex; align-items: center; gap: 12px; margin: 24px 0; color: #71829a; font-size: 10px; letter-spacing: .16em; }
        .meet-divider:before, .meet-divider:after { content: ""; height: 1px; flex: 1; background: rgba(255,255,255,.1); }
        .meet-privacy-note { margin-top: 16px !important; font-size: 11px !important; }
        .meet-toolbar { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
        .meet-toolbar h2 { margin: 5px 0; font-size: 22px; font-weight: 800; color: white; }
        .meet-toolbar p { color: #91a1b8; font-size: 12px; }
        .meet-live-label { display: flex; align-items: center; gap: 7px; color: #7daeff !important; font-size: 10px !important; letter-spacing: .15em; font-weight: 800; }
        .meet-live-label span { width: 7px; height: 7px; border-radius: 50%; background: #20d6ad; box-shadow: 0 0 12px #20d6ad; }
        .meet-code { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; border: 1px solid rgba(255,255,255,.1); border-radius: 12px; padding: 10px 12px; }
        .meet-code span { color: #73849d; font-size: 9px; letter-spacing: .12em; }
        .meet-code strong { color: white; font-size: 14px; letter-spacing: .12em; }
        .meet-code button { padding: 7px 10px; font-size: 11px; }
        .meet-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,260px),1fr)); gap: 12px; margin-top: 22px; }
        .meet-tile { position: relative; aspect-ratio: 16/9; min-width: 0; overflow: hidden; border: 1px solid rgba(255,255,255,.1); border-radius: 15px; background: #020812; }
        .meet-tile video { width: 100%; height: 100%; object-fit: cover; }
        .meet-tile > span { position: absolute; bottom: 9px; left: 9px; max-width: calc(100% - 18px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border: 1px solid rgba(255,255,255,.12); border-radius: 7px; background: rgba(7,17,31,.88); color: white; padding: 5px 8px; font-size: 11px; }
        .meet-controls { display: flex; flex-wrap: wrap; justify-content: center; gap: 9px; margin-top: 20px; }
        .meet-controls button { min-height: 42px; }
        .meet-controls .is-off { border-color: rgba(248,113,113,.35); background: rgba(248,113,113,.12); color: #fecaca; }
        .meet-controls .is-active { border-color: rgba(32,214,173,.35); background: rgba(32,214,173,.12); color: #9ff3df; }
        .meet-controls .meet-leave { border-color: rgba(248,113,113,.4); background: #7f1d1d; color: white; }
        .meet-chat { margin-top: 24px; border: 1px solid rgba(255,255,255,.1); border-radius: 16px; padding: 16px; background: rgba(2,8,18,.45); }
        .meet-chat-heading, .meet-chat-message-top, .meet-chat-form { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
        .meet-chat-heading h3 { color: white; font-size: 16px; font-weight: 800; }
        .meet-chat-heading p, .meet-chat-footnote { color: #8192aa; font-size: 11px; margin-top: 4px; }
        .meet-chat-heading label { display: grid; gap: 4px; color: #8192aa; font-size: 10px; }
        .meet-chat-heading select, .meet-chat-form input { min-width: 0; border: 1px solid rgba(255,255,255,.12); border-radius: 10px; background: #091525; color: white; padding: 9px 11px; }
        .meet-chat-list { display: grid; gap: 9px; max-height: 300px; overflow: auto; margin: 14px 0; }
        .meet-chat-empty { color: #8192aa; text-align: center; padding: 22px 8px; font-size: 12px; }
        .meet-chat-message { border: 1px solid rgba(255,255,255,.08); border-radius: 11px; background: rgba(255,255,255,.025); padding: 10px 12px; }
        .meet-chat-message-top strong { color: #dceaff; font-size: 11px; }
        .meet-chat-message-top time { color: #71829a; font-size: 10px; }
        .meet-chat-message > p { color: #f1f5f9; font-size: 13px; white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 6px; }
        .meet-chat-message > .meet-chat-translation { color: #a8d9d0; border-left: 2px solid #20d6ad; padding-left: 9px; }
        .meet-chat-translation span { color: #7edac5; font-size: 10px; font-weight: 700; }
        .meet-translate-button { color: #91b9ff; font-size: 10px; margin-top: 7px; text-decoration: underline; }
        .meet-chat-form input { flex: 1; }
        .meet-chat-form button { border: 1px solid rgba(79,140,255,.3); border-radius: 10px; background: rgba(79,140,255,.16); color: #dceaff; padding: 9px 15px; font-size: 12px; font-weight: 700; }
        .meet-chat-form button:disabled { opacity: .5; }
        .meet-chat-footnote { margin-top: 8px; }
        .meet-notice { max-width: 900px; margin: 16px auto 0; border: 1px solid rgba(79,140,255,.2); border-radius: 12px; background: rgba(79,140,255,.08); padding: 12px 14px; color: #bfd5ff; font-size: 13px; }
        @media(max-width:640px) { .meet-code { width: 100%; } .meet-code strong { flex: 1; } .meet-controls { display: grid; grid-template-columns: 1fr 1fr; } .meet-controls button { padding: 11px 8px; font-size: 11px; } }
      `}</style>
    </main>
  );
}
