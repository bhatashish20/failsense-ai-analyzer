import type { ReactNode } from 'react';

/** Minimal user fields used by the header profile area */
export type AuthUserDisplay = {
  given_name?: string;
  family_name?: string;
  email?: string;
  sub?: string;
};

export type BreadcrumbItem = {
  label: string;
  path: string;
};

export type HolidayDateParts = {
  month: number;
  day: number;
};

export type HolidayDefinition = HolidayDateParts & {
  label: string;
};

export type HolidayLookupResult = {
  holiday: HolidayDefinition;
  isUpcoming: boolean;
};

export type HolidayPillIcons = {
  leftIcon: ReactNode | null;
  rightIcon: ReactNode | null;
  centerIcon: ReactNode | null;
  iconCount: number;
};
