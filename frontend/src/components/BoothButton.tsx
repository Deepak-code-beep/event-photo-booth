import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'lg' | 'xl';

interface BoothButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
}

export function BoothButton({
  variant = 'primary',
  size = 'lg',
  className = '',
  children,
  ...rest
}: BoothButtonProps) {
  return (
    <button
      type="button"
      className={`booth-button booth-button--${variant} booth-button--${size} ${className}`.trim()}
      {...rest}
    >
      <span className="booth-button__label">{children}</span>
    </button>
  );
}
