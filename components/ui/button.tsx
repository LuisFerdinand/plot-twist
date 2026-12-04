import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-2xl border-2 border-black font-display font-bold uppercase tracking-wide transition-[transform,box-shadow,background-color] duration-150 shadow-hard hover:-translate-y-0.5 hover:shadow-[5px_6px_0_0_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-hard-sm disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        action: "bg-action text-ink",
        primary: "bg-brand text-ink",
        accent: "bg-accent text-ink",
        info: "bg-info text-ink",
        reward: "bg-reward text-ink",
        danger: "bg-danger text-ink",
        surface: "bg-elevated text-fg border-line shadow-none hover:shadow-none hover:bg-[#332b45]",
        ghost: "border-transparent bg-transparent text-fg shadow-none hover:bg-white/5 hover:shadow-none hover:translate-y-0",
      },
      size: {
        sm: "h-9 px-3 text-xs",
        md: "h-11 px-5 text-sm",
        lg: "h-14 px-7 text-base",
        xl: "h-16 px-8 text-lg sm:h-20 sm:text-2xl",
        icon: "size-11 p-0",
      },
    },
    defaultVariants: { variant: "action", size: "md" },
  },
);

export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
