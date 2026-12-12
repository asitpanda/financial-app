import React from 'react';
import { Box, Paper, Typography } from '@mui/material';
import type { ResponsiveStyleValue } from '@mui/system';
import type { SxProps, Theme } from '@mui/material/styles';
import EmptyState from './EmptyState';
import CardInfoButton from './CardInfoButton';

interface SectionCardProps {
  height?: ResponsiveStyleValue<number | string>;
  title?: React.ReactNode;
  subtitle?: string;
  info?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  sx?: SxProps<Theme>;
  contentSx?: SxProps<Theme>;
  empty?: boolean;
  emptyState?: React.ComponentProps<typeof EmptyState>;
}

export default function SectionCard({
  height = 480,
  title,
  subtitle,
  info,
  action,
  children,
  className,
  contentClassName,
  sx,
  contentSx,
  empty = false,
  emptyState,
}: SectionCardProps) {
  const constrainHeight = height !== 'auto';
  return (
    <Paper
      variant="outlined"
      className={className}
      sx={[
        {
          borderRadius: 0.5,
          p: 2.0,
          height,
          ...(constrainHeight ? { display: 'flex', flexDirection: 'column', overflow: 'hidden' } : {}),
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      {(title || subtitle || info || action) && (
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1, ...(constrainHeight ? { flexShrink: 0 } : {}) }}>
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              {title ? (
                <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                  {title}
                </Typography>
              ) : null}
              {info ? (
                <CardInfoButton label={typeof title === 'string' ? title : 'Card'} description={info} />
              ) : null}
            </Box>
            {subtitle ? (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                {subtitle}
              </Typography>
            ) : null}
          </Box>
          {action ? <Box>{action}</Box> : null}
        </Box>
      )}
      <Box
        className={contentClassName}
        sx={[
          ...(constrainHeight ? [{ flex: 1, minHeight: 0, overflowY: 'auto', scrollbarGutter: 'stable' }] : []),
          ...(Array.isArray(contentSx) ? contentSx : contentSx ? [contentSx] : []),
        ]}
      >
        {empty ? <EmptyState {...emptyState} /> : children}
      </Box>
    </Paper>
  );
}
