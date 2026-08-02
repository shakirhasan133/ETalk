'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  PhoneOff,
  Share2,
  Crown,
  Volume2,
  Shield,
  AlertTriangle,
  Check,
  RefreshCw,
  Info,
  UserX,
  VolumeX,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Room, RoomMember } from '../types';
import { useSocket } from '../hooks/useSocket';
import { useWebRTC } from '../hooks/useWebRTC';
import { useAudioLevel } from '../hooks/useAudioLevel';
import { createInvite } from '../lib/api';

interface VoiceRoomProps {
  room: Room;
  userId: string;
  displayName: string;
  onLeave: () => void;
}

export function VoiceRoom({ room, userId, displayName, onLeave }: VoiceRoomProps) {
  const { socket, isConnected } = useSocket();
  const [notification, setNotification] = useState<string | null>(null);

  const handleKicked = useCallback((reason: string) => {
    alert(reason);
    onLeave();
  }, [onLeave]);

  const handleForceMuted = useCallback((reason: string) => {
    setNotification(reason);
    setTimeout(() => setNotification(null), 4000);
  }, []);

  const handleRoomEnded = useCallback((reason: string) => {
    alert(reason);
    onLeave();
  }, [onLeave]);

  const {
    localStream,
    remoteStreams,
    isMuted,
    toggleMute,
    micPermissionDenied,
    noMicHardware,
    isInsecureOrigin,
    requestMicPermission,
  } = useWebRTC(socket, room.roomId, userId, displayName, handleKicked, handleForceMuted, handleRoomEnded);

  const [members, setMembers] = useState<RoomMember[]>(room.members || []);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const isHost = room.hostUserId === userId;

  // Active speaker detection for self
  const { isTalking: isSelfTalking } = useAudioLevel(localStream, isMuted);

  // Synchronize room updates from Socket.io
  useEffect(() => {
    if (!socket) return;

    const handleRoomUpdated = (data: { roomId: string; members: RoomMember[] }) => {
      if (data.roomId === room.roomId) {
        setMembers(data.members);
      }
    };

    const handleMuteChanged = (data: { userId: string; isMuted: boolean }) => {
      setMembers((prev) =>
        prev.map((m) => (m.userId === data.userId ? { ...m, isMuted: data.isMuted } : m))
      );
    };

    socket.on('server:room-updated', handleRoomUpdated);
    socket.on('server:participant-mute-changed', handleMuteChanged);

    return () => {
      socket.off('server:room-updated', handleRoomUpdated);
      socket.off('server:participant-mute-changed', handleMuteChanged);
    };
  }, [socket, room.roomId]);

  // Host Action: Kick user
  const handleKickUser = (targetMember: RoomMember) => {
    if (!socket || !isHost) return;
    if (confirm(`Are you sure you want to kick ${targetMember.displayName} from the room?`)) {
      socket.emit('client:kick-user', {
        roomId: room.roomId,
        hostUserId: userId,
        targetUserId: targetMember.userId,
      });
    }
  };

  // Host Action: Mute specific user
  const handleMuteUser = (targetMember: RoomMember) => {
    if (!socket || !isHost) return;
    socket.emit('client:mute-user', {
      roomId: room.roomId,
      hostUserId: userId,
      targetUserId: targetMember.userId,
    });
  };

  // Host Action: Mute all participants
  const handleMuteAll = () => {
    if (!socket || !isHost) return;
    if (confirm('Mute all non-host participants in this room?')) {
      socket.emit('client:mute-all', {
        roomId: room.roomId,
        hostUserId: userId,
      });
      setNotification('All participants have been muted.');
      setTimeout(() => setNotification(null), 3000);
    }
  };

  // Host Action: Kick all non-hosts
  const handleKickAll = () => {
    if (!socket || !isHost) return;
    if (confirm('Are you sure you want to kick all participants from this room?')) {
      socket.emit('client:kick-all', {
        roomId: room.roomId,
        hostUserId: userId,
      });
      setNotification('All participants have been kicked.');
      setTimeout(() => setNotification(null), 3000);
    }
  };

  // Host Action: Delete / Close Room
  const handleDeleteRoom = () => {
    if (!socket || !isHost) return;
    if (confirm('Are you sure you want to close and delete this room? Everyone will be disconnected.')) {
      socket.emit('client:delete-room', {
        roomId: room.roomId,
        hostUserId: userId,
      });
      onLeave();
    }
  };

  // Generate shareable invite link
  const handleShareInvite = async () => {
    try {
      await createInvite(room.roomId);
      const fullUrl = `${window.location.origin}/rooms/${room.roomId}`;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 3000);
    } catch (err) {
      console.error('Failed to create invite:', err);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] max-w-7xl mx-auto px-4 py-6">
      {/* Invisible HTML Audio elements for remote peer audio streams */}
      {Array.from(remoteStreams.entries()).map(([targetSocketId, { stream }]) => (
        <AudioPeer key={targetSocketId} stream={stream} />
      ))}

      {/* Notification Toast */}
      {notification && (
        <div className="mb-4 p-3 px-4 rounded-xl bg-cyan-950/90 border border-cyan-500/40 text-cyan-200 text-xs sm:text-sm flex items-center gap-2 shadow-lg animate-fadeIn">
          <Sparkles className="h-4 w-4 text-cyan-400 shrink-0" />
          <span>{notification}</span>
        </div>
      )}

      {/* Insecure LAN Origin Warning Banner */}
      {isInsecureOrigin && (
        <div className="mb-4 p-4 rounded-xl bg-slate-900 border border-cyan-500/30 text-slate-300 text-xs sm:text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-start gap-2.5">
            <Info className="h-5 w-5 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-white block mb-0.5">Accessing via LAN IP ({typeof window !== 'undefined' ? window.location.hostname : ''})</span>
              <span>Modern browsers require HTTPS or <strong className="text-white">http://localhost:3000</strong> to grant physical microphone access.</span>
            </div>
          </div>
          <a
            href={`http://localhost:3000/rooms/${room.roomId}`}
            className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs transition shrink-0"
          >
            Open on Localhost
          </a>
        </div>
      )}

      {/* Mic Hardware / Permission Alert Banner */}
      {!isInsecureOrigin && (micPermissionDenied || noMicHardware) && (
        <div className="mb-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
            <span>
              {noMicHardware
                ? 'No physical microphone detected. Silent audio mode active (you can still listen to others).'
                : 'Microphone permission needed to speak.'}
            </span>
          </div>
          <button
            onClick={requestMicPermission}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/30 text-xs font-bold transition shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Enable Microphone
          </button>
        </div>
      )}

      {/* Header Info */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black text-white tracking-tight">{room.title}</h1>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              {room.language}
            </span>
          </div>
          {room.description && <p className="text-xs text-slate-400 mt-1">{room.description}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Host Exclusive Actions */}
          {isHost && (
            <>
              <button
                onClick={handleMuteAll}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/20 text-xs font-semibold text-amber-300 transition shadow-sm"
                title="Mute all non-host participants"
              >
                <VolumeX className="h-4 w-4 text-amber-400" /> Mute All
              </button>

              <button
                onClick={handleKickAll}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20 text-xs font-semibold text-rose-300 transition shadow-sm"
                title="Kick all non-host participants"
              >
                <UserX className="h-4 w-4 text-rose-400" /> Kick All
              </button>

              <button
                onClick={handleDeleteRoom}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition shadow-md"
                title="End & Delete Room"
              >
                <Trash2 className="h-4 w-4" /> End Room
              </button>
            </>
          )}

          <button
            onClick={handleShareInvite}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-cyan-500 text-xs font-semibold text-slate-300 hover:text-white transition shadow-sm"
          >
            {copiedInvite ? <Check className="h-4 w-4 text-emerald-400" /> : <Share2 className="h-4 w-4 text-cyan-400" />}
            {copiedInvite ? 'Link Copied!' : 'Share Room'}
          </button>

          {!isHost && (
            <button
              onClick={onLeave}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600 border border-rose-500/30 text-rose-300 hover:text-white text-xs font-bold transition shadow-md"
            >
              <PhoneOff className="h-4 w-4" /> Leave Room
            </button>
          )}
        </div>
      </div>

      {/* Participant Grid (Discord-Inspired Cards with Talking Animation) */}
      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 overflow-y-auto pb-24">
        {/* Render Self */}
        <SelfParticipantCard
          displayName={`${displayName} (You)`}
          isHost={room.hostUserId === userId}
          isMuted={isMuted}
          isTalking={isSelfTalking}
          stream={localStream}
        />

        {/* Render Other Joined Members */}
        {members
          .filter((m) => m.userId !== userId)
          .map((member) => {
            // Find remote stream for member matching socketId or userId
            const remoteEntry = Array.from(remoteStreams.entries()).find(
              ([sId, rData]) => rData.userId === member.userId || sId === member.socketId
            );
            const remoteStream = remoteEntry ? remoteEntry[1].stream : null;

            return (
              <RemoteParticipantCard
                key={member.userId}
                member={member}
                isHostOwner={isHost}
                isMuted={member.isMuted}
                stream={remoteStream}
                onKick={() => handleKickUser(member)}
                onMute={() => handleMuteUser(member)}
              />
            );
          })}

        {/* Render Empty Seats up to 7 */}
        {Array.from({ length: Math.max(0, 7 - Math.max(1, members.length)) }).map((_, idx) => (
          <div
            key={`empty-${idx}`}
            className="border-2 border-dashed border-slate-800/80 rounded-2xl flex flex-col items-center justify-center p-6 text-slate-600 bg-slate-950/40"
          >
            <div className="h-12 w-12 rounded-full border border-slate-800 flex items-center justify-center mb-2">
              <Volume2 className="h-5 w-5 text-slate-700" />
            </div>
            <span className="text-xs font-semibold">Open Seat</span>
          </div>
        ))}
      </div>

      {/* Fixed Bottom Controls Toolbar */}
      <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-40 bg-slate-900/90 backdrop-blur-md border border-slate-800 px-6 py-3 rounded-2xl shadow-2xl flex items-center gap-6">
        <button
          onClick={toggleMute}
          className={`flex items-center justify-center h-12 w-12 rounded-full transition transform active:scale-95 shadow-lg ${
            isMuted
              ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
              : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-600/30'
          }`}
          title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
        >
          {isMuted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
        </button>

        <div className="h-6 w-px bg-slate-800" />

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
          <span className={`h-2.5 w-2.5 rounded-full ${isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
          {isConnected ? 'HD Audio Connected' : 'Reconnecting...'}
        </div>

        <div className="h-6 w-px bg-slate-800" />

        <button
          onClick={onLeave}
          className="flex items-center justify-center h-12 w-12 rounded-full bg-rose-500/20 hover:bg-rose-600 text-rose-400 hover:text-white transition transform active:scale-95 border border-rose-500/30"
          title="Disconnect & Leave"
        >
          <PhoneOff className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

// Component for Self Card
function SelfParticipantCard({
  displayName,
  isHost,
  isMuted,
  isTalking,
  stream,
}: {
  displayName: string;
  isHost: boolean;
  isMuted: boolean;
  isTalking: boolean;
  stream: MediaStream | null;
}) {
  return (
    <div
      className={`bg-slate-900 border ${
        isTalking
          ? 'border-emerald-500/80 ring-2 ring-emerald-500/30 shadow-lg shadow-emerald-500/20'
          : !isMuted
          ? 'border-cyan-500/40 shadow-cyan-500/10'
          : 'border-slate-800'
      } rounded-2xl p-6 flex flex-col items-center justify-center relative shadow-lg transition duration-300`}
    >
      {/* Host Crown */}
      {isHost && (
        <div className="absolute top-3 left-3 flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-bold">
          <Crown className="h-3 w-3" /> Host
        </div>
      )}

      {/* Mute indicator badge */}
      <div className="absolute top-3 right-3">
        {isMuted ? (
          <span className="p-1.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20 block">
            <MicOff className="h-3.5 w-3.5" />
          </span>
        ) : (
          <span
            className={`p-1.5 rounded-full ${
              isTalking ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
            } border block`}
          >
            <Mic className="h-3.5 w-3.5" />
          </span>
        )}
      </div>

      {/* Avatar Circle with Dynamic Talking Ripple Animation */}
      <div className="relative mb-3 flex items-center justify-center">
        {isTalking && !isMuted && (
          <>
            <div className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping" />
            <div className="absolute -inset-2 rounded-full border-2 border-emerald-500/40 animate-pulse" />
          </>
        )}

        <div
          className={`h-20 w-20 rounded-full flex items-center justify-center font-black text-2xl relative z-10 transition duration-300 ${
            isTalking && !isMuted
              ? 'bg-gradient-to-tr from-emerald-600 to-teal-500 text-white ring-4 ring-emerald-500/50'
              : !isMuted
              ? 'bg-gradient-to-tr from-cyan-600 to-blue-600 text-white ring-4 ring-cyan-500/30'
              : 'bg-slate-800 text-slate-400 border border-slate-700'
          }`}
        >
          {displayName.charAt(0).toUpperCase()}
        </div>
      </div>

      <span className="font-bold text-sm text-white text-center truncate max-w-full">{displayName}</span>

      {/* Status & Equalizer Wave */}
      <div className="flex items-center gap-1.5 mt-1">
        {isMuted ? (
          <span className="text-[11px] font-medium text-slate-400">Muted</span>
        ) : isTalking ? (
          <div className="flex items-center gap-1">
            <EqualizerBars />
            <span className="text-[11px] font-bold text-emerald-400">Speaking...</span>
          </div>
        ) : (
          <span className="text-[11px] font-medium text-slate-400">Connected</span>
        )}
      </div>
    </div>
  );
}

// Component for Remote Participant Cards
function RemoteParticipantCard({
  member,
  isHostOwner,
  isMuted,
  stream,
  onKick,
  onMute,
}: {
  member: RoomMember;
  isHostOwner: boolean;
  isMuted: boolean;
  stream: MediaStream | null;
  onKick: () => void;
  onMute: () => void;
}) {
  const { isTalking } = useAudioLevel(stream, isMuted);

  return (
    <div
      className={`group bg-slate-900 border ${
        isTalking
          ? 'border-emerald-500/80 ring-2 ring-emerald-500/30 shadow-lg shadow-emerald-500/20'
          : !isMuted
          ? 'border-cyan-500/40 shadow-cyan-500/10'
          : 'border-slate-800'
      } rounded-2xl p-6 flex flex-col items-center justify-center relative shadow-lg transition duration-300`}
    >
      {/* Crown indicator for Host */}
      {member.isHost && (
        <div className="absolute top-3 left-3 flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-bold">
          <Crown className="h-3 w-3" /> Host
        </div>
      )}

      {/* Mute indicator badge */}
      <div className="absolute top-3 right-3">
        {isMuted ? (
          <span className="p-1.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20 block">
            <MicOff className="h-3.5 w-3.5" />
          </span>
        ) : (
          <span
            className={`p-1.5 rounded-full ${
              isTalking ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
            } border block`}
          >
            <Mic className="h-3.5 w-3.5" />
          </span>
        )}
      </div>

      {/* Host Controls Hover Bar */}
      {isHostOwner && !member.isHost && (
        <div className="absolute bottom-3 left-1/2 transform -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center gap-1.5 bg-slate-950/90 border border-slate-800 rounded-xl px-2 py-1 shadow-lg z-20">
          {!isMuted && (
            <button
              onClick={onMute}
              className="p-1.5 rounded-lg text-amber-400 hover:bg-amber-500/20 transition"
              title="Force Mute Participant"
            >
              <VolumeX className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            onClick={onKick}
            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/20 transition"
            title="Kick Participant"
          >
            <UserX className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Avatar Circle with Dynamic Talking Ripple Animation */}
      <div className="relative mb-3 flex items-center justify-center">
        {isTalking && !isMuted && (
          <>
            <div className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping" />
            <div className="absolute -inset-2 rounded-full border-2 border-emerald-500/40 animate-pulse" />
          </>
        )}

        <div
          className={`h-20 w-20 rounded-full flex items-center justify-center font-black text-2xl relative z-10 transition duration-300 ${
            isTalking && !isMuted
              ? 'bg-gradient-to-tr from-emerald-600 to-teal-500 text-white ring-4 ring-emerald-500/50'
              : !isMuted
              ? 'bg-gradient-to-tr from-cyan-600 to-blue-600 text-white ring-4 ring-cyan-500/30'
              : 'bg-slate-800 text-slate-400 border border-slate-700'
          }`}
        >
          {member.displayName.charAt(0).toUpperCase()}
        </div>
      </div>

      <span className="font-bold text-sm text-white text-center truncate max-w-full">{member.displayName}</span>

      {/* Status & Equalizer Wave */}
      <div className="flex items-center gap-1.5 mt-1">
        {isMuted ? (
          <span className="text-[11px] font-medium text-slate-400">Muted</span>
        ) : isTalking ? (
          <div className="flex items-center gap-1">
            <EqualizerBars />
            <span className="text-[11px] font-bold text-emerald-400">Speaking...</span>
          </div>
        ) : (
          <span className="text-[11px] font-medium text-slate-400">Listening</span>
        )}
      </div>
    </div>
  );
}

// Audio Equalizer Animated Wave Bars
function EqualizerBars() {
  return (
    <div className="flex items-end gap-0.5 h-3.5">
      <span className="w-0.5 bg-emerald-400 rounded-full animate-[bounce_0.6s_infinite_100ms] h-2" />
      <span className="w-0.5 bg-emerald-400 rounded-full animate-[bounce_0.6s_infinite_300ms] h-3.5" />
      <span className="w-0.5 bg-emerald-400 rounded-full animate-[bounce_0.6s_infinite_200ms] h-2.5" />
    </div>
  );
}

// Hidden HTML Audio element helper for remote peer streams
function AudioPeer({ stream }: { stream: MediaStream }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (audioRef.current && stream) {
      audioRef.current.srcObject = stream;
    }
  }, [stream]);

  return <audio ref={audioRef} autoPlay playsInline controls={false} className="hidden" />;
}
