"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input, type InputProps } from "./Input";
import { cn } from "@/lib/utils";

export type PasswordInputProps = Omit<InputProps, "type" | "endAdornment">;

export function PasswordInput({
  className,
  containerClassName,
  disabled,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <Input
      {...props}
      type={visible ? "text" : "password"}
      disabled={disabled}
      containerClassName={cn("relative w-full", containerClassName)}
      className={cn(
        "pr-11 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden",
        className,
      )}
      endAdornment={
        <button
          type="button"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setVisible((current) => !current)}
          aria-label={
            visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
          }
          aria-pressed={visible}
          title={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-xl text-[#5C635A] transition-colors hover:text-[#182218] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#182218] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Eye aria-hidden="true" className="h-4 w-4" />
          )}
        </button>
      }
    />
  );
}
