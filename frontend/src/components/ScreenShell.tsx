import type { CSSProperties, ReactNode } from 'react';

interface ScreenShellProps {
  eyebrow?: string;
  heading?: string;
  subheading?: string;
  children: ReactNode;
  footer?: ReactNode;
  accent?: string;
  wide?: boolean;
}

export function ScreenShell({
  eyebrow,
  heading,
  subheading,
  children,
  footer,
  accent,
  wide = false
}: ScreenShellProps) {
  const style = accent ? ({ '--screen-accent': accent } as CSSProperties) : undefined;

  return (
    <section className={`screen ${wide ? 'screen--wide' : ''}`.trim()} style={style}>
      <div className="screen__hud" aria-hidden="true">
        <span className="screen__corner screen__corner--tl" />
        <span className="screen__corner screen__corner--tr" />
        <span className="screen__corner screen__corner--bl" />
        <span className="screen__corner screen__corner--br" />
      </div>

      {(eyebrow || heading || subheading) && (
        <header className="screen__header">
          {eyebrow && <p className="screen__eyebrow">{eyebrow}</p>}
          {heading && <h1 className="screen__heading">{heading}</h1>}
          {subheading && <p className="screen__subheading">{subheading}</p>}
        </header>
      )}

      <div className="screen__body">{children}</div>

      {footer && <footer className="screen__footer">{footer}</footer>}
    </section>
  );
}
