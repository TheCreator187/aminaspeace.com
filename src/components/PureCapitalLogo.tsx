type Props = {
  /** Max width in px; height scales with aspect ratio */
  width?: number;
  className?: string;
};

const LOGO_SRC = "/purecapital-logo.png";

export function PureCapitalLogo({ width = 160, className = "" }: Props) {
  return (
    <img
      src={LOGO_SRC}
      alt="Pure Capital"
      width={width}
      className={`h-auto max-w-full object-contain ${className}`}
      style={{ width }}
      decoding="async"
    />
  );
}
