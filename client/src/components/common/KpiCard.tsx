import React from 'react';
import { Box, Paper, Typography } from '@mui/material';
import Icon from '@mdi/react';
import { getProfitLossHexColor } from '../../colors';
import CardInfoButton from './CardInfoButton';

interface KpiCardProps {
  title: string;
  value: React.ReactNode;
  iconPath?: string;
  performanceValue?: number | null;
  returnPercentage?: number | null;
  delta?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  icon?: React.ReactNode;
  leadingIcon?: React.ReactNode;
  info?: string;
  onClick?: () => void;
}

const deltaColorByTone = {
  positive: 'success.main',
  negative: 'error.main',
  neutral: 'text.secondary',
} as const;

export default function KpiCard({ title, value, iconPath, performanceValue, returnPercentage, delta, deltaTone = 'neutral', icon, leadingIcon, info, onClick }: KpiCardProps) {
  const hasPerformance = performanceValue != null && Number.isFinite(performanceValue);
  const performanceColor = hasPerformance ? getProfitLossHexColor(performanceValue, 'gain') : 'text.primary';
  const resolvedLeadingIcon = iconPath ? <Icon path={iconPath} size={1.25} /> : leadingIcon;
  return (
    <Paper
      variant="outlined"
      onClick={onClick}
      sx={{
        p: 2,
        borderRadius: 0.5,
        height: '100%',
        cursor: onClick ? 'pointer' : 'default',
        transition: onClick ? 'transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease' : undefined,
        '&:hover': onClick
          ? {
              transform: 'translateY(-1px)',
              boxShadow: 3,
              borderColor: 'primary.main',
            }
          : undefined,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1.25 }}>
        {resolvedLeadingIcon ? (
          <Box
            aria-hidden="true"
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 40,
              height: 40,
              flexShrink: 0,
              alignSelf: 'center',
              borderRadius: '50%',
              bgcolor: 'action.hover',
              color: hasPerformance && performanceValue !== 0 ? performanceColor : 'primary.main',
            }}
          >
            {resolvedLeadingIcon}
          </Box>
        ) : null}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              {title}
            </Typography>
            {info ? <CardInfoButton label={title} description={info} /> : null}
          </Box>
          <Typography variant="h6" sx={{ mt: 0.5, fontWeight: 700, color: performanceColor }}>
            {hasPerformance && performanceValue > 0 ? '+' : ''}
            {value}
            {hasPerformance && returnPercentage != null && Number.isFinite(returnPercentage) ? (
              <Typography component="span" variant="body2" sx={{ ml: 0.75, whiteSpace: 'nowrap', fontWeight: 700, color: 'inherit' }}>
                ({returnPercentage > 0 ? '+' : ''}{returnPercentage.toFixed(1)}%)
              </Typography>
            ) : null}
          </Typography>
          {delta ? (
            <Typography variant="caption" sx={{ mt: 0.5, display: 'block', color: deltaColorByTone[deltaTone], fontWeight: 600 }}>
              {delta}
            </Typography>
          ) : null}
        </Box>
        {icon ? <Box sx={{ color: 'text.secondary' }}>{icon}</Box> : null}
      </Box>
    </Paper>
  );
}
