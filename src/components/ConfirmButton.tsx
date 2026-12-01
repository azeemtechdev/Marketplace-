"use client";

/** A submit button that asks "are you sure?" first. */
export function ConfirmButton({
  question,
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { question: string }) {
  return (
    <button
      {...rest}
      className={className}
      onClick={(event) => {
        if (!window.confirm(question)) event.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
