'use client';

import React from 'react';
import { Users, Lock, Globe, Volume2, Shield } from 'lucide-react';
import { Room } from '../types';

interface RoomCardProps {
  room: Room;
  onJoin: (room: Room) => void;
}

export function RoomCard({ room, onJoin }: RoomCardProps) {
  const count = room.participantCount || 0;
  const isFull = count >= 7;

  return (
    <div className="group bg-slate-900/90 border border-slate-800 hover:border-cyan-500/50 rounded-2xl p-5 shadow-lg transition-all duration-300 hover:shadow-cyan-500/10 flex flex-col justify-between relative overflow-hidden">
      {/* Top accent bar */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-cyan-500 via-blue-500 to-teal-400 opacity-80 group-hover:opacity-100 transition" />

      <div>
        {/* Header Tags */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-cyan-500/10 border border-cyan-500/20 text-cyan-300">
            <Globe className="h-3 w-3 text-cyan-400" />
            {room.language}
          </span>

          <div className="flex items-center gap-2">
            {room.isPrivate && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                <Lock className="h-3 w-3" /> Private
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                isFull
                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                  : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
              }`}
            >
              <Users className="h-3 w-3" />
              {count} / 7
            </span>
          </div>
        </div>

        {/* Title & Description */}
        <h3 className="text-base font-bold text-white group-hover:text-cyan-300 transition line-clamp-1 mb-1">
          {room.title}
        </h3>
        {room.description ? (
          <p className="text-xs text-slate-400 line-clamp-2 mb-4">{room.description}</p>
        ) : (
          <p className="text-xs text-slate-500 italic mb-4">No description provided</p>
        )}
      </div>

      {/* Footer Host & Action */}
      <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-400 truncate">
          <div className="h-6 w-6 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center font-bold text-[10px] shrink-0 border border-cyan-500/30">
            {room.hostName ? room.hostName.charAt(0).toUpperCase() : 'H'}
          </div>
          <span className="truncate flex items-center gap-1">
            <Shield className="h-3 w-3 text-cyan-400 inline" /> {room.hostName || 'Host'}
          </span>
        </div>

        <button
          onClick={() => onJoin(room)}
          disabled={isFull}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
            isFull
              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
              : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-600/20 active:scale-95'
          }`}
        >
          <Volume2 className="h-3.5 w-3.5" />
          {isFull ? 'Room Full' : 'Join Call'}
        </button>
      </div>
    </div>
  );
}
