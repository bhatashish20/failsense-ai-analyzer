type PreferencesTimeZoneSelectProps = {
  id: string;
  value: string | null;
  timeZoneIds: string[];
  onChange: (value: string | null) => void;
  disabled?: boolean;
};

export default function PreferencesTimeZoneSelect({
  id,
  value,
  timeZoneIds,
  onChange,
  disabled,
}: PreferencesTimeZoneSelectProps) {
  const ids = new Set(timeZoneIds);
  const extra =
    value !== null && value !== undefined && value !== '' && !ids.has(value)
      ? value
      : null;
  const selectValue = value ?? '';

  return (
    <select
      id={id}
      className='preferences-select'
      value={selectValue}
      disabled={disabled}
      onChange={(e) => {
        const v = e.target.value;
        if (v === '') {
          onChange(null);
        } else {
          onChange(v);
        }
      }}
    >
      <option value=''>Browser default</option>
      {extra ? <option value={extra}>{`${extra} (saved)`}</option> : null}
      {timeZoneIds.map((tz) => (
        <option key={tz} value={tz}>
          {tz}
        </option>
      ))}
    </select>
  );
}
