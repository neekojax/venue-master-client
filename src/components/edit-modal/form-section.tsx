import { type ReactNode, useId } from "react";

import "./form-layout.css";

export function FormSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  const heading = useId();
  return (
    <section aria-labelledby={heading}>
      <h3 id={heading}>
        {icon}
        {title}
      </h3>
      {children}
    </section>
  );
}
