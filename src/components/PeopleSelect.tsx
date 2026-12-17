import { useEffect, useId, useRef, useState } from "react";
import type { Person } from "../types.js";

export const personOptionLabel = (person: Person) =>
  `${person.nama} - ${person.jabatan || "Belum ada Jabatan"}`;

export function PeopleSelect({
  label,
  people,
  value,
  onChange,
  multiple = false,
  disabled = false,
}: {
  label: string;
  people: Person[];
  value: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
  disabled?: boolean;
}) {
  const id = useId(),
    input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [active, setActive] = useState(0);
  const needle = query.trim().toLocaleLowerCase("id");
  const options = people.filter((person) =>
    personOptionLabel(person).toLocaleLowerCase("id").includes(needle),
  );
  const selected = value.map((id) => people.find((person) => person.id === id));
  const activeIndex = Math.min(active, Math.max(0, options.length - 1));
  useEffect(() => {
    if (open)
      document
        .getElementById(`${id}-option-${activeIndex}`)
        ?.scrollIntoView?.({ block: "nearest" });
  }, [id, open, activeIndex, query]);
  function choose(person: Person) {
    onChange(
      multiple
        ? value.includes(person.id)
          ? value.filter((id) => id !== person.id)
          : [...value, person.id]
        : [person.id],
    );
    input.current?.focus();
    setQuery("");
    setActive(0);
    setOpen(multiple);
  }
  return (
    <div
      className="people-select field"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
          setQuery("");
        }
      }}
    >
      <label htmlFor={id}>{label}</label>
      {multiple && value.length > 0 && (
        <div className="people-selection" aria-label={`${label} terpilih`}>
          {value.map((personId, index) => (
            <span key={personId}>
              {selected[index]
                ? personOptionLabel(selected[index])
                : "Profil tidak tersedia"}
              <button
                type="button"
                disabled={disabled}
                aria-label={`Hapus ${selected[index] ? personOptionLabel(selected[index]) : "profil"} dari ${label}`}
                onClick={() => onChange(value.filter((id) => id !== personId))}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="people-combobox">
        <input
          ref={input}
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && !disabled}
          aria-controls={`${id}-options`}
          aria-activedescendant={
            open && options.length ? `${id}-option-${activeIndex}` : undefined
          }
          autoComplete="off"
          disabled={disabled}
          placeholder="Cari nama atau Jabatan…"
          value={
            open
              ? query
              : !multiple && selected[0]
                ? personOptionLabel(selected[0])
                : ""
          }
          onClick={() => {
            if (!open) {
              setOpen(true);
              setQuery("");
              setActive(0);
            }
          }}
          onFocus={() => {
            setOpen(true);
            setQuery("");
            setActive(0);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              setActive(
                open
                  ? (activeIndex +
                      (event.key === "ArrowDown" ? 1 : -1) +
                      options.length) %
                      Math.max(1, options.length)
                  : 0,
              );
            } else if (event.key === "Enter" && open) {
              event.preventDefault();
              if (options[activeIndex]) choose(options[activeIndex]);
            } else if (event.key === "Escape" && open) {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              setQuery("");
            }
          }}
        />
        {!multiple && value.length > 0 && (
          <button
            className="people-clear"
            type="button"
            disabled={disabled}
            aria-label={`Kosongkan ${label}`}
            onClick={() => {
              onChange([]);
              setQuery("");
            }}
          >
            ×
          </button>
        )}
        {open && !disabled && (
          <div
            className="people-options"
            id={`${id}-options`}
            role="listbox"
            aria-label={`Pilihan ${label}`}
            aria-multiselectable={multiple || undefined}
          >
            {options.map((person, index) => (
              <button
                key={person.id}
                id={`${id}-option-${index}`}
                type="button"
                tabIndex={-1}
                role="option"
                aria-selected={value.includes(person.id)}
                className={index === activeIndex ? "highlighted" : ""}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(person)}
              >
                <span>{personOptionLabel(person)}</span>
                {value.includes(person.id) && <span aria-hidden="true">✓</span>}
              </button>
            ))}
            {!options.length && (
              <p role="status">
                {people.length
                  ? "Tidak ada orang yang cocok."
                  : "Belum ada people yang dapat dipilih."}
              </p>
            )}
          </div>
        )}
      </div>
      {multiple && <small>Pilih satu atau beberapa orang.</small>}
    </div>
  );
}
