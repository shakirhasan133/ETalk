'use client';

import { useEffect, useState } from 'react';

/**
 * Hook to analyze audio stream and return speaking status + volume level (0-100).
 * Uses AnalyserNode with RMS audio volume calculation.
 */
export function useAudioLevel(stream: MediaStream | null, isMuted: boolean = false) {
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [isTalking, setIsTalking] = useState<boolean>(false);

  useEffect(() => {
    if (!stream || isMuted) {
      setAudioLevel(0);
      setIsTalking(false);
      return;
    }

    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0 || !audioTracks[0].enabled) {
      setAudioLevel(0);
      setIsTalking(false);
      return;
    }

    let animationFrameId: number;
    let audioCtx: AudioContext | null = null;

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;

      audioCtx = new AudioContextClass();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();

      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.4;
      source.connect(analyser);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const updateLevel = () => {
        analyser.getByteFrequencyData(dataArray);

        // Compute average frequency magnitude (volume level)
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
        }
        const average = sum / bufferLength;
        // Normalize 0 to 100
        const normalizedLevel = Math.min(100, Math.round((average / 128) * 100));

        setAudioLevel(normalizedLevel);
        // Speaking threshold: level > 8
        setIsTalking(normalizedLevel > 8);

        animationFrameId = requestAnimationFrame(updateLevel);
      };

      updateLevel();
    } catch (err) {
      console.warn('[AudioLevel] Error setting up audio level analyzer:', err);
    }

    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };
  }, [stream, isMuted]);

  return { audioLevel, isTalking };
}
