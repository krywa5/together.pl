import { Tooltip } from '@mantine/core';
import { IconShieldCheck } from '@tabler/icons-react';

export interface AdminBadgeIconProps {
  size?: number;
}

/**
 * Compact shield icon displayed alongside an administrator's name or badge.
 * Hovering displays the "Admin" tooltip.
 */
export function AdminBadgeIcon({ size = 15 }: AdminBadgeIconProps) {
  return (
    <Tooltip label="Admin" withArrow withinPortal>
      <span
        aria-label="Admin"
        role="img"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          verticalAlign: 'middle',
          lineHeight: 1,
          flexShrink: 0,
        }}
      >
        <IconShieldCheck size={size} color="var(--mantine-color-red-6)" />
      </span>
    </Tooltip>
  );
}
