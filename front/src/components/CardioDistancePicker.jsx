import './CardioDistancePicker.css'

export default function CardioDistancePicker({
  options,
  selectedValue,
  onSelect,
  ariaLabel = 'Cardio distance',
  getButtonAriaLabel,
}) {
  return (
    <div className="cardio-distance-picker" role="group" aria-label={ariaLabel}>
      {options.map(({ value, label }) => {
        const selected = selectedValue === value
        return (
          <button
            key={`${value ?? 'none'}-${label}`}
            type="button"
            className="cardio-distance-button"
            aria-pressed={selected}
            aria-label={getButtonAriaLabel?.(label, value) ?? label}
            onClick={() => onSelect(value)}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}
