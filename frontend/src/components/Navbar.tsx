'use client';

import React from 'react';
import { Mic, User, Edit3, Globe2, Sparkles, Plus } from 'lucide-react';

interface NavbarProps {
  displayName?: string;
  onEditDisplayName: () => void;
  onCreateRoom: () => void;
}

export function Navbar({ displayName, onEditDisplayName, onCreateRoom }: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-800 bg-slate-950/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
        {/* Brand Logo */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-xl bg-gradient-to-tr from-cyan-500 via-blue-600 to-cyan-400 flex items-center justify-center shadow-md shadow-cyan-500/25">
            <Mic className="h-4 w-4 sm:h-5 sm:w-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-100 to-cyan-300 bg-clip-text text-transparent leading-none">
              ETalk
            </h1>
            <p className="hidden sm:flex text-xs text-cyan-400 font-medium items-center gap-1 mt-0.5">
              <Globe2 className="h-3 w-3" /> Voice Language Practice
            </p>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {displayName ? (
            <button
              onClick={onEditDisplayName}
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs sm:text-sm text-slate-300 hover:text-white hover:border-cyan-500/50 transition"
              title="Click to edit display name"
            >
              <div className="h-5 w-5 sm:h-6 sm:w-6 rounded-full bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-[10px] sm:text-xs font-semibold shrink-0">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <span className="font-medium max-w-[65px] sm:max-w-[120px] truncate">{displayName}</span>
              <Edit3 className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-slate-500 shrink-0" />
            </button>
          ) : (
            <button
              onClick={onEditDisplayName}
              className="flex items-center gap-1 text-xs text-slate-400 hover:text-white transition px-2 py-1.5"
            >
              <User className="h-4 w-4" /> <span className="hidden xs:inline">Set Name</span>
            </button>
          )}

          <button
            onClick={onCreateRoom}
            className="px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-md shadow-cyan-600/20 transition transform active:scale-95 flex items-center gap-1 sm:gap-1.5 shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">Create Room</span>
            <span className="sm:hidden">Create</span>
          </button>
        </div>
      </div>
    </header>
  );
}
