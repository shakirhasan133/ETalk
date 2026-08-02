'use client';

/**
 * Professional Studio Audio Processing Pipeline
 * Filters out low-frequency noise (HVAC/rumble), boosts vocal clarity at 2.8kHz,
 * applies studio audio dynamic range compression, and boosts overall gain.
 */
export function createEnhancedAudioStream(inputStream: MediaStream): MediaStream {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) {
      return inputStream;
    }

    const audioCtx = new AudioContextClass();
    const source = audioCtx.createMediaStreamSource(inputStream);
    const destination = audioCtx.createMediaStreamDestination();

    // 1. High-Pass Filter (80 Hz cutoff): Cuts sub-bass rumble, air conditioner hum & low noise
    const highPassFilter = audioCtx.createBiquadFilter();
    highPassFilter.type = 'highpass';
    highPassFilter.frequency.value = 80;
    highPassFilter.Q.value = 0.7;

    // 2. Vocal Presence EQ (2.8 kHz peak filter): Boosts human vocal harmonics for clear voice crispness
    const presenceFilter = audioCtx.createBiquadFilter();
    presenceFilter.type = 'peaking';
    presenceFilter.frequency.value = 2800;
    presenceFilter.Q.value = 1.2;
    presenceFilter.gain.value = 2.5; // +2.5 dB gain

    // 3. Studio Dynamics Compressor: Smooths volume levels, prevents clipping & boosts quiet talkers
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -24; // dB
    compressor.knee.value = 30; // dB
    compressor.ratio.value = 12;
    compressor.attack.value = 0.003; // 3ms
    compressor.release.value = 0.25; // 250ms

    // 4. Output Volume Gain Booster (+25% gain)
    const gainNode = audioCtx.createGain();
    gainNode.gain.value = 1.25;

    // Connect DSP Chain: Source -> HighPass -> Presence -> Compressor -> Gain -> Destination
    source.connect(highPassFilter);
    highPassFilter.connect(presenceFilter);
    presenceFilter.connect(compressor);
    compressor.connect(gainNode);
    gainNode.connect(destination);

    const processedTrack = destination.stream.getAudioTracks()[0];
    if (processedTrack) {
      // Preserve track metadata and enabled state
      const inputTrack = inputStream.getAudioTracks()[0];
      if (inputTrack) {
        processedTrack.enabled = inputTrack.enabled;
      }
      return new MediaStream([processedTrack]);
    }
  } catch (err) {
    console.warn('[AudioProcessor] Could not initialize Web Audio DSP processing:', err);
  }

  return inputStream;
}
