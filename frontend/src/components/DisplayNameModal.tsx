'use client';

import React, { useState, useEffect } from 'react';
import { User, Sparkles } from 'lucide-react';

interface DisplayNameModalProps {
  isOpen: boolean;
  currentName?: string;
  onSave: (name: string) => void;
  onClose?: () => void;
  isRequired?: boolean;
}

export function DisplayNameModal({
  isOpen,
  currentName = '',
  onSave,
  onClose,
  isRequired = false,
}: DisplayNameModalProps) {
  const [name, setName] = useState(currentName);
  const [error, setError] = useState('');

  useEffect(() => {
    setName(currentName);
  }, [currentName]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Display name is required');
      return;
    }
    if (name.trim().length > 30) {
      setError('Display name must be 30 characters or less');
      return;
    }
    setError('');
    onSave(name.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl relative">
        <div className="h-12 w-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center mb-4">
          <Sparkles className="h-6 w-6" />
        </div>

        <h2 className="text-xl font-bold text-white mb-1">
          {isRequired ? 'Welcome to ETalk!' : 'Edit Display Name'}
        </h2>
        <p className="text-sm text-slate-400 mb-6">
          Enter your display name to start practicing languages in live audio rooms. No account required!
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
              Display Name
            </label>
            <div className="relative">
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
                placeholder="e.g. Shakir, Alex, Maria"
                className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition text-sm"
                autoFocus
              />
              <User className="absolute right-3.5 top-3.5 h-4 w-4 text-slate-500" />
            </div>
            {error && <p className="mt-1.5 text-xs text-rose-400">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {!isRequired && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-400 hover:text-white transition"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-sm shadow-md shadow-cyan-600/25 transition active:scale-95"
            >
              Save & Continue
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
