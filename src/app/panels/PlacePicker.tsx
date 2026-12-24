import { useMemo } from 'react';
import { CITIES } from '../../solar/cities';
import { isTimeZone } from '../../solar/time';
import { NumberField, SelectField } from '../../ui/controls';
import { useStudio } from '../state';

const CUSTOM = 'custom';

export function PlacePicker() {
  const { room, edit } = useStudio();
  const { place } = room;
  const known = CITIES.find(
    (c) =>
      c.name === place.name && c.latitude === place.latitude && c.longitude === place.longitude,
  );
  const zones = useMemo(() => {
    const names = new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', place.timeZone]);
    return [...names]
      .filter(isTimeZone)
      .sort()
      .map((value) => ({ value, label: value.replaceAll('_', ' ') }));
  }, [place.timeZone]);
  const change = (next: Partial<typeof place>) => {
    edit((r) => ({ ...r, place: { ...r.place, name: 'Custom place', ...next } }));
  };
  return (
    <>
      <SelectField
        label="City"
        value={known ? known.name : CUSTOM}
        options={[
          ...CITIES.map((c) => ({ value: c.name, label: c.name })),
          { value: CUSTOM, label: 'Other: enter coordinates' },
        ]}
        onChange={(value) => {
          const city = CITIES.find((c) => c.name === value);
          change(city ?? { name: 'Custom place' });
        }}
      />
      {!known && (
        <>
          <div className="fields-2">
            <NumberField
              label="Latitude"
              hint="North is positive"
              value={place.latitude}
              min={-90}
              max={90}
              onChange={(latitude) => {
                change({ latitude });
              }}
            />
            <NumberField
              label="Longitude"
              hint="East is positive"
              value={place.longitude}
              min={-180}
              max={180}
              onChange={(longitude) => {
                change({ longitude });
              }}
            />
          </div>
          <SelectField
            label="Time zone"
            value={place.timeZone}
            options={zones}
            onChange={(timeZone) => {
              change({ timeZone });
            }}
          />
        </>
      )}
    </>
  );
}
