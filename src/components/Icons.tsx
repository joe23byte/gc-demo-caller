import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 24, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export const PhoneIcon = (p: IconProps) => (
  <Svg {...p} stroke="none" fill="currentColor">
    <path d="M17.46 14.32c-.94-.55-2.02-1.13-2.9-.73-.67.31-1.11 1.31-1.57 1.89-.24.3-.53.34-.89.19-2.67-1.06-4.71-2.84-6.18-5.29-.25-.38-.2-.68.1-1.04.44-.52 1-1.12 1.13-1.83.25-1.57-1.36-4.75-3.1-3.97-3.91 1.76-.82 9.25 3.15 12.7 3.04 2.63 8.19 4.6 9.96 1.43.5-.9.13-1.96-.8-2.52z" />
  </Svg>
);

export const HangUpIcon = (p: IconProps) => (
  <Svg {...p} stroke="none" fill="currentColor">
    <path d="M12 8.6c-3.4 0-6.7 1.1-8.9 3.1-.6.5-.7 1.4-.3 2.1l1.2 1.9c.4.6 1.2.9 1.9.6l2.6-1c.6-.2 1-.8.9-1.4l-.1-1.7c1.7-.6 3.6-.6 5.4 0l-.1 1.7c0 .6.4 1.2 1 1.4l2.6 1c.7.3 1.5 0 1.9-.6l1.2-1.9c.4-.7.3-1.5-.3-2.1-2.3-2-5.6-3.1-9-3.1z" />
  </Svg>
);

export const StarIcon = ({ filled, ...p }: IconProps & { filled?: boolean }) => (
  <Svg {...p} fill={filled ? 'currentColor' : 'none'}>
    <path d="M12 3.2l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.5l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
  </Svg>
);

export const PersonIcon = ({ filled, ...p }: IconProps & { filled?: boolean }) => (
  <Svg {...p} fill={filled ? 'currentColor' : 'none'}>
    <circle cx={12} cy={8} r={4} />
    <path d="M4.5 20.5c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6z" />
  </Svg>
);

export const KeypadIcon = (p: IconProps) => (
  <Svg {...p} stroke="none" fill="currentColor">
    {[5, 12, 19].flatMap((x) => [4.5, 10.5, 16.5].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r={2} />))}
    <circle cx={12} cy={22} r={1.6} />
  </Svg>
);

export const GearIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={12} cy={12} r={3.2} />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </Svg>
);

export const InfoIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={12} cy={12} r={9.2} />
    <path d="M12 11v5.5M12 7.6v.1" strokeWidth={2.2} />
  </Svg>
);

export const MicIcon = ({ off, ...p }: IconProps & { off?: boolean }) => (
  <Svg {...p}>
    <rect x={9} y={3} width={6} height={11} rx={3} />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    {off && <path d="M4 3.5l16 17" strokeWidth={2.2} />}
  </Svg>
);

export const SpeakerIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </Svg>
);

export const WaveformIcon = (p: IconProps) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M3 12h1.5M6.5 8v8M10 5v14M13.5 9v6M17 6.5v11M20.5 10.5v3" />
  </Svg>
);

export const PersonSwapIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={8} cy={8} r={3} />
    <path d="M2.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
    <path d="M15.5 6.5h6M19 4l2.5 2.5L19 9M21.5 14.5h-6M18 12l-2.5 2.5L18 17" />
  </Svg>
);

export const PauseIcon = (p: IconProps) => (
  <Svg {...p} stroke="none" fill="currentColor">
    <rect x={6} y={5} width={4} height={14} rx={1.2} />
    <rect x={14} y={5} width={4} height={14} rx={1.2} />
  </Svg>
);

export const PlayIcon = (p: IconProps) => (
  <Svg {...p} stroke="none" fill="currentColor">
    <path d="M7.5 4.8v14.4c0 .8.9 1.3 1.6.9l11.3-7.2c.6-.4.6-1.4 0-1.8L9.1 3.9c-.7-.4-1.6.1-1.6.9z" />
  </Svg>
);

export const StopIcon = (p: IconProps) => (
  <Svg {...p} stroke="none" fill="currentColor">
    <rect x={6} y={6} width={12} height={12} rx={2.2} />
  </Svg>
);

export const PlusIcon = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.2}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const BackspaceIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 5h10.5A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5H9l-6-7z" />
    <path d="M12.5 9.5l5 5M17.5 9.5l-5 5" />
  </Svg>
);

export const ClipboardIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={5.5} y={4.5} width={13} height={16} rx={2} />
    <path d="M9 4.5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v.5a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1z" />
  </Svg>
);

export const CopyIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={8.5} y={8.5} width={11} height={11} rx={2} />
    <path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />
  </Svg>
);

export const ChevronRightIcon = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.2}>
    <path d="M9.5 5.5L16 12l-6.5 6.5" />
  </Svg>
);

export const ChevronDownIcon = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.2}>
    <path d="M5.5 9.5L12 16l6.5-6.5" />
  </Svg>
);

export const CheckIcon = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.4}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);

export const TrashIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 6.5h15M9.5 6.5V4.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3v1.7M6.5 6.5l.9 12.2c.1 1 .9 1.8 1.9 1.8h5.4c1 0 1.8-.8 1.9-1.8l.9-12.2" />
  </Svg>
);

export const ArrowUpIcon = (p: IconProps) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </Svg>
);

export const ArrowDownIcon = (p: IconProps) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M12 5v14M6 13l6 6 6-6" />
  </Svg>
);

export const OutgoingIcon = (p: IconProps) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M7 17L17 7M9 7h8v8" />
  </Svg>
);

export const ClockIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={12} cy={12} r={9} />
    <path d="M12 7v5.2l3.4 2" />
  </Svg>
);

export const XIcon = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.2}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const WindowIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={7} y={2.5} width={10} height={19} rx={2.5} />
    <path d="M10.5 5h3" />
  </Svg>
);

export const HeadphonesIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
    <rect x={3.5} y={14} width={4} height={6.5} rx={1.6} />
    <rect x={16.5} y={14} width={4} height={6.5} rx={1.6} />
  </Svg>
);

export const MusicNoteIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 18V5.5l10-2v12.5" />
    <circle cx={6.5} cy={18} r={2.5} />
    <circle cx={16.5} cy={16} r={2.5} />
  </Svg>
);

export const PinIcon = ({ filled, ...p }: IconProps & { filled?: boolean }) => (
  <Svg {...p} fill={filled ? 'currentColor' : 'none'}>
    <path d="M9 3.5h6l-1 6 3 3H7l3-3zM12 12.5V20.5" />
  </Svg>
);

export const GripIcon = (p: IconProps) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M5 9h14M5 15h14" />
  </Svg>
);

export const UploadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 15.5V4M7.5 8.5L12 4l4.5 4.5M5 14.5v3.5A2 2 0 0 0 7 20h10a2 2 0 0 0 2-2v-3.5" />
  </Svg>
);

export const PencilIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
  </Svg>
);

export const BugIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={7.5} y={7.5} width={9} height={12} rx={4.5} />
    <path d="M12 7.5v12M9.5 7.5a2.5 2.5 0 0 1 5 0M3.5 13h4M16.5 13h4M4.5 8.5l3 1.5M19.5 8.5l-3 1.5M4.5 18l3-1.5M19.5 18l-3-1.5" />
  </Svg>
);
