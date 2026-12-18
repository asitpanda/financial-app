import React from 'react';
import { Box, Paper } from '@mui/material';
import { alpha } from '@mui/material/styles';
import AppButton from './AppButton';

interface FilterBarProps {
  children: React.ReactNode;
  onReset?: () => void;
  resetLabel?: string;
  embedded?: boolean;
}

export default function FilterBar({ children, onReset, resetLabel = 'Reset Filters', embedded = false }: FilterBarProps) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: embedded ? 0 : 1.25,
        mb: embedded ? 0 : 2,
        border: embedded ? 0 : '1px solid',
        borderColor: 'divider',
        backgroundColor: (theme) =>
          embedded ? 'transparent' : alpha(theme.palette.background.paper, theme.palette.mode === 'light' ? 0.9 : 0.96),
        boxShadow: 'none',
      }}
    >
      <Box sx={{
        display: 'grid',
        gridTemplateColumns: embedded
          ? { xs: 'repeat(2, minmax(0, 1fr))', md: 'minmax(0, 2fr) repeat(4, minmax(0, 1fr))' }
          : { xs: '1fr', lg: 'repeat(6, minmax(0, 1fr))' },
        gap: 1.5,
        ...(embedded ? { '& > :first-child': { gridColumn: { xs: '1 / -1', md: 'auto' } } } : {}),
      }}>
        {children}
        {onReset ? (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: { xs: 'stretch', lg: 'flex-end' } }}>
            <AppButton
              size="small"
              variant="outlined"
              onClick={onReset}
              sx={{ width: { xs: '100%', lg: 'auto' } }}
            >
              {resetLabel}
            </AppButton>
          </Box>
        ) : null}
      </Box>
    </Paper>
  );
}
