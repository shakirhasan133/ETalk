'use client';

import { useState, useEffect } from 'react';
import { UserIdentity } from '../types';
import { generateUUID } from '../lib/utils';

const STORAGE_KEY = 'etalk_user_identity';

export function useUserIdentity() {
  const [identity, setIdentity] = useState<UserIdentity | null>(null);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.id && parsed.displayName) {
          setIdentity(parsed);
          setIsLoaded(true);
          return;
        }
      }
      
      // If no stored identity, generate a default user identity
      const newIdentity: UserIdentity = {
        id: generateUUID(),
        displayName: '',
      };
      setIdentity(newIdentity);
    } catch (e) {
      console.error('Error reading user identity from localStorage:', e);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  const setDisplayName = (name: string) => {
    if (!name.trim()) return;
    const updated: UserIdentity = {
      id: identity?.id || generateUUID(),
      displayName: name.trim(),
    };
    setIdentity(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Error saving user identity to localStorage:', e);
    }
  };

  return {
    identity,
    isLoaded,
    hasDisplayName: Boolean(identity?.displayName && identity.displayName.trim().length > 0),
    setDisplayName,
  };
}
