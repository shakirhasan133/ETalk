'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Socket } from 'socket.io-client';
import { createEnhancedAudioStream } from './useAudioProcessor';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

function enhanceOpusSdp(sdp: string): string {
  if (!sdp) return sdp;
  // Enable high quality Opus parameters: 128kbps max bitrate, stereo, in-band FEC
  return sdp.replace(
    /a=fmtp:111 (.*)/g,
    'a=fmtp:111 $1;maxaveragebitrate=128000;stereo=1;sprop-stereo=1;useinbandfec=1'
  );
}

function createSilentAudioStream(): MediaStream {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const oscillator = ctx.createOscillator();
      const dst = ctx.createMediaStreamDestination();
      oscillator.connect(dst);
      oscillator.start();
      const track = dst.stream.getAudioTracks()[0];
      if (track) {
        track.enabled = false;
        return new MediaStream([track]);
      }
    }
  } catch (e) {
    console.warn('[WebRTC] Could not create AudioContext silent track:', e);
  }
  return new MediaStream();
}

export function useWebRTC(
  socket: Socket | null,
  roomId: string,
  userId: string,
  displayName: string,
  onKicked?: (reason: string) => void,
  onForceMuted?: (reason: string) => void,
  onRoomEnded?: (reason: string) => void
) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, { userId: string; stream: MediaStream }>>(new Map());
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [micPermissionDenied, setMicPermissionDenied] = useState<boolean>(false);
  const [noMicHardware, setNoMicHardware] = useState<boolean>(false);
  const [isInsecureOrigin, setIsInsecureOrigin] = useState<boolean>(false);

  const peerConnections = useRef<Map<string, RTCPeerConnection>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);

  // Store callback refs to prevent useEffect re-triggering loops
  const onKickedRef = useRef(onKicked);
  const onForceMutedRef = useRef(onForceMuted);
  const onRoomEndedRef = useRef(onRoomEnded);

  useEffect(() => {
    onKickedRef.current = onKicked;
  }, [onKicked]);

  useEffect(() => {
    onForceMutedRef.current = onForceMuted;
  }, [onForceMuted]);

  useEffect(() => {
    onRoomEndedRef.current = onRoomEnded;
  }, [onRoomEnded]);

  // Check origin security on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const isSecure = window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      if (!isSecure) {
        setIsInsecureOrigin(true);
      }
    }
  }, []);

  // Initialize local studio microphone stream with Web Audio DSP enhancement & fallback
  const initLocalStream = useCallback(async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('InsecureContextOrUnsupported');
      }

      // Professional audio constraints for crisp clarity & noise reduction
      const rawStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 48000,
          channelCount: 1,
        },
        video: false,
      });

      // Pass raw stream through Web Audio API DSP processor
      const enhancedStream = createEnhancedAudioStream(rawStream);
      localStreamRef.current = enhancedStream;
      setLocalStream(enhancedStream);
      setMicPermissionDenied(false);
      setNoMicHardware(false);
      return enhancedStream;
    } catch (err: any) {
      console.warn('[WebRTC] Standard getUserMedia failed:', err?.name || err);

      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setMicPermissionDenied(true);
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setNoMicHardware(true);
      }

      // Fallback: Create silent audio stream so room joining & WebRTC receiver connection still works
      const fallbackStream = createSilentAudioStream();
      localStreamRef.current = fallbackStream;
      setLocalStream(fallbackStream);
      return fallbackStream;
    }
  }, []);

  // Helper to create peer connection for a target peer socket ID
  const createPeerConnection = useCallback(
    (targetSocketId: string, targetUserId: string, stream: MediaStream) => {
      if (peerConnections.current.has(targetSocketId)) {
        return peerConnections.current.get(targetSocketId)!;
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);

      // Add local audio tracks to peer connection
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      // Handle ICE Candidates
      pc.onicecandidate = (event) => {
        if (event.candidate && socket) {
          socket.emit('client:ice-candidate', {
            targetSocketId,
            candidate: event.candidate,
          });
        }
      };

      // Handle incoming remote audio stream track
      pc.ontrack = (event) => {
        console.log(`[WebRTC] Received remote stream track from ${targetSocketId}`);
        const remoteStream = event.streams[0] || new MediaStream([event.track]);
        setRemoteStreams((prev) => {
          const next = new Map(prev);
          next.set(targetSocketId, { userId: targetUserId, stream: remoteStream });
          return next;
        });
      };

      pc.onconnectionstatechange = () => {
        console.log(`[WebRTC] Connection state with ${targetSocketId}: ${pc.connectionState}`);
        if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          peerConnections.current.delete(targetSocketId);
          setRemoteStreams((prev) => {
            const next = new Map(prev);
            next.delete(targetSocketId);
            return next;
          });
        }
      };

      peerConnections.current.set(targetSocketId, pc);
      return pc;
    },
    [socket]
  );

  // Set up signaling listeners and join room
  useEffect(() => {
    if (!socket || !roomId || !userId || !displayName) return;

    let currentStream: MediaStream | null = null;

    async function startCall() {
      if (!socket) return;
      currentStream = await initLocalStream();

      // ALWAYS join room regardless of hardware mic status
      socket.emit('client:join-room', { roomId, userId, displayName });
    }

    startCall();

    // Event: Existing member receives notification of a new user joining
    const handleUserJoined = async (data: { socketId: string; userId: string; displayName: string }) => {
      console.log(`[WebRTC] User joined: ${data.displayName} (${data.socketId})`);
      const streamToUse = currentStream || localStreamRef.current || new MediaStream();

      const pc = createPeerConnection(data.socketId, data.userId, streamToUse);
      const offer = await pc.createOffer();
      const enhancedSdp = enhanceOpusSdp(offer.sdp || '');
      const sdpWithOpus = new RTCSessionDescription({ type: offer.type, sdp: enhancedSdp });

      await pc.setLocalDescription(sdpWithOpus);

      socket.emit('client:offer', {
        targetSocketId: data.socketId,
        callerUserId: userId,
        sdp: sdpWithOpus,
      });
    };

    // Event: Receiving WebRTC Offer
    const handleOffer = async (data: { senderSocketId: string; senderUserId: string; sdp: any }) => {
      console.log(`[WebRTC] Received offer from ${data.senderSocketId}`);
      const streamToUse = currentStream || localStreamRef.current || new MediaStream();

      const pc = createPeerConnection(data.senderSocketId, data.senderUserId, streamToUse);
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      const answer = await pc.createAnswer();
      const enhancedSdp = enhanceOpusSdp(answer.sdp || '');
      const sdpWithOpus = new RTCSessionDescription({ type: answer.type, sdp: enhancedSdp });

      await pc.setLocalDescription(sdpWithOpus);

      socket.emit('client:answer', {
        targetSocketId: data.senderSocketId,
        responderUserId: userId,
        sdp: sdpWithOpus,
      });
    };

    // Event: Receiving WebRTC Answer
    const handleAnswer = async (data: { senderSocketId: string; senderUserId: string; sdp: any }) => {
      console.log(`[WebRTC] Received answer from ${data.senderSocketId}`);
      const pc = peerConnections.current.get(data.senderSocketId);
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      }
    };

    // Event: Receiving ICE Candidate
    const handleIceCandidate = async (data: { senderSocketId: string; candidate: any }) => {
      const pc = peerConnections.current.get(data.senderSocketId);
      if (pc) {
        await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      }
    };

    // Event: User left room
    const handleUserLeft = (data: { socketId: string; userId: string }) => {
      console.log(`[WebRTC] User left: ${data.socketId}`);
      const pc = peerConnections.current.get(data.socketId);
      if (pc) {
        pc.close();
        peerConnections.current.delete(data.socketId);
      }
      setRemoteStreams((prev) => {
        const next = new Map(prev);
        next.delete(data.socketId);
        return next;
      });
    };

    // Event: Kicked by Host
    const handleKicked = (data: { reason?: string }) => {
      const reason = data.reason || 'You were kicked from the room by the host.';
      console.log(`[WebRTC] Kicked by host: ${reason}`);
      if (onKickedRef.current) {
        onKickedRef.current(reason);
      }
    };

    // Event: Force Muted by Host
    const handleForceMuted = (data: { reason?: string }) => {
      console.log(`[WebRTC] Force muted by host: ${data.reason}`);
      setIsMuted(true);

      if (localStreamRef.current) {
        const audioTrack = localStreamRef.current.getAudioTracks()[0];
        if (audioTrack) {
          audioTrack.enabled = false;
        }
      }

      if (onForceMutedRef.current) {
        onForceMutedRef.current(data.reason || 'You were muted by the room host.');
      }
    };

    // Event: Room Ended by Host
    const handleRoomEnded = (data: { reason?: string }) => {
      const reason = data.reason || 'This room was closed by the host.';
      console.log(`[WebRTC] Room ended by host: ${reason}`);
      if (onRoomEndedRef.current) {
        onRoomEndedRef.current(reason);
      }
    };

    socket.on('server:user-joined', handleUserJoined);
    socket.on('server:offer', handleOffer);
    socket.on('server:answer', handleAnswer);
    socket.on('server:ice-candidate', handleIceCandidate);
    socket.on('server:user-left', handleUserLeft);
    socket.on('server:kicked', handleKicked);
    socket.on('server:force-muted', handleForceMuted);
    socket.on('server:room-ended', handleRoomEnded);

    return () => {
      socket.emit('client:leave-room', { roomId, userId });
      socket.off('server:user-joined', handleUserJoined);
      socket.off('server:offer', handleOffer);
      socket.off('server:answer', handleAnswer);
      socket.off('server:ice-candidate', handleIceCandidate);
      socket.off('server:user-left', handleUserLeft);
      socket.off('server:kicked', handleKicked);
      socket.off('server:force-muted', handleForceMuted);
      socket.off('server:room-ended', handleRoomEnded);

      // Close all peer connections
      peerConnections.current.forEach((pc) => pc.close());
      peerConnections.current.clear();

      // Stop local audio tracks
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, [socket, roomId, userId, displayName, initLocalStream, createPeerConnection]);

  // Toggle Mute / Unmute
  const toggleMute = useCallback(() => {
    const newMutedState = !isMuted;
    setIsMuted(newMutedState);

    // If local track exists, enable/disable it
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !newMutedState;
      }
    }

    // Broadcast mute state to server and room members
    if (socket && roomId && userId) {
      socket.emit(newMutedState ? 'client:mute' : 'client:unmute', { roomId, userId });
    }
  }, [isMuted, socket, roomId, userId]);

  // Re-request microphone permission explicitly
  const requestMicPermission = useCallback(async () => {
    await initLocalStream();
  }, [initLocalStream]);

  return {
    localStream,
    remoteStreams,
    isMuted,
    toggleMute,
    micPermissionDenied,
    noMicHardware,
    isInsecureOrigin,
    requestMicPermission,
  };
}
