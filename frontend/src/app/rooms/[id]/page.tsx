'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Lock, ArrowLeft, ShieldAlert } from 'lucide-react';
import { useUserIdentity } from '../../../hooks/useUserIdentity';
import { fetchRoom, joinRoom } from '../../../lib/api';
import { VoiceRoom } from '../../../components/VoiceRoom';
import { Room } from '../../../types';

export default function RoomPage() {
  const params = useParams();
  const router = useRouter();
  const roomId = String(params.id);

  const { identity, isLoaded, hasDisplayName } = useUserIdentity();
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [passcode, setPasscode] = useState('');
  const [needsPasscode, setNeedsPasscode] = useState(false);
  const [passcodeError, setPasscodeError] = useState('');
  const [isJoined, setIsJoined] = useState(false);

  useEffect(() => {
    if (!isLoaded) return;
    if (!hasDisplayName) {
      router.push('/');
      return;
    }

    async function loadRoom() {
      try {
        setLoading(true);
        const data = await fetchRoom(roomId);
        setRoom(data.room);

        if (data.room.isPrivate) {
          setNeedsPasscode(true);
        } else {
          // Validate join for public room directly
          await joinRoom(roomId, {
            userId: identity!.id,
            displayName: identity!.displayName,
          });
          setIsJoined(true);
        }
      } catch (err: any) {
        setError(err.message || 'Failed to load room details');
      } finally {
        setLoading(false);
      }
    }

    loadRoom();
  }, [roomId, isLoaded, hasDisplayName, identity, router]);

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) {
      setPasscodeError('Please enter the passcode');
      return;
    }

    try {
      setPasscodeError('');
      await joinRoom(roomId, {
        userId: identity!.id,
        displayName: identity!.displayName,
        passcode: passcode.trim(),
      });
      setNeedsPasscode(false);
      setIsJoined(true);
    } catch (err: any) {
      setPasscodeError(err.message || 'Invalid passcode');
    }
  };

  if (!isLoaded || loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="h-12 w-12 border-4 border-cyan-500/30 border-t-cyan-500 rounded-full animate-spin mb-4" />
        <p className="text-slate-400 text-sm font-medium">Connecting to Voice Room...</p>
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center shadow-2xl">
          <div className="h-14 w-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Cannot Join Room</h2>
          <p className="text-slate-400 text-xs mb-6">{error || 'Room not found or no longer active.'}</p>
          <button
            onClick={() => router.push('/')}
            className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-2 mx-auto transition"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Rooms List
          </button>
        </div>
      </div>
    );
  }

  if (needsPasscode && !isJoined) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl">
          <div className="h-12 w-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mb-4">
            <Lock className="h-6 w-6" />
          </div>

          <h2 className="text-xl font-bold text-white mb-1">Private Room Security</h2>
          <p className="text-xs text-slate-400 mb-6">This voice room is passcode protected. Enter the passcode to join.</p>

          <form onSubmit={handlePasscodeSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                Passcode
              </label>
              <input
                type="password"
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  setPasscodeError('');
                }}
                placeholder="Enter room passcode"
                className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 text-sm"
                autoFocus
              />
              {passcodeError && <p className="mt-1.5 text-xs text-rose-400">{passcodeError}</p>}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => router.push('/')}
                className="text-xs text-slate-400 hover:text-white transition flex items-center gap-1"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-lg shadow-cyan-600/25 transition"
              >
                Join Voice Call
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950">
      {identity && (
        <VoiceRoom
          room={room}
          userId={identity.id}
          displayName={identity.displayName}
          onLeave={() => router.push('/')}
        />
      )}
    </div>
  );
}
