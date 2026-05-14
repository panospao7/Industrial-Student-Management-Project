import React from 'react';
import { BrowserRouter as Router } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import AppRoutes from './AppRoutes';
import GlobalLoadingIndicator from './ui/components/GlobalLoadingIndicator';
import './theme-variables.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 1000 * 30, // 30 seconds — cached data is shown but refetched quickly
      gcTime: 1000 * 60 * 10, // 10 minutes — unused cache entries are garbage-collected
    },
  },
});

// Clear any leftover persistent cache from the old PersistQueryClientProvider.
// We no longer use localStorage persistence — React Query's in-memory cache with
// short staleTime provides fast UX without stale-data risks after DB changes.
try { localStorage.removeItem('TRACKS_QUERY_CACHE'); } catch { /* ignore */ }

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <GlobalLoadingIndicator />
          <Router>
            <AppRoutes />
          </Router>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
