import React from 'react';
import { Box } from '@mui/material';
import Sidebar from './Sidebar';
import Header from './Header';
import type { Screen } from '../store/appStore';

interface AppLayoutProps {
  activeScreen: Screen;
  onNavigate: (screen: Screen) => void;
  children: React.ReactNode;
}

export default function AppLayout({ activeScreen, onNavigate, children }: AppLayoutProps) {
  return (
    <Sidebar onNavigate={onNavigate} activeRoute={activeScreen}>
      <Header activeScreen={activeScreen} />
      <Box component="main" sx={{ flex: 1, minWidth: 0, minHeight: 0, overflowY: 'auto', scrollbarGutter: 'stable' }}>
        <Box sx={{ p: 2, minWidth: 0 }}>
          {children}
        </Box>
      </Box>
    </Sidebar>
  );
}
