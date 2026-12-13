import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName = 'scan' | 'show' | 'collection' | 'profile' | 'back' | 'next' | 'close' | 'glasses' | 'search' | 'check' | 'star' | 'share';

/** Line icons from the design canvas (24-unit grid, 2px stroke). */
export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: string }) {
  const stroke = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {name === 'scan' && (
        <>
          <Path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" {...stroke} />
          <Rect x={8} y={7} width={8} height={10} rx={1.5} {...stroke} />
        </>
      )}
      {name === 'show' && <Path d="M3 12h4l3-7 4 14 3-7h4" {...stroke} />}
      {name === 'collection' && (
        <>
          <Rect x={3} y={4} width={8} height={7} rx={1.5} {...stroke} />
          <Rect x={13} y={4} width={8} height={7} rx={1.5} {...stroke} />
          <Rect x={3} y={13} width={8} height={7} rx={1.5} {...stroke} />
          <Rect x={13} y={13} width={8} height={7} rx={1.5} {...stroke} />
        </>
      )}
      {name === 'profile' && (
        <>
          <Circle cx={12} cy={8} r={4} {...stroke} />
          <Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" {...stroke} />
        </>
      )}
      {name === 'back' && <Path d="M15 5l-7 7 7 7" {...stroke} />}
      {name === 'next' && <Path d="M9 5l7 7-7 7" {...stroke} />}
      {name === 'close' && <Path d="M6 6l12 12M18 6L6 18" {...stroke} />}
      {name === 'glasses' && (
        <>
          <Circle cx={6.5} cy={14} r={3.5} {...stroke} />
          <Circle cx={17.5} cy={14} r={3.5} {...stroke} />
          <Path d="M10 14h4M3 14l1-6h3M21 14l-1-6h-3" {...stroke} />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle cx={11} cy={11} r={7} {...stroke} />
          <Path d="M20 20l-4-4" {...stroke} />
        </>
      )}
      {name === 'check' && <Path d="M5 12l5 5 9-10" {...stroke} strokeWidth={3} />}
      {name === 'star' && <Path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z" fill={color} />}
      {name === 'share' && <Path d="M12 3v12M7 8l5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" {...stroke} />}
    </Svg>
  );
}
