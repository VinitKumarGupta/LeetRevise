import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api.js';
import { isAxiosError } from 'axios';

function authError(error: unknown, fallback: string) {
  if (!isAxiosError(error)) return new Error(fallback);
  const { response } = error;
  if ((!response && error.request) || [502, 503, 504].includes(response?.status ?? 0)) {
    return new Error('Unable to reach LeetRevise. Check your connection and try again in a minute.');
  }
  return new Error(response?.data?.message || fallback);
}

export interface User {
  id: string;
  name: string;
  email: string;
  leetcodeUsername: string | null;
  timezone: string;
  reminderTime: string;
  revisionEmailsPaused: boolean;
  showLeaderboardUsername: boolean;
  pacePreset?: 'steady' | 'balanced' | 'push' | 'custom';
  weeklyNewTarget?: number;
  weeklyReviewTarget?: number;
  weeklyRestDays?: number;
  createdAt?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<User>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Restore session on mount
  useEffect(() => {
    async function checkSession() {
      try {
        const response = await api.get('/auth/me');
        if (response.data?.user) {
          setUser(response.data.user);
        }
      } catch (error) {
        // Logged out or expired session, safe to ignore
        setUser(null);
      } finally {
        setLoading(false);
      }
    }
    checkSession();
  }, []);

  const login = async (email: string, password: string) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      if (response.data?.user) {
        if (response.data.token) {
          localStorage.setItem('token', response.data.token);
        }
        setUser(response.data.user);
      }
    } catch (error) {
      throw authError(error, 'Login failed');
    }
  };

  const register = async (name: string, email: string, password: string) => {
    try {
      const response = await api.post('/auth/register', { name, email, password });
      if (response.data?.user) {
        if (response.data.token) {
          localStorage.setItem('token', response.data.token);
        }
        setUser(response.data.user);
      }
    } catch (error) {
      throw authError(error, 'Registration failed');
    }
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.error('Logout request error:', error);
    } finally {
      localStorage.removeItem('token');
      setUser(null);
    }
  };

  const updateProfile = async (data: Partial<User>) => {
    try {
      const response = await api.patch('/auth/profile', data);
      if (response.data?.user) {
        setUser(response.data.user);
      }
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Profile update failed');
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
