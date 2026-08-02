'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Search, Sparkles, RefreshCw, Radio } from 'lucide-react';

import { useUserIdentity } from '../hooks/useUserIdentity';
import { fetchRooms, createRoom } from '../lib/api';
import { Navbar } from '../components/Navbar';
import { RoomCard } from '../components/RoomCard';
import { DisplayNameModal } from '../components/DisplayNameModal';
import { CreateRoomModal } from '../components/CreateRoomModal';
import { Room } from '../types';

const CATEGORIES = [
  'All',
  'English',
  'Spanish',
  'French',
  'German',
  'Japanese',
  'Chinese',
  'Arabic',
  'Hindi',
  'Other',
];

export default function HomePage() {
  const router = useRouter();
  const { identity, isLoaded, hasDisplayName, setDisplayName } = useUserIdentity();

  const [selectedLanguage, setSelectedLanguage] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isNameModalOpen, setIsNameModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // TanStack Query for fetching active rooms (refreshes every 5s)
  const {
    data: rooms = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ['rooms', selectedLanguage, searchQuery],
    queryFn: () => fetchRooms(selectedLanguage, searchQuery),
    refetchInterval: 5000,
  });

  const handleJoinRoom = (room: Room) => {
    if (!hasDisplayName) {
      setIsNameModalOpen(true);
      return;
    }
    router.push(`/rooms/${room.roomId}`);
  };

  const handleCreateRoomSubmit = async (data: {
    title: string;
    language: string;
    description: string;
    isPrivate: boolean;
    passcode?: string;
  }) => {
    if (!identity?.displayName) {
      setIsNameModalOpen(true);
      return;
    }

    const newRoom = await createRoom({
      ...data,
      hostUserId: identity.id,
      hostName: identity.displayName,
    });

    router.push(`/rooms/${newRoom.roomId}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-950">
      {/* Top Navbar */}
      <Navbar
        displayName={identity?.displayName}
        onEditDisplayName={() => setIsNameModalOpen(true)}
        onCreateRoom={() => {
          if (!hasDisplayName) {
            setIsNameModalOpen(true);
          } else {
            setIsCreateModalOpen(true);
          }
        }}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Hero Banner */}
        <div className="relative rounded-3xl bg-gradient-to-r from-cyan-950/80 via-slate-900 to-blue-950/70 border border-slate-800 p-8 sm:p-12 mb-10 overflow-hidden shadow-2xl">
          <div className="absolute top-0 right-0 transform translate-x-12 -translate-y-12 h-64 w-64 bg-cyan-500/10 rounded-full blur-3xl" />
          <div className="relative z-10 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-xs font-semibold mb-4">
              <Radio className="h-3.5 w-3.5 text-cyan-400 animate-pulse" /> HD Audio Language Exchange
            </div>
            <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight mb-4">
              Practice speaking languages with real people instantly.
            </h1>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed mb-6">
              No signups or passwords. Jump directly into voice rooms, mute/unmute at your pace, and practice your target language with studio noise suppression.
            </p>
          </div>
        </div>

        {/* Filters and Search Bar */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-8">
          {/* Language Categories */}
          <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-2 md:pb-0 scrollbar-none">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                onClick={() => setSelectedLanguage(category)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  selectedLanguage === category
                    ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/25'
                    : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          {/* Search Input & Refresh */}
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search rooms..."
                className="w-full pl-9 pr-4 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
              />
              <Search className="absolute left-3 top-3 h-3.5 w-3.5 text-slate-500" />
            </div>

            <button
              onClick={() => refetch()}
              className="p-2.5 bg-slate-900 border border-slate-800 rounded-xl text-slate-400 hover:text-white hover:border-slate-700 transition"
              title="Refresh rooms"
            >
              <RefreshCw className={`h-4 w-4 ${isRefetching ? 'animate-spin text-cyan-400' : ''}`} />
            </button>
          </div>
        </div>

        {/* Active Rooms Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-44 bg-slate-900/50 border border-slate-800 rounded-2xl animate-pulse p-6" />
            ))}
          </div>
        ) : rooms.length === 0 ? (
          <div className="text-center py-16 bg-slate-900/40 border border-slate-800/80 rounded-3xl p-8">
            <div className="h-16 w-16 mx-auto mb-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center">
              <Sparkles className="h-8 w-8" />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">No Active Rooms Found</h3>
            <p className="text-slate-400 text-xs max-w-sm mx-auto mb-6">
              Be the first to create a voice room for {selectedLanguage === 'All' ? 'language practice' : selectedLanguage}!
            </p>
            <button
              onClick={() => {
                if (!hasDisplayName) {
                  setIsNameModalOpen(true);
                } else {
                  setIsCreateModalOpen(true);
                }
              }}
              className="px-6 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-lg shadow-cyan-600/25 transition"
            >
              + Create First Room
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {rooms.map((room) => (
              <RoomCard key={room.roomId} room={room} onJoin={handleJoinRoom} />
            ))}
          </div>
        )}
      </main>

      {/* Display Name Modal (Prompt on initial visit or edit) */}
      <DisplayNameModal
        isOpen={isNameModalOpen || (isLoaded && !hasDisplayName)}
        currentName={identity?.displayName}
        isRequired={!hasDisplayName}
        onSave={(name) => {
          setDisplayName(name);
          setIsNameModalOpen(false);
        }}
        onClose={() => setIsNameModalOpen(false)}
      />

      {/* Create Room Modal */}
      <CreateRoomModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreateRoomSubmit}
      />
    </div>
  );
}
