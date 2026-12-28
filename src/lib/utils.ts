import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** The outline of a party color (--pN-edge in index.css), transparent for colors that need none. */
export const edgeOf = (color: string) =>
  /^var\(--p\d\)$/.test(color) ? color.replace(')', '-edge, transparent)') : 'transparent'
export const filled = (color: string) => ({ background: color, boxShadow: `inset 0 0 0 1px ${edgeOf(color)}` })
