import { createElement, type CSSProperties, type ReactNode } from 'react';

interface GlassSceneProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  backdrop?: string;
  colors?: string;
  dim?: number;
  'inner-light'?: boolean;
  'reduce-motion'?: boolean;
}

/**
 * Thin wrapper around the locally bundled <liquid-glass> web component.
 * createElement keeps the custom element out of TypeScript's JSX intrinsic list.
 */
export function GlassScene({ children, className, style, backdrop = 'aurora', colors, dim, ...rest }: GlassSceneProps) {
  return createElement(
    'liquid-glass',
    {
      className,
      style,
      backdrop,
      colors,
      dim,
      'inner-light': rest['inner-light'] ? '' : undefined,
      'reduce-motion': rest['reduce-motion'] ? '' : undefined,
    },
    children,
  );
}
