import type React from 'react';
import { Avatar, type AvatarProps } from '@mantine/core';
import { resolveApiUrl } from '../api/client';

export interface UserAvatarProps extends Omit<AvatarProps, 'src' | 'children'> {
  name: string;
  avatarUrl?: string | null;
}

/** User avatar with uploaded image, falling back to initials. */
export const UserAvatar: React.FC<UserAvatarProps> = ({ name, avatarUrl, ...props }) => {
  return (
    <Avatar src={resolveApiUrl(avatarUrl)} alt={name} radius="xl" {...props}>
      {name.slice(0, 2).toUpperCase()}
    </Avatar>
  );
};
