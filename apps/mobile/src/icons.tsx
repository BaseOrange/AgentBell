import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

function Base({ children, ...props }: IconProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconSessions(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M5 6.5h14M5 12h14M5 17.5h9" />
    </Base>
  );
}

/** Focus mode: one quiet target, not a feed. */
export function IconFocus(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
    </Base>
  );
}

export function IconInbox(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M4.5 13.5h4l1.2 2h4.6l1.2-2h4" />
      <path d="M6 5.5h12l2 8v5h-16v-5z" />
    </Base>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <Base {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.8v2M12 18.2v2M4.8 7.7l1.7 1M17.5 15.3l1.7 1M4.8 16.3l1.7-1M17.5 8.7l1.7-1" />
    </Base>
  );
}

export function IconBack(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M14.5 5.5 8 12l6.5 6.5" />
    </Base>
  );
}

export function IconChevron(props: IconProps) {
  return (
    <Base {...props}>
      <path d="m9 5.5 6.5 6.5L9 18.5" />
    </Base>
  );
}

export function IconBell(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M6.5 16.5h11l-1.3-2.1V10a4.2 4.2 0 0 0-8.4 0v4.4z" />
      <path d="M10 19a2.2 2.2 0 0 0 4 0" />
    </Base>
  );
}

export function IconMonitor(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="3.5" y="5" width="17" height="11" rx="1.5" />
      <path d="M9 19h6M12 16v3" />
    </Base>
  );
}

export function IconOrientation(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="4" y="3.5" width="10" height="16" rx="1.5" />
      <path d="M17 7.5a6 6 0 0 1 2.5 4.9M19.5 12.4l-1.8-1.6M19.5 12.4l1-2.2" />
    </Base>
  );
}

export function IconLock(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="5.5" y="10.5" width="13" height="9" rx="1.5" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </Base>
  );
}

export function ResultIcon({ result }: { result: 'completed' | 'failed' | 'cancelled' | 'aborted' }) {
  if (result === 'completed') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="7.2" stroke="currentColor" strokeWidth="1.5" />
        <path d="m6.6 10.2 2.2 2.2 4.6-4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="7.2" stroke="currentColor" strokeWidth="1.5" />
      {result === 'failed' ? (
        <path d="m7.2 7.2 5.6 5.6M12.8 7.2l-5.6 5.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      ) : (
        <path d="M6.8 10h6.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      )}
    </svg>
  );
}
