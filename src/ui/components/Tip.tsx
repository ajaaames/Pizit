import type { ReactElement, ReactNode } from "react";
import { Tooltip } from "@plop-ui/react";

interface Props {
  /** What the control is for, in a short sentence. */
  text: ReactNode;
  /** Open above the control (default) or below it, for the header. */
  place?: "above" | "below";
  /** Which edge of the control the bubble lines up with. Use start/end near a screen edge. */
  align?: "start" | "center" | "end";
  children: ReactElement<Record<string, unknown>>;
}

/** Hover and keyboard-focus hint that explains one control. */
export function Tip({ text, place = "above", align = "center", children }: Props) {
  if (place === "below") {
    const className = align === "start" ? "tip-below-start" : align === "end" ? "tip-below-end" : undefined;
    return (
      <Tooltip content={text} side="bottom" className={className}>
        {children}
      </Tooltip>
    );
  }
  // PlopUI's "right" bubble lines up with the trigger's right edge.
  return (
    <Tooltip content={text} side={align === "end" ? "right" : "top"}>
      {children}
    </Tooltip>
  );
}
