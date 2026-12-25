import { useMemo, type ComponentProps } from 'react';
import { Select } from '@/components/ui/field';

/** "Europe/Stockholm" becomes "Europe, Stockholm". */
export const zoneName = (zone: string) => zone.replaceAll('_', ' ').split('/').join(', ');

/** Every zone the browser knows, by region, plus the one in use. */
function zonesByRegion(current: string): [string, string[]][] {
  const zones = [...new Set(['UTC', current, ...Intl.supportedValuesOf('timeZone')])];
  const groups = Object.groupBy(zones, (zone) =>
    zone.includes('/') ? (zone.split('/')[0] ?? 'Other') : 'General',
  );
  return Object.entries(groups)
    .map(([region, members]): [string, string[]] => [region, (members ?? []).sort()])
    .sort(([a], [b]) => Number(b === 'General') - Number(a === 'General') || a.localeCompare(b));
}

export function TimeZoneSelect({
  current,
  ...rest
}: ComponentProps<'select'> & { current: string }) {
  const groups = useMemo(() => zonesByRegion(current), [current]);
  return (
    <Select {...rest}>
      {groups.map(([region, zones]) => (
        <optgroup key={region} label={region}>
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zoneName(zone)}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}
