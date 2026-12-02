import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatAngka(
  nilai: number | null | undefined,
  desimal = 1,
  pengganti = '—'
): string {
  if (nilai === null || nilai === undefined || Number.isNaN(Number(nilai))) {
    return pengganti
  }
  return Number(nilai).toLocaleString('id-ID', {
    minimumFractionDigits: desimal,
    maximumFractionDigits: desimal,
  })
}

