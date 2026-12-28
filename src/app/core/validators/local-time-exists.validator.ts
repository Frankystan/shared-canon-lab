// frontend/src/app/core/validators/local-time-exists.validator.ts
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { LocalDateTimeSchema, resolveLocalDateTime, TimeZoneIdSchema } from 'shared-canon';

/** Error `localTime` con status 'nonexistent' o 'ambiguous'. No valida el formato de los campos. */
export function localTimeExistsValidator(
  dateKey = 'localDate',
  timeKey = 'startLocalTime',
  zoneKey = 'timeZone'
): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const time: unknown = group.get(timeKey)?.value;
    const local = LocalDateTimeSchema.safeParse(`${group.get(dateKey)?.value}T${time}:00`);
    const zone = TimeZoneIdSchema.safeParse(group.get(zoneKey)?.value);
    if (!local.success || !zone.success) return null;

    const { status } = resolveLocalDateTime(local.data, zone.data);
    return status === 'unique' ? null : { localTime: { status, time, timeZone: zone.data } };
  };
}
