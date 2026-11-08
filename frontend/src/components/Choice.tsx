import type { ReactNode } from 'react'

interface ChoiceProps<T extends string> {
  // Used to tie the title to its options, so it must be unique on the page
  id: string
  title: string
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (value: T) => void
}

// One setting: a title and its options side by side, one of them selected
export function Choice<T extends string>({ id, title, value, options, onChange }: ChoiceProps<T>) {
  return (
    <div className="more-filters-field">
      <div className="section-label" id={id}>
        {title}
      </div>
      <div className="segmented" role="radiogroup" aria-labelledby={id}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
