import { IconButton, Tooltip } from '@mui/material';
import { mdiInformationOutline } from '@mdi/js';
import Icon from '@mdi/react';

interface CardInfoButtonProps {
  label: string;
  description: string;
}

export default function CardInfoButton({ label, description }: CardInfoButtonProps) {
  return (
    <Tooltip
      title={description}
      placement="top"
      slotProps={{
        tooltip: {
          sx: {
            bgcolor: 'background.paper',
            color: 'text.primary',
            border: 1,
            borderColor: 'divider',
            borderRadius: 1,
            boxShadow: 4,
            maxWidth: 'min(360px, calc(100vw - 32px))',
            p: 2,
            typography: 'body2',
            fontWeight: 400,
            lineHeight: 1.6,
            overflowWrap: 'anywhere',
          },
        },
      }}
    >
      <IconButton
        size="small"
        aria-label={`${label} explanation`}
        onClick={(event) => event.stopPropagation()}
        sx={{ color: 'text.secondary', flexShrink: 0 }}
      >
        <Icon path={mdiInformationOutline} size={0.75} />
      </IconButton>
    </Tooltip>
  );
}
