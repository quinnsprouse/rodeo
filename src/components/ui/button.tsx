import { Button as ButtonPrimitive } from "@ui-sdk/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-xs rounded-s font-ui text-m font-medium whitespace-nowrap transition-[background-color,box-shadow,color,translate] duration-(--motion-duration) ease-(--motion-easing) select-none focus-visible:inset-ring-primary-transparent active:not-aria-[haspopup]:translate-y-(--motion-press-distance) disabled:pointer-events-none disabled:text-neutral-6 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground inset-ring inset-ring-primary-transparent hover:shadow-s disabled:bg-muted disabled:inset-ring-neutral-4-transparent",
        secondary:
          "bg-secondary text-secondary-foreground ring ring-neutral-3-transparent hover:bg-neutral-4-transparent hover:ring-neutral-4-transparent",
        outline:
          "text-foreground inset-ring inset-ring-input hover:bg-neutral-3-transparent disabled:inset-ring-neutral-4-transparent",
        ghost: "text-foreground hover:bg-neutral-3-transparent",
        quiet: "text-muted-foreground hover:bg-neutral-3-transparent hover:text-foreground",
        destructive:
          "bg-destructive-button text-destructive-button-foreground inset-ring inset-ring-destructive-button/20 hover:shadow-s disabled:bg-muted disabled:inset-ring-neutral-4-transparent",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "px-m py-xs",
        icon: "p-xs",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type Variant = NonNullable<VariantProps<typeof buttonVariants>["variant"]>;
type SafeVariant = Exclude<Variant, "destructive">;

type LeftToAPerson = { "data-agent-confirm": string; agentMayPress?: never };
type MaybeLeftToAPerson = { "data-agent-confirm"?: string; agentMayPress?: never };
type SafeForAnAgent = { agentMayPress: string; "data-agent-confirm"?: never };

type Press =
  | ({ type?: "button" | "reset"; variant?: SafeVariant } & MaybeLeftToAPerson)
  | ({ type: "submit"; variant?: SafeVariant } & (LeftToAPerson | SafeForAnAgent))
  | ({ type?: "button" | "submit" | "reset"; variant: "destructive" } & LeftToAPerson);

type ButtonProps = Omit<ComponentProps<typeof ButtonPrimitive>, "type"> &
  Omit<VariantProps<typeof buttonVariants>, "variant"> &
  Press;

function confirmationFor(
  type: ButtonProps["type"],
  variant: Variant,
  message: string | undefined,
  agentMayPress: string | undefined,
) {
  if (typeof message === "string" && message.trim()) return message;
  const safeSubmit = typeof agentMayPress === "string" && agentMayPress.trim() !== "";
  if (variant === "destructive" || (type === "submit" && !safeSubmit) || message !== undefined) {
    return "This action requires a person.";
  }
  return undefined;
}

function Button({
  className,
  variant = "default",
  size = "default",
  "data-agent-confirm": message,
  agentMayPress,
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
      data-agent-confirm={confirmationFor(props.type, variant, message, agentMayPress)}
    />
  );
}

export { Button, buttonVariants };
