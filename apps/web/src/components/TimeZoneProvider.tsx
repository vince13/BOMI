"use client";

import { createContext, useContext, type ReactNode } from "react";
import { BUSINESS_TIME_DISPLAY, type BusinessTimeDisplay } from "../lib/format";

const TimeZoneContext = createContext<BusinessTimeDisplay>(BUSINESS_TIME_DISPLAY);

export function TimeZoneProvider({
  value,
  children,
}: {
  value: BusinessTimeDisplay;
  children: ReactNode;
}) {
  return <TimeZoneContext.Provider value={value}>{children}</TimeZoneContext.Provider>;
}

export function useBusinessTimeDisplay(): BusinessTimeDisplay {
  return useContext(TimeZoneContext);
}