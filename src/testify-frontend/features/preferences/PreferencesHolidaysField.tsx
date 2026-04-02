type PreferencesHolidaysFieldProps = {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
};

export default function PreferencesHolidaysField({
  id,
  checked,
  onChange,
  disabled,
}: PreferencesHolidaysFieldProps) {
  return (
    <label className='preferences-holidays-toggle' htmlFor={id}>
      <input
        id={id}
        className='preferences-holidays-toggle-input'
        type='checkbox'
        role='switch'
        aria-checked={checked}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className='preferences-holidays-toggle-track' aria-hidden>
        <span className='preferences-holidays-toggle-thumb' />
      </span>
    </label>
  );
}
