'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { LocationPicker, type LocationResult } from '@/components/noor/location-picker';
import { useAppSettings } from '@/lib/app-settings';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { useT } from '@/lib/i18n';

/**
 * Manual city picker reachable directly from the home screen, so a failing or
 * unavailable GPS never leaves the user without a way to set their location.
 */
export function LocationPickerDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { settings, applyLocation } = useAppSettings();
  const isOnline = useOnlineStatus();
  const t = useT();

  const handleSelect = (location: LocationResult) => {
    applyLocation(
      location.lat,
      location.lon,
      location.shortName || location.displayName
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>{t('settings.changeLocation')}</DialogTitle>
          <DialogDescription>{t('settings.orSearchCity')}</DialogDescription>
        </DialogHeader>
        <LocationPicker
          latitude={settings.latitude}
          longitude={settings.longitude}
          locationName={settings.locationName}
          onLocationSelect={handleSelect}
          onCancel={() => onOpenChange(false)}
          isOnline={isOnline}
        />
      </DialogContent>
    </Dialog>
  );
}
