'use client';

import { Settings } from 'lucide-react';

interface SettingsIconProps {
  className?: string;
}

export function SettingsIcon({ className }: { className?: string }) {
  return <Settings className={className} strokeWidth={1.5} />;
}