import React from 'react';
import { View, type ViewProps } from 'react-native';

export interface AppCardProps extends ViewProps {
  padded?: boolean;
  elevated?: boolean;
}

export default function AppCard({
  children,
  padded = true,
  elevated = false,
  className,
  style,
  ...rest
}: AppCardProps): React.ReactElement {
  return (
    <View
      {...rest}
      style={style}
      className={[
        'bg-card dark:bg-dark-card rounded-2xl border border-border dark:border-dark-border',
        padded ? 'p-4' : '',
        elevated ? 'shadow-sm' : '',
        className ?? '',
      ].join(' ')}
    >
      {children}
    </View>
  );
}